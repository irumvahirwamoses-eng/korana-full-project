# Korana

**Class support room** — a realtime peer-support system built for a class during the national practical examination.

Helpers outside the lab help students inside the lab: realtime chat, help-request queue with private 1:1 rooms, a pre-built project library, daily credentials set by the admin, and a discreet quick-hide mode.

- **Frontend:** React + Vite + Tailwind CSS v4 (responsive, dark mode)
- **Backend:** Node.js + Express + Socket.io
- **Database:** PostgreSQL (Neon, cloud) — or built-in SQLite for local testing
- **Files:** Cloudflare R2 (cloud) — or local disk for local testing
- **Auth:** day-scoped credentials assigned by the admin

---

## What you must have on your local PC

| Requirement | Why | Version |
|---|---|---|
| **Node.js** | Runs the server and the Vite build. Comes with `npm`. | **22.5 or newer** (tested on 24) |
| **A browser** | Chrome or Edge (needed for folder upload and quick-hide). | latest |
| **Internet** | Only for the one-time `npm install` of dependencies. | once |
| Git (optional) | Needed later for cloud deployment. | — |

You do **not** need: a database server, Docker, or any installation other than Node.js. The local database is built into Node.

> If you already have Node, verify with `node -v` (must print `v22.5.0` or higher).

---

## Run locally

```powershell
# 1. From the project folder, install everything (once)
npm install

# 2. Start both server (port 4000) and the React app (port 5173)
npm run dev
```

Then open **http://localhost:5173** in your browser.

First-run default admin account (change it after your first login):

```
username: admin
password: admin123
```

The admin account is only seeded the first time the server runs. To change the default, create a `.env` file (see `.env.example`) before the first run, e.g.:

```dotenv
ADMIN_USERNAME=yourname
ADMIN_PASSWORD=a-strong-password
SESSION_SECRET=some-long-random-string
```

> Tip: to run just the API (no React dev server) use `npm run dev:server` and visit **http://localhost:4000**.

---

## How it works (5-minute tour)

1. **Sign in** with the credentials your admin assigned for today. They only work on their assigned day.
2. **Dashboard** — see who's online, read announcements, track your progress.
3. **Chat** — the whole-class room, plus private rooms for each help session. Use the paperclip to send a file or a whole project folder (folders are zipped in your browser automatically).
4. **Help** — students post a request; helpers claim it and land in a private room with the student.
5. **Projects** — helpers upload finished projects (drag-drop a folder or a .zip); anyone can download them.
6. **Roster (admin)** — pick a date, add helpers and students, get auto-generated day credentials, copy a summary or export CSV.
7. **Discreet mode** — press `Ctrl+H` (or the eye button) to switch to a fake "Notes" screen instantly.

---

## Project structure

```
class_debug_system/
├── server/            # Express + Socket.io API
│   └── src/
│       ├── db/        # schema + driver (SQLite local / Postgres cloud)
│       ├── routes/    # auth, roster, help, projects, chat, announcements, progress
│       ├── sockets/   # realtime presence, chat, panic
│       ├── storage/   # local disk / Cloudflare R2
│       └── lib/
├── client/            # React + Vite + Tailwind app
│   └── src/
│       ├── pages/     # Login, Dashboard, Chat, Help, Projects, Roster
│       ├── components/
│       ├── context/   # auth, realtime data, toasts
│       └── lib/
├── uploads/           # local file storage (created automatically)
├── server/data/       # local SQLite database (created automatically)
└── .env               # configuration (copy from .env.example)
```

---

## Useful commands

```powershell
npm run dev          # run server + React app together (local dev)
npm run build        # build the React app into client/dist (for production)
npm start            # start the server, serving the built app on port 4000
```

---

## Cloud deployment (free)

See **DEPLOYMENT.md** for the step-by-step, all-free guide: **Render** (hosting) + **Neon** (PostgreSQL) + **Cloudflare R2** (10 GB file storage).
