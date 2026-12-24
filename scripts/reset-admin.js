/**
 * Gives an admin a new random password, shown once, and signs them out everywhere.
 * Usage: npm run reset-admin -- <username>
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { getOne, call } = require('../server/db');

async function main() {
  const [username] = process.argv.slice(2);
  if (!username) throw new Error('Usage: npm run reset-admin -- <username>');

  const user = await getOne('users', 'username', username);
  if (!user || user.role !== 'admin') {
    throw new Error(`No admin called "${username}". Capital letters matter.`);
  }

  const password = crypto.randomBytes(12).toString('base64url');
  await call('change_own_password', {
    p_user_id: user.user_id,
    p_password_hash: await bcrypt.hash(password, 10),
  });
  console.log(`New password for ${username}: ${password}\nIt is not shown again. Sign in, then pick your own under "Change password".`);
}

main().catch(err => {
  console.error(err.message);
  process.exitCode = 1;
});
