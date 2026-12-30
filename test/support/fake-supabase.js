/**
 * Local stand-in for Supabase: runs the real schema.sql in an embedded Postgres
 * and answers the few REST and Storage calls the server makes.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { PGlite } = require('@electric-sql/pglite');

const SCHEMA = path.join(__dirname, '..', '..', 'supabase', 'schema.sql');

// The parts of a Supabase project that schema.sql expects to exist already
const SUPABASE_BASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
`;

const name = value => {
  if (!/^\w+$/.test(value)) throw new Error(`Bad name: ${value}`);
  return `"${value}"`;
};

async function startFakeSupabase() {
  const db = new PGlite();
  const photos = new Map();
  const state = { photoDeletesFail: false };
  await db.exec(SUPABASE_BASE);
  await db.exec(fs.readFileSync(SCHEMA, 'utf8'));
  await db.exec(fs.readFileSync(SCHEMA, 'utf8')); // must be safe to run twice

  function runAs(role, sql, params) {
    return db.transaction(async tx => {
      await tx.exec(`set local role ${name(role)}`);
      return (await tx.query(sql, params)).rows.map(row => row.result);
    });
  }

  async function rest(method, url, body) {
    const target = url.pathname.replace('/rest/v1/', '');
    if (target.startsWith('rpc/')) {
      const args = Object.keys(body);
      const list = args.map((arg, i) => `${name(arg)} => $${i + 1}`).join(', ');
      const [result] = await runAs('service_role',
        `select to_jsonb(public.${name(target.slice(4))}(${list})) as result`, Object.values(body));
      return result;
    }
    if (method === 'POST') {
      const columns = Object.keys(body);
      await runAs('service_role', `insert into public.${name(target)} (${columns.map(name)})
        values (${columns.map((_, i) => `$${i + 1}`)})`, Object.values(body));
      return null;
    }
    const where = [], params = [];
    let tail = '';
    for (const [key, value] of url.searchParams) {
      if (key === 'select') continue;
      if (key === 'order') tail = ` order by ${name(value.split('.')[0])} ${value.endsWith('.desc') ? 'desc' : 'asc'}`;
      else if (key === 'limit') tail += ` limit ${Number(value)}`;
      else { params.push(value.replace(/^eq\./, '')); where.push(`${name(key)}::text = $${params.length}`); }
    }
    return runAs('service_role', `select to_jsonb(t) as result from public.${name(target)} t
      ${where.length ? `where ${where.join(' and ')}` : ''}${tail}`, params);
  }

  function storage(method, url, raw) {
    const key = url.pathname.replace(/^\/storage\/v1\/object\/(sign\/)?bill-photos\/?/, '');
    if (url.pathname.includes('/object/sign/')) {
      if (method === 'POST') return { signedURL: `/object/sign/bill-photos/${key}?token=test` };
      return photos.get(key);
    }
    if (method === 'DELETE' && state.photoDeletesFail) throw new Error('storage is down');
    if (method === 'DELETE') { JSON.parse(raw).prefixes.forEach(p => photos.delete(p)); return []; }
    photos.set(key, raw);
    return { Key: `bill-photos/${key}`, Id: key };
  }

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url, 'http://localhost');
    try {
      const result = url.pathname.startsWith('/rest/')
        ? await rest(req.method, url, raw.length ? JSON.parse(raw) : {})
        : storage(req.method, url, raw);
      if (Buffer.isBuffer(result)) return res.setHeader('content-type', 'image/jpeg').end(result);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(result ?? null));
    } catch (err) {
      const status = /^PT(\d+)$/.exec(err.code || '')?.[1] || 400;
      res.writeHead(Number(status), { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code: err.code, message: err.message, details: null, hint: null }));
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  return {
    db, photos, state, runAs,
    url: `http://127.0.0.1:${server.address().port}`,
    async stop() {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
      await db.close();
    },
  };
}

module.exports = { startFakeSupabase };
