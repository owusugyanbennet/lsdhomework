# Lawrence Demonstration School Workspace

React/Vite frontend with an Express API, server-side staff authentication, and shared records in Neon Postgres on Vercel. Local development uses SQLite.

## Local setup

1. Install dependencies with `npm ci`.
2. Create a local `.env` with `HEADMISTRESS_EMAIL` and a unique `HEADMISTRESS_PASSWORD` of at least 12 characters. Keep `.env` private; it is ignored by Git.
3. Run `npm run dev`. Vite starts at `http://127.0.0.1:5173/` and proxies `/api` to the API on port 3001.

On first startup, the server creates the Headmistress account and hashes the password before saving it. Add teacher accounts from the Headmistress workspace.

## Deploy on Vercel

1. Create a Neon Postgres database and copy its pooled connection string.
2. Import this GitHub repository into Vercel. Nitro builds the Vite app and routes `server/routes/api/[...path].js` to the Express API as a Vercel Function.
3. In Vercel Project Settings → Environment Variables, set `DATABASE_URL`, `HEADMISTRESS_EMAIL`, and `HEADMISTRESS_PASSWORD`. Use a unique password of at least 12 characters. Apply the variables to Production and Preview environments as needed, then redeploy.

`DATABASE_URL` is a secret; never add it to a `VITE_` variable or commit it. The production API uses Neon over HTTP, so no local database file is needed on Vercel. Staff passwords are bcrypt-hashed, sessions use HTTP-only secure cookies, and write endpoints enforce staff roles. Parents can view approved homework and submit questions subject to rate limiting.

Homework images are limited to 3 MB to fit Vercel Function request limits. Existing local SQLite records are not automatically copied to Neon; import any records you need before relying on the hosted database. Configure Neon backups before storing real school records.
