# CashFlow

A web app for construction teams to submit, check and approve expense bills. Laborers photograph a bill, their contractor reviews it, and the company head gives final approval.

What we're building and why is in [docs/PRD.md](docs/PRD.md).

## Setup

You need Node.js 22 or newer and a [Supabase](https://supabase.com) project. The free plan is enough.

**1. Install the packages**

```powershell
npm install
```

**2. Create the database.** In Supabase, open **SQL Editor**, paste in all of [supabase/schema.sql](supabase/schema.sql), and run it. It also creates the private photo bucket. Running it again is safe.

**3. Add your settings**

```powershell
Copy-Item env.example .env
```

Open `.env` and fill in the three values. Use the Supabase **secret** key (or the older `service_role` key), not the public one. The secret key gets past every access rule, so never put it in browser code or commit it.

**4. Create the first admin.** The temporary password is random and shown once; you choose your own when you sign in.

```powershell
npm run create-admin -- yourname "Your Full Name"
```

**5. Start the app**

```powershell
npm run dev
```

Open http://localhost:3000, sign in, then create a contractor followed by a laborer under **Users > Add user**.

## Deploy to Vercel

Add `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `SESSION_SECRET` under **Project Settings > Environment Variables**, then redeploy. Use a different `SESSION_SECRET` from your local one.

## How it fits together

| Path | What's there |
|---|---|
| `public/` | The pages, in plain HTML, CSS and JavaScript |
| `server/routes/` | The API |
| `server/photos.js` | Photo storage; the only file to change if you move photos elsewhere |
| `supabase/schema.sql` | Tables, access rules, and the functions that move money |
| `test/` | Tests |

Approvals run inside database functions so that the bill, transaction, balance and audit entry change together. Don't replace them with separate updates from the server: a failure halfway would leave the balance wrong.

## When something goes wrong

**"Missing settings" on start:** `.env` is missing or incomplete, or `SESSION_SECRET` is shorter than 32 characters.

**"Could not find the function" or "permission denied":** `schema.sql` hasn't been run in this project, or `.env` has the public key instead of the secret one.

**Everything fails after a quiet week:** Supabase pauses unused free projects. Open the project in the Supabase dashboard and restore it.
