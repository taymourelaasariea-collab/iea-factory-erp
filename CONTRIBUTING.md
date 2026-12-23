# Working on this project

## Set up

Node 20 or later. Python 3.9 or later for the data script. Chrome or Chromium for the tests.

```sh
npm install
npm start      # http://localhost:8000
npm test
```

## Making a change

1. Branch from `main`.
2. Change the app. Keep the [screen rules](docs/policies/business-rules.md#screen-rules).
3. Run `npm test`. After editing `data/master-data.json`, run `npm run data:embed` first.
4. In the same commit, update what the change touches:

| Changed | Also update |
| --- | --- |
| Any screen | That app's [user guide](docs/user-guides/), [change log](docs/changelogs/) and [build notes](docs/apps/) |
| A step staff follow | The matching [SOP](docs/sop/) |
| A link between departments, or an event | The links and routing tables in the [factory guide](docs/reference/factory-apps-guide.md), [events](docs/architecture/events-and-alerts.md) and the [process](docs/processes/) |
| A product or recipe number | `data/master-data.json`, the source spreadsheet, `PRODUCTS` in the mixer app and `RCP` in the production manager app |
| A rule | [Business rules](docs/policies/business-rules.md) |

5. Open a pull request that says what changed for the user.

## Language

App text is Egyptian colloquial Arabic. User guides match it. SOPs and policies are in Modern Standard Arabic. Technical documents are in English.

## Never commit

Real passwords, PINs, national ID numbers or photos, phone numbers, salaries, or petty cash records.
