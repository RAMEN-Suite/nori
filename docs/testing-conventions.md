# Testing conventions

Test public contracts, not implementation structure. These rules follow [Sushi's testing conventions](https://github.com/RAMEN-Suite/sushi-angular/blob/main/docs/testing-conventions.md) and Core's accepted/rejected workflow tests, adapted to an application with local persistence.

## Select the test level

| Contract                                                                          | Test level                |
| --------------------------------------------------------------------------------- | ------------------------- |
| Model commands, validation, rollback, undo/redo, pure transformations             | Unit                      |
| Component inputs, outputs, rendered errors and keyboard logic                     | Unit with an Angular host |
| User journeys across screens, persistence after reload, native focus and popovers | Playwright E2E            |
| Geometry, clipping, scrolling, responsive layout, drag and resize                 | Playwright E2E            |

Do not duplicate a contract at both levels unless the browser integration is the risk. Browser persistence checks complement command units: a mocked save cannot prove that IndexedDB survives reload.

## Where tests live

- Unit specs remain beside their subject: `editor/src/app/**/*.spec.ts`.
- Shared unit helpers live in `editor/src/testing/`.
- Browser contracts live in `e2e/specs/`, with reusable user actions in `e2e/support/`.
- Playwright configuration is `e2e/playwright.config.ts`.

Sushi groups component specs in feature-local `testing/` folders. Nori retains its existing adjacent specs; the same behavioural rules apply without moving files merely to change their location.

## Unit tests

- Render a standalone host with realistic bindings. Change host signals and interact through the DOM.
- Assert public values, events, accessible roles, names, states, focus and rendered results. Use `await fixture.whenStable()` for asynchronous rendering.
- Cover applicable disabled, read-only, invalid, empty, keyboard, output, reset and cancellation behaviour.
- Do not call private or protected methods, snapshot complete DOM trees or test framework construction and trivial assignments.
- For Core-backed commands, build real small models and assert the resulting model, rollback and history. Mock persistence failures rather than model semantics.
- Give regressions a precondition and observable outcome. Confirm that the old behaviour fails for the intended reason; cover accepted and rejected inputs.
- Use `it.each` for input tables. Keep tests independent and restore globals and browser mocks after each case.
- Prefer type-safe stubs and shared helpers over unchecked casts and repeated fixtures.

The legacy `PropertyListHarness` still exposes protected methods. Migrate those cases to rendered-host contracts when changing that suite; do not treat it as the pattern for new tests. Existing animation mocks likewise do not replace browser coverage.

## Playwright model workflows

- Give each test one user-visible contract. Start with a fresh browser context; no test depends on a previous test's project.
- Use the actual create/import/edit controls. Do not call Angular debug APIs, private component methods or manipulate the application database to make a journey pass.
- Prefer roles, accessible names, labels and visible text. Use `data-testid` only for geometry surfaces without a user-facing identity.
- Request reduced motion by default; opt into motion only when animation is the contract.
- Use Playwright's retrying assertions. Do not add fixed sleeps or sample animation frames.
- For model changes, check the visible result and persistence after reload where relevant. Check the undone state before redoing, so a no-op cannot pass.
- Assert layout invariants such as contained, aligned or scrollable rather than arbitrary pixel positions or default colours.
- Run modelling journeys in Chromium, Firefox and WebKit. These initial journeys exercise desktop layout; add responsive cases where a different interaction is promised.
- Screenshots and traces are failure diagnostics, not committed fixtures. CI rejects focused tests and tests that pass only on retry.

## Commands

| Command                                                      | Scope                                          |
| ------------------------------------------------------------ | ---------------------------------------------- |
| `npm test`                                                   | All unit tests, single run                     |
| `npm run test:watch`                                         | Units in watch mode                            |
| `npx ng test editor --include="**/node-edit.dialog.spec.ts"` | One unit suite                                 |
| `npx playwright install chromium firefox webkit`             | Install the browser binaries                   |
| `npm run test:e2e`                                           | Model workflows in all three desktop engines   |
| `npm run test:e2e -- --project=chromium`                     | One browser                                    |
| `npm run test:e2e:ui`                                        | Interactive browser runner                     |
| `npm run verify`                                             | Lint, formatting, types, units and both builds |
| `npm run verify:e2e`                                         | Complete handoff gate including browsers       |

Playwright starts its own editor on `127.0.0.1:4201`, keeping the regular `4200` development server separate. CI installs browser system dependencies before running the browser gate.

## Keep or remove a test

A useful test explains which regression it catches, why it needs this level, whether an internal refactor preserves its assertions and what a failure means. Rewrite a test when those answers are unclear; do not remove valuable failure coverage just to reduce file count.

## Shared helpers

Import these from `editor/src/testing/` instead of writing local copies:

| Helper                          | Use it for                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `provideEnglishTranslations()`  | Real English labels in rendered components; add it to `providers`              |
| `requireElement(host, sel, T)`  | Querying the DOM with a type check and a readable failure                      |
| `typeInto(host, sel, value)`    | Changing a text control the way a user would                                   |
| `stubResizeObserver(onCreate?)` | Components that observe size; pair with `vi.unstubAllGlobals()` in `afterEach` |
| `memoryStorage(initial?)`       | Services that read or write `LocalStorageService`                              |

Add a helper here once a second spec needs the same setup.

## Coverage map

| Area                                         | Covered by                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Model commands, history, data types, sharing | `workspace-actions.service.spec.ts`, `removal-review.service.spec.ts`, `data-type-*.spec.ts`                                          |
| Property editing                             | `property-editing.service`, `property-list`, `property-form`, `property-type`, `property-suggestions`                                 |
| Value rules and schemas                      | `value-rules`, `format-rules`, `json-schema-rules`, `cardinality-options`                                                             |
| Annotation shapes and vocabularies           | `annotation-rule-row`, `shape-relation-form`, `annotation-vocabularies`, `vocabulary-categories`                                      |
| Levels and projects                          | `node-edit.dialog` (Unicode name limits), `create-model.dialog`, `project-edit.dialog`, `project-import`, `examples/correspondence`   |
| Graph                                        | `model-graph` (canvas and neighbourhood projection)                                                                                   |
| Shell and preferences                        | `application.state`, `shortcut.service`, `dialog.service`, `notification.service`, `interaction-state`, `settings-layout`, `tool-bar` |
| Translations                                 | `translations.spec.ts` (keys and placeholders match English)                                                                          |

Known gaps, in order of value:

1. **Project persistence** (`ProjectService`, `ProjectRepositoryService`, Dexie migrations). Needs `fake-indexeddb` as a dev dependency.
2. **Desktop IPC** (`electron/src/core/listener/`). Needs a small Vitest setup for `electron/` with a mocked `electron` module.
3. **Shape editor and neighbourhood flows** (`shape-editor.component.ts`, `node-neighbourhood.component.ts`). Cover selection, cancellation and navigation before extracting smaller components. File length alone is not a prerequisite for testing.
4. **Graph layout and geometry** (`graph.layout.ts`, `graph.geometry.ts`). Pure functions, cheap to cover once layout behaviour settles.
