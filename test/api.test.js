const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { startFakeSupabase } = require('./support/fake-supabase');

const TEMPORARY = 'temporary-pass';
const PASSWORD = 'test-password';
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 1)]);
let supabase, server, base, admin;
let count = 0;

async function request(cookie, method, path, body) {
  const isForm = body instanceof FormData;
  const res = await fetch(base + path, {
    method,
    headers: { ...(cookie && { cookie }), ...(!isForm && { 'content-type': 'application/json' }) },
    body: isForm ? body : body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}

async function login(username, password = PASSWORD) {
  const res = await request(null, 'POST', '/api/auth/login', { username, password });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.cookie;
}

// First sign-in: swap the temporary password for the user's own
async function firstLogin(username) {
  const cookie = await login(username, TEMPORARY);
  const res = await request(cookie, 'POST', '/api/auth/password', { new_password: PASSWORD });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.cookie;
}

async function addUser(role, extra = {}) {
  const username = `${role}${++count}`;
  const res = await request(admin, 'POST', '/api/users/create',
    { username, password: TEMPORARY, full_name: `Test ${username}`, role, ...extra });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return { id: res.body.user.user_id, username, cookie: await firstLogin(username) };
}

async function addTeam() {
  const contractor = await addUser('contractor', { company_name: 'Test Co' });
  return { contractor, laborer: await addUser('laborer', { contractor_id: contractor.id }) };
}

function billForm(amount = '1500.50', photo = JPEG) {
  const form = new FormData();
  form.append('amount', amount);
  form.append('note', 'Cement');
  if (photo) form.append('photo', new Blob([photo], { type: 'image/jpeg' }), 'bill.jpg');
  return form;
}

async function submitBill(laborer, amount) {
  const res = await request(laborer.cookie, 'POST', '/api/bills', billForm(amount));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.bill;
}

before(async () => {
  supabase = await startFakeSupabase();
  Object.assign(process.env, {
    SUPABASE_URL: supabase.url, SUPABASE_SECRET_KEY: 'test', SESSION_SECRET: 'x'.repeat(32),
  });
  const { call } = require('../server/db');
  await call('create_user', {
    p_username: 'boss', p_password_hash: await bcrypt.hash(TEMPORARY, 4), p_role: 'admin', p_full_name: 'Boss',
    p_phone: '', p_company_name: '', p_contractor_id: null, p_actor: null,
  });
  server = require('../server/index').listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  admin = await firstLogin('boss');
});

after(async () => {
  server?.closeAllConnections();
  server?.close();
  await supabase?.stop();
});

test('a bill goes from upload to approval and is paid exactly once', async () => {
  const { contractor, laborer } = await addTeam();
  const bill = await submitBill(laborer);
  assert.match(bill.bill_number, /^BILL-\d{5}$/);

  const approve = cookie => request(cookie, 'PATCH', `/api/bills/${bill.id}/approve`, {});
  assert.equal((await approve(admin)).status, 409, 'admin cannot skip the contractor');
  assert.equal((await approve(contractor.cookie)).body.status, 'pending_admin');

  const results = await Promise.all([approve(admin), approve(admin)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);

  assert.equal((await request(laborer.cookie, 'GET', '/api/auth/me')).body.balance, 1500.5);
  for (const cookie of [laborer.cookie, contractor.cookie]) {
    const { transactions } = (await request(cookie, 'GET', '/api/users/transactions')).body;
    assert.deepEqual(transactions.map(t => [t.bill_number, t.amount]), [[bill.bill_number, 1500.5]]);
  }
  const stats = (await request(contractor.cookie, 'GET', '/api/bills/stats/summary')).body;
  assert.deepEqual(stats, { pending_reviews: 0, approved_today: 1, rejected_bills: 0, active_laborers: 1 });
  assert.ok((await request(admin, 'GET', '/api/bills/stats/summary')).body.today_expenses >= 1500.5);
});

test('rejection needs a valid reason and ends the review', async () => {
  const { contractor, laborer } = await addTeam();
  const bill = await submitBill(laborer);
  const reject = reason => request(contractor.cookie, 'PATCH', `/api/bills/${bill.id}/reject`, { reason });
  assert.equal((await reject('Because')).status, 400);
  assert.equal((await reject('Blurry Bill')).body.status, 'rejected_contractor');
  assert.equal((await reject('Blurry Bill')).status, 409);
  assert.equal((await request(laborer.cookie, 'GET', '/api/auth/me')).body.balance, 0);
});

test('people only see and review bills they are allowed to', async () => {
  const mine = await addTeam();
  const other = await addTeam();
  const bill = await submitBill(mine.laborer);

  for (const cookie of [other.contractor.cookie, other.laborer.cookie]) {
    assert.equal((await request(cookie, 'GET', `/api/bills/${bill.id}`)).status, 404);
    assert.equal((await request(cookie, 'GET', `/api/bills/${bill.id}/photo`)).status, 404);
    assert.deepEqual((await request(cookie, 'GET', '/api/bills')).body.bills, []);
  }
  assert.equal((await request(other.contractor.cookie, 'PATCH', `/api/bills/${bill.id}/approve`, {})).status, 404);
  assert.equal((await request(mine.laborer.cookie, 'PATCH', `/api/bills/${bill.id}/approve`, {})).status, 403);
  assert.equal((await request(mine.contractor.cookie, 'GET', '/api/users/all')).status, 403);
  assert.equal((await request(null, 'GET', '/api/bills')).status, 401);

  const { laborers } = (await request(mine.contractor.cookie, 'GET', '/api/users/laborers')).body;
  assert.deepEqual(laborers.map(l => l.user_id), [mine.laborer.id]);
});

test('photos are stored privately and opened through a link', async () => {
  const { laborer } = await addTeam();
  const bill = await submitBill(laborer);
  const listed = (await request(laborer.cookie, 'GET', '/api/bills')).body.bills[0];
  assert.equal(listed.has_photo, true);
  assert.equal('image_path' in listed, false);

  const { url } = (await request(laborer.cookie, 'GET', `/api/bills/${bill.id}/photo`)).body;
  assert.deepEqual(Buffer.from(await (await fetch(url)).arrayBuffer()), JPEG);
});

test('bad bills are refused', async () => {
  const { laborer } = await addTeam();
  const stored = supabase.photos.size;
  const cases = [billForm('0'), billForm('-5'), billForm('1.234'), billForm('1e5'), billForm('10', null),
    billForm('10', Buffer.from('<svg onload=alert(1)>')), billForm('10', Buffer.concat([JPEG, Buffer.alloc(1024 * 1024)]))];
  for (const form of cases) {
    assert.equal((await request(laborer.cookie, 'POST', '/api/bills', form)).status, 400);
  }
  assert.equal(supabase.photos.size, stored, 'no photos left behind');
});

test('deactivating and resetting passwords sign people out but keep history', async () => {
  const { contractor, laborer } = await addTeam();
  const bill = await submitBill(laborer);
  const setActive = (id, active) => request(admin, 'PATCH', `/api/users/${id}/active`, { active });

  assert.equal((await setActive(contractor.id, false)).status, 409, 'still has an active laborer');
  assert.equal((await setActive(laborer.id, false)).status, 200);
  assert.equal((await request(laborer.cookie, 'GET', '/api/auth/me')).status, 401);
  assert.equal((await request(null, 'POST', '/api/auth/login', { username: laborer.username, password: PASSWORD })).status, 401);
  assert.equal((await setActive(contractor.id, false)).status, 409, 'still has a bill to review');
  assert.equal((await request(admin, 'GET', `/api/bills/${bill.id}`)).body.bill.status, 'pending_contractor');
  assert.equal((await setActive(laborer.id, true)).status, 200);

  const cookie = await login(laborer.username);
  const reset = password => request(admin, 'POST', `/api/users/${laborer.id}/reset-password`, { password });
  assert.equal((await reset('short')).status, 400);
  assert.equal((await reset('a-new-password')).status, 200);
  assert.equal((await request(cookie, 'GET', '/api/auth/me')).status, 401);
  const temporary = await login(laborer.username, 'a-new-password');
  assert.equal((await request(temporary, 'GET', '/api/auth/me')).body.must_change_password, true);
});

test('a temporary password only allows choosing a new one', async () => {
  const username = `temp${++count}`;
  await request(admin, 'POST', '/api/users/create', { username, password: TEMPORARY, full_name: 'Temp', role: 'contractor' });
  const cookie = await login(username, TEMPORARY);
  assert.equal((await request(cookie, 'GET', '/api/bills')).status, 403);

  const choose = new_password => request(cookie, 'POST', '/api/auth/password', { new_password });
  assert.equal((await choose('short')).status, 400);
  assert.equal((await choose(TEMPORARY)).status, 400, 'must differ from the temporary one');
  const chosen = await choose(PASSWORD);
  assert.equal(chosen.status, 200);
  assert.equal((await request(chosen.cookie, 'GET', '/api/bills')).status, 200);
  assert.equal((await request(cookie, 'GET', '/api/bills')).status, 401, 'other devices are signed out');
});

test('changing your password later needs the current one', async () => {
  const user = await addUser('contractor');
  const change = current_password => request(user.cookie, 'POST', '/api/auth/password', { current_password, new_password: 'another-pass' });
  assert.equal((await change(undefined)).status, 400);
  assert.equal((await change('wrong-password')).status, 400);
  assert.equal((await change(PASSWORD)).status, 200);
  await login(user.username, 'another-pass');
});

test('people stay signed in for 90 days after their last visit', async (t) => {
  const user = await addUser('contractor');
  const DAY = 24 * 60 * 60 * 1000;
  const start = Date.now();
  const visit = async (cookie, day) => {
    t.mock.method(Date, 'now', () => start + day * DAY);
    const res = await request(cookie, 'GET', '/api/auth/me');
    t.mock.restoreAll();
    return res;
  };
  assert.equal((await visit(user.cookie, 0)).cookie, undefined, 'no new cookie on the same day');
  const renewed = await visit(user.cookie, 80);
  assert.equal(renewed.status, 200);
  assert.ok(renewed.cookie);
  assert.equal((await visit(renewed.cookie, 160)).status, 200);
  assert.equal((await visit(user.cookie, 91)).status, 401);
});

test('duplicate usernames and unknown contractors are refused', async () => {
  const create = body => request(admin, 'POST', '/api/users/create', { password: PASSWORD, full_name: 'X', ...body });
  const existing = await addUser('contractor');
  assert.equal((await create({ username: existing.username, role: 'contractor' })).status, 409);
  assert.equal((await create({ username: 'nobody', role: 'laborer', contractor_id: 'CTR9999' })).status, 400);
  assert.equal((await create({ username: 'sneaky', role: 'admin' })).status, 400);
});

test('a changed cookie is refused and password hashes never leave the server', async () => {
  const [payload, signature] = admin.split('.');
  assert.equal((await request(`${payload}x.${signature}`, 'GET', '/api/auth/me')).status, 401);
  for (const path of ['/api/auth/me', '/api/users/all']) {
    assert.ok(!JSON.stringify((await request(admin, 'GET', path)).body).includes('password_hash'));
  }
});

test('the public Supabase key can read nothing and call nothing', async () => {
  for (const table of ['users', 'bills', 'transactions', 'balances', 'user_directory', 'bill_details']) {
    await assert.rejects(supabase.runAs('anon', `select * from public.${table}`), /permission denied/);
  }
  await assert.rejects(supabase.runAs('anon', "select public.reset_password('ADM0001', 'x', 'x')"), /permission denied/);
});
