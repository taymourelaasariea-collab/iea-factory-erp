# IEA factory ERP

A mobile-first ERP for a biscuit and wafer factory in 6th of October City, Egypt. Staff record events on their phones where they happen; managers get dashboards, approvals and alerts.

**Gate, attendance and admin are live-wired to Supabase.** Mixer and production-manager are still clickable prototypes with no saved data. The project has a tested schema, a PIN-based auth layer, and real master data for the pilot.

> **Contains real business data:** employee names, pay and deduction rules, recipes and stock balances. Keep the repository private wherever possible, and do not paste its contents into public tools.

## Run it locally

Needs [Node.js](https://nodejs.org) 20 or later.

```sh
cp .env.example .env          # fill in SUPABASE_URL + SUPABASE_ANON_KEY
node --env-file=.env scripts/make-env-js.mjs   # writes apps/shared/env.js
npm start
```

Open http://localhost:8000. Use a phone-sized window (390 × 844).

| App | Folder | Auth |
| --- | --- | --- |
| Security gate | [`apps/gate/`](apps/gate/) | PIN from manager |
| Attendance dashboard | [`apps/attendance/`](apps/attendance/) | PIN from manager |
| Attendance — manager view | [`apps/attendance/manager/`](apps/attendance/manager/) | PIN from manager |
| Admin | [`apps/admin/`](apps/admin/) | Manager PIN |
| Mixer (prototype) | [`apps/mixer/`](apps/mixer/) | demo PIN 12345 |
| Mixer dashboard (prototype) | [`apps/mixer/dashboard/`](apps/mixer/dashboard/) | none |
| Production manager (prototype) | [`apps/production-manager/`](apps/production-manager/) | demo PIN 22222 |

## Deploy to Netlify

The repo ships a [`netlify.toml`](netlify.toml) — connect the GitHub repo in the Netlify dashboard and set two environment variables:

| Variable | Where to find it |
| --- | --- |
| `SUPABASE_URL` | Supabase Dashboard → Settings → API |
| `SUPABASE_ANON_KEY` | Supabase Dashboard → Settings → API → Publishable key |

Netlify runs `node scripts/make-env-js.mjs`, which writes `apps/shared/env.js` from those vars, then publishes the `apps/` directory. No build tools or npm install needed.

## Test it

```sh
npm install
npm test
```

The test opens every page in Chrome with the internet blocked, logs in, presses buttons across the screens, and fails on any script error, missing file or outside request.

## Structure

```text
apps/                 The prototypes, one folder each
  shared/             Template runtime, React and the font, all stored locally
data/
  master-data.json    Products, recipes, materials, packaging and stock
  source/             The owner's original spreadsheets
docs/
  handover.md         Start here
  architecture/       Overview, data model, events and alerts
  apps/               How each app is built, in detail
  processes/          How work moves between departments
  sop/                Standard operating procedures (Arabic)
  policies/           Business rules, leave regulation
  user-guides/        Staff manual for each app (Arabic)
  changelogs/         History and owner decisions for each app (Arabic)
  reference/          Factory guide: codes, alert routing, department links (Arabic)
scripts/              Local server, master data embedding
tests/                Browser smoke test
```

New to the project? Read the [handover](docs/handover.md), then the [business rules](docs/policies/business-rules.md), then [how the apps are built](docs/apps/README.md). To change something, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Third-party code

React 18.3.1 (MIT) and IBM Plex Sans Arabic (SIL Open Font License). Their licences are beside the files.

## ملخص بالعربية

يضم هذا المستودع كل ما يلزم لمطوّر جديد كي يستلم المشروع ويشغّله دون الحاجة إلى Claude: التطبيقات، وشرح بناء كل تطبيق، وإجراءات التشغيل، ودورات العمل بين الأقسام، والسياسات، والأدلة، والبيانات. شاشة الأمن والحضور والإدارة متصلة بقاعدة Supabase؛ باقي التطبيقات نماذج تجريبية. ابدأ بملف [`docs/handover.md`](docs/handover.md).
