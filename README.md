# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:


## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
# Lawrence Demonstration School Workspace

React/Vite frontend with an Express API, SQLite persistence, and server-side staff authentication.

## Local setup

1. Install dependencies with `npm ci`.
2. Copy `.env.example` to `.env` and set a real admin email and a unique password of at least 12 characters. Do not commit `.env`.
3. Run `npm run dev`. Vite starts at `http://127.0.0.1:5173/` and proxies `/api` to the API on port 3001.

On first startup, the server creates the Headmistress account from `HEADMISTRESS_EMAIL` and `HEADMISTRESS_PASSWORD`, hashing the password before saving it. Add teacher accounts from the Headmistress workspace.

## Hosting on Render

1. Push this repository to GitHub and create a Render Blueprint from `render.yaml`.
2. Enter `HEADMISTRESS_EMAIL` and `HEADMISTRESS_PASSWORD` as secret environment values in Render. Use a unique password; it must be at least 12 characters.
3. Keep the attached persistent disk mounted at `/var/data`. SQLite stores the shared school records there; do not deploy this as a static site or remove the disk.

The production server serves the built frontend and API from the same origin. Staff passwords are bcrypt-hashed, sessions use HTTP-only secure cookies, and write endpoints enforce staff roles. Parents can view approved homework and submit questions subject to rate limiting.

SQLite is intended for a single server instance with a persistent disk. For multiple app instances, use a managed database such as PostgreSQL and shared session storage. Set up backups for the persistent disk before using real school records.
