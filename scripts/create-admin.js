/**
 * Creates an admin with a random temporary password, shown once.
 * They choose their own the first time they sign in.
 * Usage: npm run create-admin -- <username> "<Full Name>"
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { call } = require('../server/db');

async function main() {
  const [username, fullName] = process.argv.slice(2);
  if (!username || !fullName) {
    throw new Error('Usage: npm run create-admin -- <username> "<Full Name>"');
  }
  const password = crypto.randomBytes(12).toString('base64url');
  const userId = await call('create_user', {
    p_username: username,
    p_password_hash: await bcrypt.hash(password, 10),
    p_role: 'admin',
    p_full_name: fullName,
    p_phone: '',
    p_company_name: '',
    p_contractor_id: null,
    p_actor: null,
  });
  console.log(`Created admin ${userId}\n  Username: ${username}\n  Temporary password: ${password}\nIt is not shown again. You choose your own password when you sign in.`);
}

main().catch(err => {
  console.error(err.message);
  process.exitCode = 1;
});
