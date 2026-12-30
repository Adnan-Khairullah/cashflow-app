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

async function approveFully(bill, contractor) {
  for (const cookie of [contractor.cookie, admin]) {
    assert.equal((await request(cookie, 'PATCH', `/api/bills/${bill.id}/approve`, {})).status, 200);
  }
}

test('the photo is deleted at final approval, and only then', async () => {
  const { contractor, laborer } = await addTeam();
  const [bill, waiting] = [await submitBill(laborer), await submitBill(laborer)];
  const photosOf = () => [...supabase.photos.keys()].filter(path => path.startsWith(`${laborer.id}/`)).length;
  const find = async id => (await request(admin, 'GET', `/api/bills/${id}`)).body.bill;

  await request(contractor.cookie, 'PATCH', `/api/bills/${bill.id}/approve`, {});
  assert.equal(photosOf(), 2, 'the contractor approving keeps the photo');
  await request(admin, 'PATCH', `/api/bills/${bill.id}/approve`, {});
  assert.equal(photosOf(), 1);

  const approved = await find(bill.id);
  assert.deepEqual([approved.has_photo, approved.photo_deleted, approved.amount, approved.note], [false, true, 1500.5, 'Cement']);
  assert.equal((await request(admin, 'GET', `/api/bills/${bill.id}/photo`)).status, 404);
  assert.equal((await find(waiting.id)).has_photo, true);
});

test('a failed photo delete does not undo the approval and is retried', async () => {
  const { contractor, laborer } = await addTeam();
  const [first, second] = [await submitBill(laborer), await submitBill(laborer)];
  const hasPhoto = async id => (await request(admin, 'GET', `/api/bills/${id}`)).body.bill.has_photo;
  supabase.state.photoDeletesFail = true;
  try {
    await approveFully(first, contractor);
  } finally {
    supabase.state.photoDeletesFail = false;
  }
  assert.equal(await hasPhoto(first.id), true);
  await approveFully(second, contractor);
  assert.deepEqual([await hasPhoto(first.id), await hasPhoto(second.id)], [false, false]);
});

test('the expense summary counts approved bills in the right Indian month', async () => {
  const { contractor, laborer } = await addTeam();
  // Approval times in UTC; the first two fall on either side of midnight in India
  const cases = [['100', '2031-01-31T18:29:00Z'], ['200', '2031-01-31T18:31:00Z'], ['300.25', '2031-03-10T06:00:00Z'], ['999', null]];
  for (const [amount, approvedAt] of cases) {
    const bill = await submitBill(laborer, amount);
    if (!approvedAt) continue;
    await approveFully(bill, contractor);
    await supabase.db.transaction(async tx => {
      await tx.exec('set local session_replication_role = replica'); // skips the bill lock, to back-date
      await tx.query('update public.bills set admin_review_timestamp = $1 where id = $2', [approvedAt, bill.id]);
    });
  }
  const get = (query, cookie = admin) => request(cookie, 'GET', `/api/reports/expenses?${query}`);

  const february = (await get('month=2031-02&months=1')).body;
  assert.deepEqual([february.total, february.bill_count, february.bills.length], [200, 1, 1]);

  const quarter = (await get('month=2031-03&months=3')).body;
  assert.equal(quarter.total, 600.25);
  assert.deepEqual(quarter.months.map(m => [m.month, m.bills, m.amount]),
    [['2031-01-01', 1, 100], ['2031-02-01', 1, 200], ['2031-03-01', 1, 300.25]]);
  assert.deepEqual(quarter.contractors.map(c => [c.company, c.bills, c.amount]), [['Test Co', 3, 600.25]]);
  assert.equal(quarter.laborers.length, 1);

  const empty = (await get('month=2032-06&months=3')).body;
  assert.deepEqual([empty.total, empty.bill_count, empty.months.length, empty.bills], [0, 0, 3, []]);

  for (const bad of ['', 'month=2031-13', 'month=2031-02&months=2']) assert.equal((await get(bad)).status, 400);
  for (const person of [contractor, laborer]) assert.equal((await get('month=2031-02', person.cookie)).status, 403);
});

