# IEA factory ERP

A mobile-first ERP for a biscuit and wafer factory in 6th of October City, Egypt. Staff record events on their phones where they happen; managers get dashboards, approvals and alerts.

**These are clickable prototypes, not a production system.** There is no backend, database, real authentication or saved data. State lives in memory and disappears on reload. The project does have a tested design for four apps, a detailed rule set, a code system and real master data.

> **Contains real business data:** employee names, pay and deduction rules, recipes and stock balances. Keep the repository private wherever possible, and do not paste its contents into public tools.

## Run it

Needs [Node.js](https://nodejs.org) 20 or later. No install or internet connection is needed to run the apps.

```sh
npm start
```

Open http://localhost:8000. You can also open `apps/index.html` directly from disk.

| App | Folder | Demo PIN |
| --- | --- | --- |
| Security gate (`SEC-5-GRD`) | [`apps/gate/`](apps/gate/) | 45678, substitute 56789 |
| Mixer (`PRD-5-MIX`) | [`apps/mixer/`](apps/mixer/) | 12345 |
| Mixer dashboard, wide screen | [`apps/mixer/dashboard/`](apps/mixer/dashboard/) | none |
| Production manager (`PRD-2-MGR`) | [`apps/production-manager/`](apps/production-manager/) | 22222, deputy 33333 |
| Attendance, factory view | [`apps/attendance/`](apps/attendance/) | none |
| Attendance, department manager view | [`apps/attendance/manager/`](apps/attendance/manager/) | none |

Use a phone-sized window (390 × 844).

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

يضم هذا المستودع كل ما يلزم لمطوّر جديد كي يستلم المشروع ويشغّله دون الحاجة إلى Claude: التطبيقات، وشرح بناء كل تطبيق، وإجراءات التشغيل، ودورات العمل بين الأقسام، والسياسات، والأدلة، والبيانات. التطبيقات نماذج تجريبية بلا قاعدة بيانات ولا حفظ. ابدأ بملف [`docs/handover.md`](docs/handover.md).
