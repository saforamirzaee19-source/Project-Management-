# Forma

Forma is a small project-management app built with the Next.js App Router and
Tailwind CSS. Application code lives under `src/`; project configuration,
environment files, and `public/` stay at the repository root.

## Run locally

Install Node.js dependencies (Node.js 22.5 or newer is required for the
built-in SQLite driver):

```sh
npm install
```

Set up the Auth.js secret by copying `.env.example` to `.env.local` and
replacing the placeholder with a random value. Then start the app:

```sh
npm run dev
```

The app is available at `http://localhost:3000`. There is no separate database
server to launch: the app stores accounts, sessions, projects, tasks, and task
comments in the root `db.sqlite` SQLite database. On first startup, existing
data in `db.json` is imported automatically; the JSON file is left unchanged as
a backup. Keep the SQLite database writable and on persistent storage while
the app runs. Set `DATABASE_PATH` in `.env.local` to an absolute path or a path
relative to the project root to use a different database file.

Passwords are salted and hashed with PBKDF2. Auth.js uses its Credentials
provider with persistent, 30-day JWT cookies and records active sessions in
SQLite; signing out removes the corresponding session record. Protected
pages and API reads require an authenticated session. Registration, account,
project, and task forms are validated with Zod; login checks credentials on
the server without client-side password-strength validation. Open a project
from the projects page to view its details and related tasks at `/project/:id`.

The Next.js App Router and API handlers are in `src/app`, with shared
components, views, services, and validation alongside them under `src/`.

Users can create an account, sign in, and update their name, email, or password
from `/account`. New accounts are always regular users. To bootstrap or
migrate an existing account to administrator, register it in the app, then run
the following from the project root:

```sh
npm run admin:promote -- admin@example.com
```

The command updates that account's role in SQLite; administrators can grant
or remove administrator access for other users at `/admin`. Role changes are
checked on the server; users cannot change their own role, and the last
administrator cannot be demoted.

The Projects page can be filtered by project owner or member and by a due-date
range. The Tasks page can be filtered by assignee or creator and by a due-date
range; both lists also retain their text search filter. Open a task's Edit
dialog to read and add comments to its discussion.

Project and task followers receive in-app and email notifications about
changes, and administrators receive notifications for all changes except
actions they perform themselves. Following a project also follows its tasks,
including tasks created later; task creators follow their task automatically.
In-app notifications are available from the Notifications page. To enable
email delivery, add `RESEND_API_KEY`, a verified `RESEND_FROM_EMAIL`, and
`APP_URL` to `.env.local`; the app logs email delivery failures while keeping
the in-app notification available.

## Other commands

- `npm run lint` checks the source files.
- `npm run build` creates the production build.
- `npm run preview` serves the production build (run `npm run build` first).
- `npm run admin:promote -- <email>` promotes an existing account to admin.
