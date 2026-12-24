// bcrypt ignores everything after 72 bytes, so longer passwords are refused
const PASSWORD_RULE = 'Password must be 8 to 72 characters';

function isValidPassword(password) {
  return typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72;
}

module.exports = { isValidPassword, PASSWORD_RULE };
