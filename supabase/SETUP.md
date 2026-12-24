# Supabase Setup

End-to-end walkthrough to stand up the pilot database. No prior Supabase experience needed. Takes ~15 minutes.

**What you'll end up with:**
- A Supabase project for the pilot (free tier)
- Schema applied (13 tables, RLS, 2 functions)
- Lookup data seeded (departments, roles, places, event codes)
- Two credentials to hand back to the developer: `PROJECT_URL` + `ANON_KEY`

**What this does NOT do:**
- Load the people / buses / rosters — that happens after the manager approves `supabase/seed-review/seed-for-review.xlsx` (task #4).
- Deploy any app — that's Netlify (task #10).

---

## 0. Prerequisites

You need:
- A **web browser** (no CLI, no node install required).
- A **Google or GitHub account** — Supabase sign-up uses OAuth.
- The files in this repo — specifically:
  - `supabase/migrations/20261224120000_init.sql`
  - `supabase/seed.sql`

You do **not** need:
- To install the Supabase CLI.
- To set up Docker.
- Any local Postgres.

---

## 1. Create the Supabase account

1. Go to **https://supabase.com** → click **Start your project** (top right).
2. Sign in with Google or GitHub.
3. First-time only: Supabase will ask you to **create an organization**. Name it something stable like `iea-factory` or your company name. Pick the **Free** plan.

---

## 2. Create the project

Inside your organization, click **New project**.

Fill in:

| Field | Value | Notes |
|---|---|---|
| **Project name** | `iea-factory-pilot` | Appears in URLs; can't rename later. Keep it specific. |
| **Database password** | **Click "Generate a password"** — then **save the password somewhere safe** (1Password, Keeper, a text file, whatever — but **do not lose it**) | This is NOT the password you'll use day-to-day. It's for direct database access (emergencies, DB migrations, etc.). Losing it means resetting it via Supabase support. |
| **Region** | **Frankfurt (eu-central-1)** | Closest to Egypt. Lower latency from the factory. |
| **Pricing plan** | **Free** | Free tier: 500 MB database, 2 GB bandwidth/month, 50,000 monthly active users. More than enough for the pilot. |

Click **Create new project**. Wait ~2 minutes for provisioning (coffee break).

When the dashboard loads, you'll see tabs on the left: **Table Editor**, **Authentication**, **SQL Editor**, **Database**, **Edge Functions**, **Storage**, **Realtime**, **Logs**, **API Docs**, **Settings**.

---

## 3. Save the credentials

Go to **Settings** (bottom of the left sidebar, gear icon) → **API**.

Three values appear. Save all three somewhere safe:

| Value | What it's for | Who sees it |
|---|---|---|
| **Project URL** (`https://xxxxxx.supabase.co`) | The base URL every app points at | OK to share — ends up in the client JS anyway |
| **anon public key** (long JWT starting `eyJ…`) | The public key the gate app uses to talk to the DB | OK to share — ends up in client JS |
| **service_role secret** (another long JWT) | **Full database access, bypasses RLS** | **NEVER share.** Not with me, not in Slack, not in the browser. Only for server-side seeds and admin ops. |

**Hand the developer:**
- **Project URL**
- **anon public key**

Keep to yourself:
- Database password (from step 2)
- service_role secret

---

## 4. Apply the schema migration

4.1. On the Supabase dashboard, click **SQL Editor** (left sidebar, scroll icon) → **+ New query**.

4.2. Open the file **`supabase/migrations/20261224120000_init.sql`** on your computer (a text editor or VS Code). Select all (`Cmd+A`) → copy (`Cmd+C`).

4.3. Paste it into the SQL Editor on Supabase.

4.4. Click **Run** (bottom right, or `Cmd+Enter`).

4.5. **Expected output:** something like `Success. No rows returned` plus a scroll of `NOTICE` lines. No red error messages.

4.6. **Verify:** click **Table Editor** (left sidebar). You should see these 15 tables listed:
- `agency_requirements`
- `agency_workers`
- `bus_riders`
- `buses`
- `departments`
- `event_codes`
- `events`
- `guard_sessions`
- `people`
- `people_departments`
- `people_places`
- `places`
- `roles`
- `vehicle_book`
- `visitor_book`

All empty (0 rows). That's correct.

### Troubleshooting

| Error | Cause | Fix |
|---|---|---|
| `extension "pgcrypto" is not available` | Extremely unlikely — Supabase ships with it preloaded. | Go to **Database → Extensions**, search `pgcrypto`, click **Enable**. Re-run the migration. |
| `relation "people" already exists` | You've run the migration before. | Either skip this step (schema is already there), or if you want a clean reset: **Database → Backups** → **Reset** (destructive), then re-run. |
| `syntax error at or near "X"` | File got corrupted during copy-paste (common with large files). | Re-copy from the raw file; don't copy through a Markdown preview. |

---

## 5. Apply the seed

5.1. Still in **SQL Editor**, click **+ New query**.

5.2. Open **`supabase/seed.sql`** on your computer. Copy its entire contents.

5.3. Paste into the new query tab.

5.4. Click **Run**.

5.5. **Expected output:** `Success. No rows returned.`

5.6. **Verify:** go to **Table Editor** → click `departments`. Should see **11 rows** (الإدارة العامة, الإنتاج, الجودة, الصيانة, ...).

Check `roles` → **25 rows**. Check `event_codes` → **26 rows**. Check `agency_requirements` → **3 rows** (today's date, 3 roles).

---

## 6. (Optional for pilot) Enable email auth for the manager dashboard

**Skip this if you're only setting up the gate for now.** Add it when task #9 lands.

6.1. Go to **Authentication** (left sidebar, person icon) → **Providers**.

6.2. **Email** is enabled by default. Click into it and ensure:
- **Enable email provider** = ON
- **Confirm email** = OFF (for the pilot, so magic-link works without a confirm step; turn ON later)
- **Enable Magic Link** = ON

6.3. Go to **Authentication → URL Configuration**:
- **Site URL**: leave blank for now (will fill once Netlify URL exists)
- **Redirect URLs**: same

---

## 7. (Optional for pilot) Enable pg_cron

Only needed when we restore `close_stale_sessions` in task #11. Skip for now.

When you do:
- **Database → Extensions** → search `pg_cron` → **Enable**.
- Then run the `cron.schedule(...)` calls from `supabase/design-notes.md §2`.

---

## 8. What to send me

After steps 1–5 are done:

```
PROJECT_URL  = https://xxxxxx.supabase.co
ANON_KEY     = eyJ...                     (the long "anon public" one, NOT service_role)
```

Please paste those into the chat. I'll wire them into the gate app config (apps/gate/index.html or a shared env file), and task #7 (wire gate to Supabase) becomes unblocked.

**Do not send:** database password, service_role key, or anything you labeled "secret."

---

## 9. Later: a second project for production

When the pilot is cleared and you want a real production environment:

1. Repeat steps 2–5 on a new project named `iea-factory-prod` (same region, same free plan — can upgrade to Pro ($25/mo) if needed for daily backups).
2. Keep pilot and prod databases separate.
3. Netlify will have two environments (preview → pilot, production → prod) with different `SUPABASE_URL` + `ANON_KEY` env vars per environment.
4. Nothing migrates automatically between them — this is intentional.

---

## 10. Common questions

| Question | Answer |
|---|---|
| **Can I apply migrations via the CLI instead of the dashboard?** | Yes, once we have more than one migration. Install `brew install supabase/tap/supabase`, then `supabase link --project-ref <ref>` and `supabase db push`. For now the dashboard is simpler. |
| **What happens if I rerun the seed?** | It's idempotent — every INSERT uses `ON CONFLICT DO NOTHING` or `DO UPDATE`. Safe to rerun. |
| **What if I messed up the migration halfway?** | Easiest: **Database → Backups → Reset** (destructive) and start over. Nothing's live yet. |
| **How do I see errors?** | **Logs** (left sidebar) → **Postgres Logs**. Every SQL error is logged there with timing and query text. |
| **What's the free-tier limit?** | 500 MB DB, 2 GB bandwidth/month, 50k monthly active users, 7-day log retention. For a factory with ~100 people and ~100 events/day, well within limits for months. |
| **Can I pause the project to save cost?** | Free tier auto-pauses after 7 days of inactivity. Clicking **Restore** wakes it up (~30 seconds). Pilot usage keeps it active. |
| **Do I need to enable Realtime?** | On by default for all tables. The attendance dashboard uses it when task #8 lands. No action needed now. |

---

## 11. Rollback (break glass)

If you want to start completely fresh:

1. **Settings → General → Danger zone → Delete project.**
2. Confirm by typing the project name.
3. Start again from step 2 of this guide.

No cost to recreate. All the SQL files in this repo are re-runnable.
