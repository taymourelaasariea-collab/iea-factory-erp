# How the apps are built

| App | Role | Source | Build notes |
| --- | --- | --- | --- |
| Mixer and dashboard | `PRD-5-MIX` | [`apps/mixer/`](../../apps/mixer/) | [mixer.md](mixer.md) |
| Security gate | `SEC-5-GRD` | [`apps/gate/`](../../apps/gate/) | [gate.md](gate.md) |
| Attendance, two views | General manager, HR, managers | [`apps/attendance/`](../../apps/attendance/) | [attendance.md](attendance.md) |
| Production manager | `PRD-2-MGR` | [`apps/production-manager/`](../../apps/production-manager/) | [production-manager.md](production-manager.md) |

## Files in an app

| File | Content |
| --- | --- |
| `index.html` | The markup of **all** screens, inside `<template id="app-template">` |
| `app.js` | Demo data, constants, one class with the state and logic, then `AppRuntime.mount(...)` |
| `styles.css` | Shared classes for that app. Most styling is inline in the template |

`apps/shared/` holds the runtime, React 18.3.1 and the IBM Plex Sans Arabic font.

## The runtime

[`runtime.js`](../../apps/shared/runtime.js) is about 160 lines. It compiles the template once and re-renders it through React when state changes.

```html
<template id="app-template">
  <button onClick="{{ add }}">+1</button>
  <sc-if value="{{ hasItems }}">
    <sc-for list="{{ items }}" as="it"><p>{{ it.name }}</p></sc-for>
  </sc-if>
</template>
```

```js
(function () {
class DemoApp extends AppRuntime.View {
  constructor(props) { super(props); this.state = { n: 0 }; }
  renderVals() {
    var s = this.state, self = this;
    return {
      add: function () { self.setState({ n: s.n + 1 }); },
      hasItems: s.n > 0,
      items: Array.from({ length: s.n }, function (_, i) { return { name: 'Item ' + (i + 1) }; })
    };
  }
}
AppRuntime.mount(DemoApp, {});
})();
```

Rules:

- `{{ }}` takes a dotted path or a literal. It never evaluates an expression, so compute everything in `renderVals()`.
- There is no `else`. Return a second flag for the opposite case.
- `hint-*` attributes in the older markup are ignored.
- The class is a normal React component: `setState`, `componentDidMount` and the rest work as usual.

## The pattern every app follows

1. **Screens are flags.** `state.screen` holds the current screen; `renderVals()` returns `isHome`, `isPlan` and so on; each screen is one `<sc-if>`.
2. **Every action goes through `commit()`.** It saves a snapshot for undo, applies the change, adds a line to the log and shows a message naming the event code and who receives it.
3. **Selection styles come from helpers.** `sel(on)` returns the background, text and border colours.
4. **Constants carry the rules.** Times, limits and lists sit at the top of `app.js`. Many comments there give the date the owner decided them.
5. **Validation blocks the button.** An invalid request shows a grey button and the reason in red.
6. **One navigation bar everywhere.** Copy the `role="navigation"` block as it is: back (one step, `goBack`), home (`navHome`, which also resets the current step) and exit (`askExit`, then `logout`). `backOff` and `homeOff` grey out the first two on the main page. New sub-steps must be reset in `navHome`.

## How each app was made

1. Choose the first person who records something in that module, and what they record.
2. Read the [factory guide](../reference/factory-apps-guide.md) for the codes, alert routes and links with other departments.
3. Build the screens on the mixer app's layout and the [screen rules](../policies/business-rules.md#screen-rules).
4. Load real names and data where they exist; label estimates.
5. Review with the owner, one change at a time, and record each in the [change log](../changelogs/).
6. Write the [user guide](../user-guides/) and update the links table in the factory guide.

## Adding an app

1. Copy the folder of the closest existing app and keep `styles.css`.
2. Replace the template and class. Change the relative paths to `shared/` if the folder is deeper.
3. Add a link in `apps/index.html` and a line in `PAGES` in `tests/smoke.test.mjs`.
4. Run `npm test`.
5. Add build notes here, a user guide, a change log and any new SOP.