test('sending the same bill again does not add a second one', async () => {
  const { contractor, laborer } = await addTeam();
  const send = (id, cookie = laborer.cookie) => {
    const form = billForm();
    form.append('send_id', id);
    return request(cookie, 'POST', '/api/bills', form);
  };
  const ids = [crypto.randomUUID(), crypto.randomUUID()];
  const first = await send(ids[0]);
  const again = await send(ids[0]);
  assert.deepEqual([again.status, again.body.bill.bill_number], [200, first.body.bill.bill_number]);

  // Both at the same moment: one bill, and its photo is kept
  const both = await Promise.all([send(ids[1]), send(ids[1])]);
  assert.equal(both[0].body.bill.bill_number, both[1].body.bill.bill_number);
  const list = async query => (await request(laborer.cookie, 'GET', `/api/bills${query}`)).body.bills.map(bill => bill.bill_number);
  const newestFirst = [both[0], first].map(res => res.body.bill.bill_number);
  assert.deepEqual(await list(''), newestFirst);
  assert.deepEqual(await list('?limit=1'), newestFirst.slice(0, 1));
  assert.deepEqual(await list('?limit=-1'), newestFirst, 'a bad limit is ignored');
  assert.ok(supabase.photos.has(`${laborer.id}/${ids[1]}.jpg`));

  // Another laborer using the same id gets their own bill
  const other = await addUser('laborer', { contractor_id: contractor.id });
  assert.notEqual((await send(ids[0], other.cookie)).body.bill.bill_number, first.body.bill.bill_number);
  assert.equal((await send('../LAB0001/x')).status, 400);
});

test('payments lower the balance, once, and never below zero', async () => {
  const { contractor, laborer } = await addTeam();
  await approveFully(await submitBill(laborer, '500'), contractor);
  const pay = (amount, expected_balance, cookie = admin) => request(cookie, 'POST',
    `/api/users/${laborer.id}/payments`, { amount, expected_balance, note: 'Cash' });

  for (const person of [contractor, laborer]) assert.equal((await pay('100', 500, person.cookie)).status, 403);
  for (const bad of ['0', '-5', '500.01', '1.234', 'abc']) assert.equal((await pay(bad, 500)).status, 400, bad);

  // The same payment sent twice at once counts once
  const both = await Promise.all([pay('200.50', 500), pay('200.50', 500)]);
  assert.deepEqual(both.map(res => res.status).sort(), [200, 409]);
  assert.equal((await request(laborer.cookie, 'GET', '/api/auth/me')).body.balance, 299.5);
  assert.equal((await pay('299.50', 299.5)).body.balance, 0);

  for (const person of [contractor, laborer]) {
    const { transactions } = (await request(person.cookie, 'GET', '/api/users/transactions')).body;
    assert.deepEqual(transactions.map(t => [t.type, t.amount]), [['credit', 299.5], ['credit', 200.5], ['debit', 500]]);
  }
  assert.equal((await request(admin, 'POST', `/api/users/${contractor.id}/payments`, { amount: '1', expected_balance: 0 })).status, 404);
});

