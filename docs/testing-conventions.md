# Testing

Follow the [coding conventions](coding-conventions.md). Test observable behaviour and meaningful failures. A test count or coverage percentage is not a completion target.

## Choose the test level

| Level             | Use it for                                                                            |
| ----------------- | ------------------------------------------------------------------------------------- |
| Unit              | Model commands, validation, rollback, undo, file transformations and other pure logic |
| Angular component | Rendered errors, bindings, selection, pending state, cancellation and outputs         |
| Playwright        | Journeys across screens, persistence, real focus, downloads, popovers and geometry    |

Keep one owner for each contract. A browser reload complements a mocked save; repeating every file-format assertion in a browser does not.

- Give each test an explicit starting state, action and observable result. A no-op must fail.
- Separate semantic steps with blank lines. Use the same explicit types as application code.
- Interact through public APIs or rendered controls. Prefer roles, labels and accessible names to internal classes.
- Use real small Core models; mock external failures, not model semantics. Never patch IndexedDB or seed application storage to bypass the UI.
- Await Angular rendering with `whenStable()` and use Playwright’s retrying assertions. No fixed sleeps or arbitrary animation-frame waits.
- For motion, check usable controls after completion or cancellation. Ignore infinite decorative animation when waiting for a settled dialog.
- Check the undone state before Redo. Check reload persistence where it is part of the contract.
- Keep contexts independent. Use reduced motion except when motion is the behaviour under test.
- Preserve regression and failure coverage when reducing duplicates. Do not copy keyframes, default colours or framework construction into assertions.

## Locations and helpers

Unit specs live beside their subject. Shared Angular helpers are in `editor/src/testing/`; shared models in `testing/fixtures/`. Browser specs are in `e2e/specs/`, native smoke tests in `e2e/desktop/`.

Use `e2e/support/workspace.ts` for project creation/import, saved properties and levels. Import browser `test` and `expect` from `support/console-guard` so console errors and uncaught exceptions fail the test. Warnings are attached to the report. Only exact, intentional Angular view-transition aborts are allowed in development.

## Run and inspect

| Command                                                    | Scope                                                     |
| ---------------------------------------------------------- | --------------------------------------------------------- |
| `npm test`                                                 | Angular units, Electron IPC and local server contracts    |
| `npm run verify`                                           | Lint, formatting, types, units and build                  |
| `npm run test:e2e:ci`                                      | Full Chromium suite; `@smoke` cases in Firefox and WebKit |
| `npm run test:e2e`                                         | Full production suite in all three browsers               |
| `npm run test:e2e:dev`                                     | Full development suite in all three browsers              |
| `npm run test:desktop`                                     | Build, package and smoke-test the current host OS         |
| `npm run test:e2e -- --project=webkit --grep='test title'` | One browser and matching cases                            |

The production server uses port 4201 and the configured static-hosting base path; it requires a fresh build and returns real 404s. Development uses port 4202. Native save dialogs are outside Playwright: export tests exercise the real download path instead.

Local failures retain traces immediately; CI records the first retry and still rejects flaky tests. Reports are separated under `playwright-report/production` and `playwright-report/development`. Open one with `npx playwright show-report playwright-report/production`.

## CI scope

Chromium checks every modelling journey. `@smoke` marks browser-sensitive contracts repeated in Firefox and WebKit: storage/files, keyboard focus, media preferences, layout and popovers. Keep this selection small; domain-rule permutations belong in units or the main Chromium suite. The full cross-browser commands remain available before release and after changes to shared interactions.

CI uses the official Playwright image with browsers and Linux dependencies already installed. Keep its version in `.github/workflows/ci.yml` aligned with Playwright in `package-lock.json`. The shared RAMEN workflow retains lint, units and package checks. The deployment job rebuilds with the actual base path and runs only the smoke selection against the artifact it publishes.

## Coverage and limits

| Area                                 | Browser suites                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Projects, files and links            | `project-workflows`                                                                               |
| Levels, nodes and canvas             | `base-node-workflows`, `graph-workflows`, `modelling-perspectives`                                |
| Properties and rules                 | `property-draft-workflows`, `property-rule-workflows`, `data-type-workflows`                      |
| Annotations                          | `annotation-rule-workflows`, `annotation-sharing`, `annotation-transfer`, `annotation-validation` |
| Validation and editing history       | `validation-workflows`, `model-workflows`, `node-name-conflicts`, `node-rename-removal`           |
| Preferences, vocabulary and viewport | `settings-workflows`, `annotation-vocabularies`, `viewport-workflows`                             |

Browser coverage does not prove every model combination or accessibility path. Database migrations, unusual graph layouts and larger UI coordinators still need more unit coverage. The level-removal journey covers a middle level; deleting the lowest project level with dependants and per-keystroke Undo in the node dialog are known app issues, not solved by that coverage.

Native smoke tests do not verify signing or installers. macOS checks the packaged bridge; its OS title-bar controls are outside the renderer. Windows/Linux title-bar cases need execution on those systems before desktop release.
