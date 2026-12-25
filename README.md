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

You can't add a laborer until there's a contractor, because every laborer belongs to one.

## Everyday tasks

**Add someone.** The admin opens **Add user**, fills in the details, and sends the person their temporary password. They have to choose their own when they first sign in.

**Someone forgot their password.** Open **Users > Reset Password** and send them the new temporary one.

**The admin forgot theirs.** Run this in the project folder. Capital letters in the username matter.

```powershell
npm run reset-admin -- yourname
```

**Pay a laborer.** Pay them first, then open **Laborers > Record payment**. The app only keeps the record, and a payment can't be changed afterwards.

**See what was spent.** Open **Expense summary**, choose one or three months, then print it or download it for Excel.

**Final approval deletes the photo.** This frees storage and can't be undone. The rest of the bill is kept. If you need a photo for your accounts, save it before you approve.

**Someone left.** Open **Users > Deactivate**. Accounts are never deleted, so their bills and history stay.

## Demo and tests

Both run on a throwaway database on your computer and never touch Supabase. They need one extra package, which isn't part of the app:

```powershell
npm install --no-save @electric-sql/pglite
```

```powershell
npm test
```

```powershell
node scripts/demo.js
```

The demo opens at http://127.0.0.1:3180. Its sample logins are at the top of [scripts/demo.js](scripts/demo.js). Your real login won't work there, and the sample ones won't work in the real app.

## Deploy to Vercel

Add `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `SESSION_SECRET` under **Project Settings > Environment Variables**, then redeploy. Use a different `SESSION_SECRET` from your local one.

## How it fits together

| Path | What's there |
|---|---|
| `public/` | The pages, in plain HTML, CSS and JavaScript |
| `server/routes/` | The API |
| `server/photos.js` | Photo storage; the only file to change if you move photos elsewhere |
| `supabase/schema.sql` | Tables, access rules, and the functions that move money |
| `public/js/i18n.js` | Hindi and Marathi. Add new worker-facing text here, or a test fails. |
| `public/js/theme.js` | Light and dark mode |
| `scripts/` | Create or reset an admin, and run the demo |
| `test/` | Tests |

Approvals run inside database functions so that the bill, transaction, balance and audit entry change together. Don't replace them with separate updates from the server: a failure halfway would leave the balance wrong.

## When something goes wrong

**"Invalid username or password" when you're sure it's right:** check the address. `localhost:3000` is the real app and `127.0.0.1:3180` is the demo.

**"Too many wrong passwords":** wait 15 minutes, or have the admin reset the password. For the admin's own login, use `npm run reset-admin`.

**"Missing settings" on start:** `.env` is missing or incomplete, or `SESSION_SECRET` is shorter than 32 characters.

**"Could not find the function" or "permission denied":** `schema.sql` hasn't been run in this project since the last update, or `.env` has the public key instead of the secret one.

**Everything fails after a quiet week:** Supabase pauses unused free projects. Open the project in the Supabase dashboard and restore it.
