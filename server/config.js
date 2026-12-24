const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const env = process.env;

const config = {
  // The extra names are the ones Vercel's Supabase integration creates.
  supabaseUrl: env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || env.storage_SUPABASE_URL,
  supabaseKey: env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY ||
    env.storage_SUPABASE_SECRET_KEY || env.storage_SUPABASE_SERVICE_ROLE_KEY,
  sessionSecret: env.SESSION_SECRET,
  secureCookies: Boolean(env.VERCEL) || env.NODE_ENV === 'production',
  port: env.PORT || 3000,
};

const missing = [];
if (!config.supabaseUrl) missing.push('SUPABASE_URL');
if (!config.supabaseKey) missing.push('SUPABASE_SECRET_KEY');
if (!config.sessionSecret || config.sessionSecret.length < 32) missing.push('SESSION_SECRET (32+ characters)');
if (missing.length) {
  throw new Error(`Missing settings: ${missing.join(', ')}. See "Setup" in README.md.`);
}

module.exports = config;
