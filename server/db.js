const { createClient } = require('@supabase/supabase-js');
const config = require('./config');

// Uses the secret key, so this client must never be exposed to the browser.
const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Database functions raise PT4xx for problems the user can fix (see schema.sql).
function toHttpError(error) {
  const match = /^PT(4\d\d)$/.exec(error.code || '');
  if (match) return Object.assign(new Error(error.message), { status: Number(match[1]) });
  if (error.code === '23505') return Object.assign(new Error('That already exists'), { status: 409 });
  return Object.assign(new Error(error.message || 'Database error'), { cause: error });
}

async function run(query) {
  const { data, error } = await query;
  if (error) throw toHttpError(error);
  return data;
}

function getOne(table, column, value) {
  return run(supabase.from(table).select('*').eq(column, value).maybeSingle());
}

function getAll(table, { filters = {}, orderBy, ascending = true, limit = 500 } = {}) {
  let query = supabase.from(table).select('*');
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value);
  if (orderBy) query = query.order(orderBy, { ascending });
  return run(query.limit(limit));
}

function insert(table, row) {
  return run(supabase.from(table).insert(row));
}

function call(name, params) {
  return run(supabase.rpc(name, params));
}

module.exports = { supabase, getOne, getAll, insert, call };
