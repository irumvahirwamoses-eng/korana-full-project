# Deploying Korana — 100% free, step by step

Three free services, no credit card required:

| Service | What it does | Free tier used |
|---|---|---|
| **Neon** | PostgreSQL database | 0.5 GB per project, 100 compute-hours/mo |
| **Cloudflare R2** | Stores project files / uploads | **10 GB**, 1M writes, 10M reads, zero egress |
| **Render** | Runs the Node.js server + serves the app | 750 hours/mo (free web service) |

Total cost: **$0/month.**

> ⚠️ Free tiers change. This guide is accurate as of 2026 — if a service changes its free plan, the setup steps below still work the same.

---

## Before you start

- Create a free account on [GitHub](https://github.com) and install [Git](https://git-scm.com/downloads).
- Create a private GitHub repository (e.g. `korana`).
- Put the project into it:

```powershell
git init
git add .
git commit -m "Korana initial"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/korana.git
git push -u origin main
```

---

## Step 1 — Create the database (Neon)

1. Go to [neon.tech](https://neon.tech) → **Sign up** (Google/GitHub) → **Create a project**.
   - Pick a region close to Rwanda if offered (e.g. Frankfurt).
   - Name it `korana`.
2. On the dashboard, click **Connect**.
3. Copy the **pooled connection string** that starts with `postgresql://…`. It looks like:
   ```
   postgresql://user:password@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require
   ```
   Keep it safe — you'll paste it into Render in Step 4.

> The tables are created automatically the first time the app starts. Nothing to import.

---

## Step 2 — Create file storage (Cloudflare R2)

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) → **Sign up** → verify your email.
2. Sidebar → **R2** → **Create bucket**.
   - Name it something like `korana-files`.
   - Region: **EU** (closest to Rwanda) or **Automatic**.
3. Click **Manage R2 API Tokens** → **Create API Token**.
   - Set the token name `korana`, and give it **Object Read & Write** permissions on that bucket.
   - Copy the three values shown (shown **once only**):
     - **Access Key ID**
     - **Secret Access Key**
4. Your **Account ID** is on the R2 overview page (top right / sidebar).

You now have 4 values: `ACCOUNT_ID`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`, `BUCKET` name.

---

## Step 3 — Host the app (Render)

1. Go to [render.com](https://render.com) → **Sign up** (connect GitHub). No card needed.
2. **New → Web Service** → connect your `korana` repo.
3. Fill the form:
   - **Name:** `korana`
   - **Region:** `Frankfurt (EU Central)` (closest to Rwanda)
   - **Branch:** `main`
   - **Runtime:** `Node`
   - **Build Command:**
     ```
     npm install && npm run build
     ```
   - **Start Command:**
     ```
     npm start
     ```
   - Plan: **Free**
4. Open the **Environment** tab and add these variables:

   | Key | Value |
   |---|---|
   | `DATABASE_URL` | the Neon pooled connection string from Step 1 |
   | `R2_ACCOUNT_ID` | your Cloudflare account ID |
   | `R2_ACCESS_KEY_ID` | R2 token access key |
   | `R2_SECRET_ACCESS_KEY` | R2 token secret |
   | `R2_BUCKET` | `korana-files` (your bucket name) |
   | `SESSION_SECRET` | any long random string (generate one at bitwarden.com/password-generator) |
   | `ADMIN_USERNAME` | your admin login |
   | `ADMIN_PASSWORD` | a strong admin password |
   | `APP_TZ_OFFSET` | `2` (Rwanda is UTC+2) |
   | `MAX_UPLOAD_MB` | `300` |
   | `GEMINI_API_KEY` | *(optional)* free key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey) — enables the "Korana AI" assistant in chat |
   | `GEMINI_MODEL` | `gemini-2.0-flash` |

5. Click **Deploy**. Wait 2–5 minutes. When it finishes, you'll get a URL like:
   ```
   https://korana.onrender.com
   ```
6. Open that URL, sign in with the admin credentials you set above, and test it.

> **Admin note:** the admin account is created the first time the server starts, using `ADMIN_USERNAME` / `ADMIN_PASSWORD`. If you change these later, change them before first boot, or add users manually from the Roster page.

---

## Step 4 — Keep it awake (free)

Render's free server goes to sleep after ~15 minutes without traffic, and takes ~30–60s to wake up. Fix it with a free uptime monitor that pings it every 5 minutes:

1. Go to [uptimerobot.com](https://uptimerobot.com) → **Sign up** → **Add New Monitor**.
2. Type: **HTTP(s)**, URL: `https://korana.onrender.com/api/health`, interval: **5 minutes**.
3. Save. The monitor will never sleep you, and it also emails you if the app goes down.

---

## Step 5 — After deployment

- Open your live URL → log in as admin → open **Roster** → pick **today's date** → add that day's helpers and students. Korana generates usernames/passwords for each day and shows them to you once (plus a **Copy summary** / **CSV** button).
- Share the app URL + the day's credentials with your classmates.
- Upload a few finished projects on the **Projects** page so the library isn't empty.

---

## Updating the app later

Any change you push to GitHub is deployed automatically by Render.

```powershell
git add .
git commit -m "describe your change"
git push
```

---

## Keeping your data safe

- **Uploads** live in Cloudflare R2 — they survive restarts. The **database** lives in Neon — it survives too.
- To back everything up: in Neon, use **Settings → Backups** / PITR; in R2, download the bucket contents occasionally, or enable **R2 Lifecycle → keep a copy**.
- Do **not** push `.env` to GitHub (it's already in `.gitignore`).

---

## Common problems

| Problem | Fix |
|---|---|
| App loads but `Sign in` fails with "Invalid credentials" | You're using the wrong day. Credentials are valid only on the assigned date (per `APP_TZ_OFFSET`). |
| First login: "admin" rejected | The admin account was already seeded once with older values. Edit users via Roster, or reset by changing `ADMIN_PASSWORD` **before** the first boot. |
| Uploads fail with "File is too large" | Raise `MAX_UPLOAD_MB` (Render free limit is ~512 MB per request). |
| Cold start is slow (spinner for ~30s) | Normal on the free plan. The UptimeRobot monitor keeps it warm. |
| Realtime chat shows "Reconnecting…" | Render free services restart periodically; wait a few seconds — it reconnects automatically. |

---

## How much did this cost?

**$0.** Forever (as long as you stay inside the free tiers: ~10 GB of files, under ~100 compute-hours of database, and the Render free sleep schedule).

If your class ever outgrows it, the cheapest upgrades are: Render **Starter** (~$7/mo, always-on, no cold starts) and more R2 storage (~$0.015/GB).
