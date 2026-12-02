# Forma

Forma is a small project-management app built with the Next.js App Router and
Tailwind CSS. Application code lives under `src/`; project configuration,
environment files, and `public/` stay at the repository root.

## Run locally

Install Node.js dependencies:

```sh
npm install
```

Set up the Auth.js secret by copying `.env.example` to `.env.local` and
replacing the placeholder with a random value. Then start the app:

```sh
npm run dev
```

The app is available at `http://localhost:3000`. There is no separate database
server to launch: the app stores accounts, sessions, projects, and tasks in the
root `db.json` file. Keep this file writable and persistent while the app runs.
Passwords are salted and hashed with PBKDF2. Auth.js uses its Credentials
provider with persistent, 30-day JWT cookies and records active sessions in
`db.json`; signing out removes the corresponding session record. Protected
pages and API reads require an authenticated session. Project, task, and
sign-in form inputs are validated with Zod. Open a project from the projects
page to view its details and related tasks at `/project/:id`.

The Next.js App Router and API handlers are in `src/app`, with shared
components, views, services, and validation alongside them under `src/`.

Users can create an account, sign in, and update their name, email, or password
from `/account`. New accounts are always regular users. To bootstrap the first
administrator, register the account, stop the development server, and set that
account's `"role"` to `"admin"` in the `accounts` array in `db.json`. After
restarting the app, administrators can grant or remove administrator access at
`/admin`. Role changes are checked on the server; users cannot change their own
role, and the last administrator cannot be demoted.

## Other commands

- `npm run lint` checks the source files.
- `npm run build` creates the production build.
- `npm run preview` serves the production build (run `npm run build` first).
