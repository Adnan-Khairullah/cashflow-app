/**
 * Runs the app on throwaway data, without Supabase. Everything is lost on exit.
 * For trying things out only, on this computer. Uses 127.0.0.1 so its sign-in
 * cookie stays apart from the real app on localhost.
 */
const DEMO_PASSWORD = 'demo-pass-1';
const DEMO_USERS = [
  { username: 'boss', role: 'admin', name: 'Asha Mehta' },
  { username: 'suresh', role: 'contractor', name: 'Suresh Patil', company: 'Patil Construction' },
  { username: 'imran', role: 'contractor', name: 'Imran Shaikh', company: 'Shaikh Builders' },
  { username: 'ravi', role: 'laborer', name: 'Ravi Kumar', contractor: 'CTR0001' },
  { username: 'sunita', role: 'laborer', name: 'Sunita Jadhav', contractor: 'CTR0001' },
  { username: 'deepak', role: 'laborer', name: 'Deepak Yadav', contractor: 'CTR0002' },
  // Signs in with a temporary password, to try the "Create your password" screen
  { username: 'newworker', role: 'laborer', name: 'New Worker', contractor: 'CTR0001', temporary: true },
];
// Sample bills have no photo. "steps" is how many approvals each one already has.
const DEMO_BILLS = [
  { laborer: 'LAB0001', contractor: 'CTR0001', amount: 3850, note: 'Cement, 10 bags', steps: 2 },
  { laborer: 'LAB0002', contractor: 'CTR0001', amount: 1240.5, note: 'Binding wire', steps: 1 },
  { laborer: 'LAB0001', contractor: 'CTR0001', amount: 560, note: 'Tempo fare', steps: 0 },
  { laborer: 'LAB0003', contractor: 'CTR0002', amount: 2100, note: 'Paint', steps: 0 },
];
const PORT = process.env.DEMO_PORT || 3180;

async function main() {
  const { startFakeSupabase } = require('../test/support/fake-supabase');
  const supabase = await startFakeSupabase();
  Object.assign(process.env, {
    SUPABASE_URL: supabase.url,
    SUPABASE_SECRET_KEY: 'demo',
    SESSION_SECRET: require('crypto').randomBytes(32).toString('hex'),
  });

  const { call } = require('../server/db');
  const passwordHash = await require('bcryptjs').hash(DEMO_PASSWORD, 10);
  for (const user of DEMO_USERS) {
    await call('create_user', {
      p_username: user.username, p_password_hash: passwordHash, p_role: user.role, p_full_name: user.name,
      p_phone: '', p_company_name: user.company || '', p_contractor_id: user.contractor || null, p_actor: null,
    });
  }
  const settled = DEMO_USERS.filter(user => !user.temporary).map(user => user.username);
  await supabase.db.query('update public.users set must_change_password = false where username = any($1)', [settled]);

  for (const bill of DEMO_BILLS) {
    const { id } = await call('create_bill', {
      p_laborer_id: bill.laborer, p_image_path: null, p_amount: bill.amount, p_note: bill.note,
    });
    for (const reviewer of [bill.contractor, 'ADM0001'].slice(0, bill.steps)) {
      await call('review_bill', { p_bill_id: id, p_actor: reviewer, p_approve: true, p_reason: null });
    }
  }

  require('../server/index').listen(PORT, '127.0.0.1', () => {
    console.log(`Demo running at http://127.0.0.1:${PORT}`);
  });
}

main();
