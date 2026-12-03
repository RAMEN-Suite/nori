# Testing conventions

Test public contracts, not implementation structure. These rules follow [Sushi's testing conventions](https://github.com/RAMEN-Suite/sushi-angular/blob/main/docs/testing-conventions.md) and Core's accepted/rejected workflow tests, adapted to an application with local persistence.

## Select the test level

| Contract                                                                          | Test level                |
| --------------------------------------------------------------------------------- | ------------------------- |
| Model commands, validation, rollback, undo/redo, pure transformations             | Unit                      |
| Component inputs, outputs, rendered errors and keyboard logic                     | Unit with an Angular host |
| User journeys across screens, persistence after reload, native focus and popovers | Playwright E2E            |
| Geometry, clipping, scrolling, responsive layout, drag and resize                 | Playwright E2E            |

Angular separates [isolated logic and component DOM tests](https://angular.dev/guide/testing/components-basics) from [end-to-end user journeys](https://angular.dev/tools/cli/end-to-end). Choose the least expensive level that can observe the failure; there is no test-count target for Nori. Keep distinct rejection, rollback, persistence and navigation cases. Remove duplicated assertions and implementation checks rather than merging unrelated contracts to reduce a number.

Do not duplicate a contract at both levels unless the browser integration is the risk. Browser persistence checks complement command units: a mocked save cannot prove that IndexedDB survives reload.

## Where tests live

- Unit specs remain beside their subject: `editor/src/app/**/*.spec.ts`.
- Shared unit helpers live in `editor/src/testing/`. They provide synchronous catalogues for component tests; the production translation loader remains asynchronous and has its own tests.
- Browser contracts live in `e2e/specs/`, with reusable user actions in `e2e/support/`.
- Shared model fixtures live in `testing/fixtures/`; both unit and browser tests use them.
- Desktop IPC specs live in `electron/src/`; `tools/vitest-electron.config.mts` runs them without a native window.
- Web browser configuration is `e2e/playwright.config.ts`; packaged desktop smoke tests use `e2e/playwright.desktop.config.ts`.

Sushi groups component specs in feature-local `testing/` folders. Nori retains its existing adjacent specs; the same behavioural rules apply without moving files merely to change their location.

## Unit tests

- Render a standalone host with realistic bindings. Change host signals and interact through the DOM.
- Assert public values, events, accessible roles, names, states, focus and rendered results. Use `await fixture.whenStable()` for asynchronous rendering.
- Cover applicable disabled, read-only, invalid, empty, keyboard, output, reset and cancellation behaviour.
- Do not call private or protected methods, snapshot complete DOM trees or test framework construction and trivial assignments.
- For Core-backed commands, build real small models and assert the resulting model, rollback and history. Mock persistence failures rather than model semantics.
- Give regressions a precondition and observable outcome. Confirm that the old behaviour fails for the intended reason; cover accepted and rejected inputs.
- Separate preparation, actions and assertions with blank lines. Keep consecutive assertions about one result together; start a new block when another action changes the state.
- Explicitly type callback parameters, including `it.each`, mocks and destructuring; share short fixture types instead of repeating large structural types.
- Use `it.each` for input tables. Keep tests independent and restore globals and browser mocks after each case.
- Prefer type-safe stubs and shared helpers over unchecked casts and repeated fixtures.

Animation mocks check that completed or interrupted motion leaves controls usable. Do not duplicate keyframes, pixel offsets or animation counts in unit expectations. The dialog regression waits for removal and settled browser animations, then checks the closed state again.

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
- Navigate with hash URLs relative to the base path, for example `page.goto('./#/start')`; absolute paths such as `/start` miss the configured web base path.
- Import `test` and `expect` from `../support/console-guard`, never directly from `@playwright/test`, so the console guard runs.

## Playwright scenario catalogue

These are the journeys that must keep working. **P1** scenarios are the release-critical coverage target, **P2** protect frequent editing work and **P3** cover secondary features. Unmarked scenarios are still planned, not enforced release gates. Each line describes one contract; "reload" means the assertion is repeated after `page.reload()`. ✅ marks scenarios already in `e2e/specs/`.

### Projects and files

| Prio | Scenario                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ |
| P1   | ✅ Create an empty project, land in the workspace with the RAMEN level and one project level; reload keeps it in the open list |
| P1   | ✅ Create the correspondence example; Corpus, Letter, Text, Person, Place and Annotation appear in Refinements                 |
| P1   | ✅ Export the model as JSON, import that file from Home and get an equal project (same nodes, properties and annotation rules) |
| P1   | ✅ Import an invalid or foreign file and see the import error without a new project in the list                                |
| P2   | ✅ Search the open list by name, open a match, and see the empty-search hint for a non-match                                   |
| P2   | ✅ Duplicate a project from the open list; editing the copy leaves the original unchanged                                      |
| P2   | ✅ Remove a project after confirmation; cancelling keeps it; reload confirms both outcomes                                     |
| P2   | ✅ Edit project name and description in the project dialog; the title bar and open list show the new name after reload         |
| P3   | ✅ A deep link `/ws/:project/:level/:node` opens that node; an unknown project redirects to Home                               |

### Levels, nodes and the canvas

| Prio | Scenario                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------- |
| P1   | ✅ Rename a node in the node dialog; the new name survives reload and the old one is gone                                 |
| P1   | ✅ Refine a base node from Base nodes; the refinement appears in Refinements and on the canvas                            |
| P1   | ✅ Create a level above the current one, switch to it and refine a node from the level below                              |
| P1   | ✅ Connect two nodes with the connect tool; choose or cancel ambiguous relationship types; reload keeps the chosen edge   |
| P1   | ✅ Remove a node that has relations; the confirmation lists them, cancel keeps everything, confirm removes node and edges |
| P2   | ✅ Erase an edge with the erase tool after confirmation and undo it                                                       |
| P2   | ✅ Duplicate a node; the copy gets a free `…Copy` name and the original's properties                                      |
| P2   | ✅ Remove a level that other levels import; the review lists the affected levels before anything is deleted               |
| P2   | ✅ Rename a node inline in Refinements: Enter saves, Escape restores, a used name is explained without saving             |
| P2   | ✅ Rename on the canvas: the input stays centred, Escape preserves the name and Enter saves it across reload              |
| P2   | ✅ Fit view and reset layout keep every node inside the canvas (layout invariant, not pixel positions)                    |
| P3   | ✅ Export the canvas as SVG and PNG; the downloads are non-empty and named after the level                                |
| P3   | ✅ Change node colours manually and with the generated palette; colours persist after reload                              |

### Properties, data types and rules

| Prio | Scenario                                                                                                                            |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- |
| P1   | ✅ Create a property, undo, check it is gone, redo, and find it again after reload                                                  |
| P1   | ✅ Rename, retype and reorder properties; order and types survive reload                                                            |
| P1   | ✅ An inherited property is read-only and its "Go to source" opens the owning node                                                  |
| P1   | ✅ Create a data type with a text pattern, use it on a property, and see the rule in the property details                           |
| P1   | ✅ Remove a data type in use; the review lists the replacements, cancel keeps it, confirm replaces the types and undo restores them |
| P2   | ✅ Allowed values, minimum and maximum: invalid input shows a field error and keeps the last valid rule                             |
| P2   | ✅ A JSON Schema rule rejects malformed JSON at the field and keeps the last valid schema                                           |
| P2   | ✅ Cardinality presets and custom bounds on a property and on a relationship end                                                    |
| P2   | ✅ Mark a property required and read-only; the list shows its markers and the inherited RAMEN ID blocks a second ID                 |
| P3   | ✅ Property suggestions page with buttons and arrow keys and add a suggestion in one click                                          |

### Annotations

| Prio | Scenario                                                                                                                      |
| ---- | ----------------------------------------------------------------------------------------------------------------------------- |
| P1   | ✅ Edit annotation targets and open a target node through its chip, with Back available                                       |
| P1   | ✅ Add an annotation from the Nori vocabulary; it arrives with its properties and survives reload                             |
| P1   | ✅ Share a property between two shapes; when definitions differ, the confirmation explains it and cancel changes nothing      |
| P2   | ✅ Add, edit and remove an annotation rule; the last target cannot be removed and the reason is shown                         |
| P2   | ✅ Shape properties: create, rename, reorder and duplicate; a name already used is refused at the field                       |
| P3   | ✅ Vocabulary search and category paging work by keyboard                                                                     |
| P2   | ✅ Export selected annotations and import them into another project; replacements & bundled data types are one undo step each |
| P2   | ✅ An invalid or foreign annotation file is rejected inside the drop zone; conflicting data types block the import            |
| P2   | ✅ Remove all local annotations after confirmation; inherited annotations remain and one Undo restores them                   |

### Validation, history and keyboard

| Prio | Scenario                                                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| P1   | ✅ Import a semantically invalid model; the validation button signals errors and the diagnostics show their count and findings           |
| P1   | ✅ Open a finding from model validation at the affected property, data type, relationship or annotation; the selection is kept on return |
| P2   | ✅ A name conflict names the existing node or data type and opens it without changing either                                             |
| P1   | ✅ Undo and redo a cascaded deletion as one step (node with relations and properties)                                                    |
| P2   | ✅ Node-local undo is disabled when the latest command belongs to another node; global undo restores that command                        |
| P2   | ✅ Reassign a panel shortcut; the new key works after reload and the former key no longer toggles that panel                             |
| P2   | ✅ Settings traps focus, closes with Escape and returns focus to its opener                                                              |
| P3   | ✅ Select, rename and undo a node with the keyboard only (Tab reaches the controls, Enter opens, Escape closes)                          |

The suite also checks the ELK worker loading under the configured web base path and a changed layout, plus German and Catppuccin Mocha surviving reload. Additional language combinations remain planned.

### Settings and shell

| Prio | Scenario                                                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- |
| P2   | ✅ German and Catppuccin Mocha remain selected after reload                                                                       |
| P2   | ✅ Light, dark and system themes: the system mode follows `prefers-color-scheme` (emulated) and persists                          |
| P2   | ✅ Turning animations off removes dialog motion even when the OS allows it                                                        |
| P3   | ✅ Help links open external pages in a new context, not inside the editor                                                         |
| P3   | ✅ Packaged desktop smoke test: file build opens, minimise/maximise work, help links reach the OS instead of replacing the editor |

### Shared browser setup

- Reuse `configureApp` for initial preferences and `chooseProjectFile` for choosing an import through Home. Pass `preserveExisting` when a test reloads and expects a changed preference to survive.
- Reuse `addProperty` and `createLevel` from `e2e/support/workspace.ts` for saved properties and new model levels.
- Keep shared model fixtures under `testing/fixtures/`; create valid synthetic models with Core’s public API.
- Use deferred operation promises in component tests to check pending, failure and cancellation states. Do not patch database prototypes or delay writes in Playwright.
- The JSON round-trip disables the native save picker for that test only: Playwright cannot operate operating-system save dialogs. It exercises the real download and import path in all browsers. The native picker remains outside E2E coverage.
- Editor interactions wait for `aria-busy="false"` after saved mutations rather than fixed delays.
- Downloads through `page.waitForEvent('download')`; read the file and assert its content, not only its name.

Annotation-transfer component tests cover selection, filtering, sorting, replacement choices, cancelled saves and sequential pending writes. Browser tests retain the contracts that need a real browser: downloads, file pickers, drag-and-drop, persistence, undo and scroll geometry. Hover colour and contrast belong in visual review; these tests do not compare rendered RGB values.

The P1 scenarios include cross-level refinement, inherited read-only properties with source navigation, persisted property renaming/type/order changes and ambiguous relationship selection. `modelling-perspectives.spec.ts` uses the real editor and file import for these paths. This is coverage of the documented release baseline, not a claim that every possible model combination is tested; the unmarked P2/P3 scenarios remain open.

## Commands

| Command                                                      | Scope                                                 |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| `npm test`                                                   | Tools, desktop IPC and Angular unit tests, single run |
| `npm run test:watch`                                         | Units in watch mode                                   |
| `npx ng test editor --include="**/node-edit.dialog.spec.ts"` | One unit suite                                        |
| `npx playwright install chromium firefox webkit`             | Install the browser binaries                          |
| `npm run test:e2e`                                           | Browser workflows against the production build        |
| `npm run test:e2e:dev`                                       | Same workflows against the development server         |
| `npm run test:e2e -- --project=chromium`                     | One browser                                           |
| `npm run test:e2e:ui`                                        | Interactive browser runner                            |
| `npm run verify`                                             | Lint, formatting, types, units and desktop build      |
| `npm run verify:e2e`                                         | Web handoff gate including browsers                   |

Playwright starts its own server, keeping the regular `4200` development server separate:

- **Web build (`test:e2e`, CI):** `npm run serve:e2e` runs `build:web` and serves `dist/web/browser` on `127.0.0.1:4201` under the same base path as the site (`/nori/` by default). The server models static hosting: no `index.html` fallback, real 404s for everything outside the build. This is the regular target because it checks exactly what we deploy; the deployment job in `ci.yml` runs it once more with the deployed base path, after all other checks have passed, before publishing.
- **Development (`test:e2e:dev`):** the Angular dev server on `127.0.0.1:4202`. Run it before handing over changes to components; Angular's dev-mode diagnostics, such as emits on destroyed outputs, only appear here.

The web target always builds and starts a fresh server; a server still running on port 4201 makes the run fail instead of testing an old build. The development target reuses a running dev server locally. Reports and artifacts are separate for production, development and desktop runs. Local browser failures retain a trace from the first attempt; CI records the first retry. Open a local web report with `npx playwright show-report playwright-report/production` or `playwright-report/development`. The shared Node CI installs all Playwright browsers and runs the configured suite; only the additional deployment check selects Chromium. `tools/static-server.spec.mts` checks malformed paths, base-path redirects and missing files using Node. The browser suite tests the application rather than its test server.

The packaged desktop smoke command is `npm run test:desktop`. It builds and packages for the current host, then runs the app with temporary user storage. `NORI_TEST_EXECUTABLE` may point to an existing package. Only the operating-system link opener is replaced, so the test does not launch a browser outside its control. Run this separately before desktop handoff; web CI and `verify:e2e` intentionally do not package a native application. It does not verify signing or installers. On Windows and Linux the test clicks Nori’s title-bar buttons. On macOS those controls belong to the OS, outside the renderer; the test checks the packaged bridge instead, not native traffic-light clicks.

## Browser console

Every spec imports `test` and `expect` from `e2e/support/console-guard.ts`. The guard fails a test on any `console.error` and on uncaught page errors, and attaches console warnings to the report as `console-warnings.txt` without failing.

There is one exception, and only for the development target: Angular's router logs the AbortError of a view transition that `app.config.ts` skips (motion off or navigation inside the workspace). Production builds do not log it. The guard reads the error's `name` and `message` from the console arguments, because Firefox reports only `JSHandle@object` as text, and allows only the exact skip messages listed in `console-guard.ts`. Do not add broader filters; fix the cause or document a new exception with the same precision.

## Keep or remove a test

A useful test explains which regression it catches, why it needs this level, whether an internal refactor preserves its assertions and what a failure means. Rewrite a test when those answers are unclear; do not remove valuable failure coverage just to reduce file count.

## Shared helpers

Import these from `editor/src/testing/` instead of writing local copies:

| Helper                                   | Use it for                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------ |
| `fixtureHost(fixture)`                   | Narrow Angular’s native element to an HTML host with a runtime check           |
| `deferred<T>()`                          | Hold an external operation until the test completes or rejects it              |
| `createTestWorkspace()`                  | Real Core/store state with stubbed project persistence and routing             |
| `provideEnglishTranslations(overrides?)` | Real English labels in rendered components; add it to `providers`              |
| `requireElement(host, sel, T)`           | Querying the DOM with a type check and a readable failure                      |
| `typeInto(host, sel, value)`             | Changing a text control the way a user would                                   |
| `stubResizeObserver(onCreate?)`          | Components that observe size; pair with `vi.unstubAllGlobals()` in `afterEach` |
| `memoryStorage(initial?)`                | Services that read or write `LocalStorageService`                              |

Add a helper here once a second spec needs the same setup.

## Coverage map

| Area                                         | Covered by                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Model commands, history, data types, sharing | `workspace-actions.service.spec.ts`, `model-history.service.spec.ts`, `workspace.store.spec.ts`, `workspace-validation`, `classifier-names`, `annotation-management`, `annotation-property-sharing`, `annotation-catalogue`, `node-editor-navigation`, `removal-review.service.spec.ts`, `removal-summary.spec.ts`, `data-type-*.spec.ts` |
| Property editing                             | `property-editing.service`, `property-list`, `property-form`, `property-type`, `property-suggestions`                                                                                                                                                                                                                                     |
| Value rules and schemas                      | `value-rules`, `format-rules`, `json-schema-rules`, `cardinality-options`                                                                                                                                                                                                                                                                 |
| Annotation shapes and vocabularies           | `shape-editor.component`, `annotation-transfer.dialog`, `annotation-rule-row`, `shape-relation-form`, `annotation-vocabularies.dialog`, `annotation-vocabulary-categories`, `vocabulary-terms`, `annotation-preset-input`                                                                                                                 |
| Levels and projects                          | `node-edit.dialog` (Unicode name limits), `create-model.dialog`, `project-edit.dialog`, `project-import`, `examples/correspondence`                                                                                                                                                                                                       |
| Graph                                        | `model-graph` (canvas and neighbourhood projection), `graph.connection-gesture` (delayed click, double click and cancellation)                                                                                                                                                                                                            |
| Shell and preferences                        | `application.state`, `shortcut.service`, `dialog.service`, `confirmation.dialog`, `notification.service`, `interaction-state`, `settings-layout`, `tool-bar`, `empty-state`                                                                                                                                                               |
| Translations                                 | `translations.spec.ts` (catalogue parity), `tools/check-translations` (source key references), translated workspace-error tests, `error-message`, lazy `translation-loader`                                                                                                                                                               |

The source-key check runs with `npm run lint:i18n` as part of linting. It checks full literal keys and the namespace of composed keys. Use explicit key maps for finite choices (for example property-count labels); runtime suffixes still need targeted tests. Catalogue parity also checks placeholders in every language.

Known gaps:

1. **Database transactions and migrations** in `ProjectRepositoryService` and `AppDatabase`: browser reloads cover persistence outcomes, not every failure or migration path.
2. **Graph layout and geometry** (`graph.layout.ts`, `graph.geometry.ts`): extend pure-function coverage for unusual layouts.
3. **Large UI coordinators**: the shape editor has rendered selection, search and conflict tests; graph and neighbourhood integration mostly rely on browser workflows. Extend behavioural coverage before further decomposition. Dedicated component specs for shape properties, refinements, model levels, confirmation content and the full settings dialog remain planned; browser journeys cover their principal integrations.
4. **Further browser scenarios**: every catalogue entry is covered; additional languages and complete keyboard journeys through every panel remain open.
5. **Native title-bar controls on Windows and Linux**: their packaged smoke case is not executed on macOS or by web CI. Run `test:desktop` on each supported OS before its desktop release. macOS bridge coverage does not replace that check.