test('ten wrong passwords block a username until 15 minutes pass or a reset', async () => {
  const { laborer } = await addTeam();
  const attempt = (password, username = laborer.username) =>
    request(null, 'POST', '/api/auth/login', { username, password }).then(res => res.status);

  // Signing in correctly starts the count again, and capitals don't matter
  for (let i = 0; i < 9; i++) assert.equal(await attempt('wrong'), 401);
  assert.equal(await attempt(PASSWORD, laborer.username.toUpperCase()), 200);

  const guesses = await Promise.all(Array.from({ length: 13 }, () => attempt('wrong')));
  assert.equal(guesses.filter(status => status === 401).length, 10);
  assert.equal(await attempt(PASSWORD), 429);
  assert.equal((await request(laborer.cookie, 'GET', '/api/auth/me')).status, 200, 'already signed in stays signed in');

  await supabase.db.query("update public.login_attempts set last_attempt = now() - interval '16 minutes'");
  assert.equal(await attempt(PASSWORD), 200);

  for (let i = 0; i < 11; i++) await attempt('wrong');
  await request(admin, 'POST', `/api/users/${laborer.id}/reset-password`, { password: TEMPORARY });
  assert.equal(await attempt(TEMPORARY), 200);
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

test('signing out cancels the login cookie, on every device', async () => {
  const user = await addUser('contractor');
  const other = await login(user.username);
  assert.equal((await request(user.cookie, 'POST', '/api/auth/logout', {})).status, 200);
  for (const cookie of [user.cookie, other]) assert.equal((await request(cookie, 'GET', '/api/auth/me')).status, 401);
  const again = await login(user.username);
  assert.equal((await request(again, 'GET', '/api/auth/me')).status, 200);
  const logs = await supabase.runAs('service_role',
    "select action as result from public.audit_logs where entity_id = $1 and action = 'logout'", [user.id]);
  assert.equal(logs.length, 1);
});

test('even the secret key cannot rewrite bills, payments or history', async () => {
  const { contractor, laborer } = await addTeam();
  const bills = { waiting: await submitBill(laborer), rejected: await submitBill(laborer), approved: await submitBill(laborer) };
  await request(contractor.cookie, 'PATCH', `/api/bills/${bills.rejected.id}/reject`, { reason: 'Blurry Bill' });
  await approveFully(bills.approved, contractor);
  const snapshot = async () => (await supabase.db.query('select * from public.bills where laborer_id = $1 order by id', [laborer.id])).rows;
  const before = await snapshot();
  assert.deepEqual(before.map(b => b.status), ['pending_contractor', 'rejected_contractor', 'approved']);

  const everyBill = ["amount = 1", "laborer_id = 'LAB9999'", "contractor_id = 'CTR9999'", "bill_number = 'BILL-X'", "note = 'x'",
    "image_path = 'other.jpg'", "created_at = '2020-01-01'", "admin_review_timestamp = '2020-01-01'", "rejection_reason = 'x'", "status = 'cancelled'"];
  const oneBill = [['waiting', "status = 'approved'"], ['waiting', 'image_path = null'], ['waiting', 'photo_deleted_at = now()'],
    ['rejected', "status = 'pending_contractor'"], ['rejected', 'image_path = null'],
    ['approved', "status = 'pending_admin'"], ['approved', 'photo_deleted_at = null']];
  const attempts = [...Object.keys(bills).flatMap(name => everyBill.map(change => [name, change])), ...oneBill];
  for (const [name, change] of attempts) {
    await assert.rejects(supabase.runAs('service_role', `update public.bills set ${change} where id = $1`, [bills[name].id]),
      { code: 'PT403' }, `${name}: ${change}`);
  }
  assert.deepEqual(await snapshot(), before);

  for (const sql of ['update public.transactions set amount = 1', "update public.audit_logs set details = 'x'",
    ...['users', 'bills', 'transactions', 'balances', 'audit_logs'].flatMap(t => [`delete from public.${t}`, `truncate public.${t}`])]) {
    await assert.rejects(supabase.runAs('service_role', sql), /permission denied/, sql);
  }
});

test('the public Supabase key can read nothing and call nothing', async () => {
  for (const table of ['users', 'bills', 'transactions', 'balances', 'user_directory', 'bill_details']) {
    await assert.rejects(supabase.runAs('anon', `select * from public.${table}`), /permission denied/);
  }
  await assert.rejects(supabase.runAs('anon', "select public.reset_password('ADM0001', 'x', 'x')"), /permission denied/);
});
