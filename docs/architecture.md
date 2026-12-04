# Architecture

Nori has two applications in one repository:

- **`editor/`** – the Angular editor. It owns modelling, local project storage (IndexedDB via Dexie) and translations.
- **`electron/`** – the desktop host. It owns the native window and a small IPC bridge; the editor runs unchanged inside it.

Two packages do the heavy lifting: **RAMEN Core** (`@ramen-suite/core`) owns schema, model semantics, validation, names and the file format; **Sushi** (`@sushi-kit/angular`) supplies the UI components and design tokens. Nori composes both and should not re-implement either.

## Overview

<img src="images/architecture-overview.svg" width="960" height="600" alt="Nori architecture: the editor has three layers – view, workspace services and projects – and stores projects in the browser. Sushi supplies the UI, RAMEN Core the model rules. The desktop app optionally wraps the same editor." />

- **View** shows the model and collects input. It changes the model only by calling workspace services.
- **Workspace services** run every change: they check it with RAMEN Core, save it and record an undo step.
- **Projects** load and save projects in the browser's IndexedDB.
- The **desktop app** only adds a native window and safe external links; it has no access to project data.

## How a change is saved

<img src="images/command-flow.svg" width="960" height="330" alt="The five steps of a change: edit, check that nothing else is running, validate with RAMEN Core, save to the browser database, then record one undo step. If validation or saving fails, the model is restored and the error appears at the field." />

Every change follows these steps in `WorkspaceActionsService`. Undo and redo use the same path, so a failed undo is rolled back too.

## Editor source map

Paths start at `editor/src/app/`.

| Location                 | Responsibility                                                                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app.*`, `app.routes.ts` | Bootstrap, providers and hash routes (`#/`, `#/start`, `#/open`, `#/ws/:project/:level[/:node \| /relation/:id]`)                                                 |
| `app.database.ts`        | Dexie schema and migrations                                                                                                                                       |
| `models/`                | Plain interfaces and error types shared across layers                                                                                                             |
| `states/`                | Root signal stores: application preferences, window title and the loaded workspace                                                                                |
| `services/projects/`     | Project selection, persistence and repository access                                                                                                              |
| `services/workspace/`    | `model/` commands and history; `queries/` derived workspace information; `editing/` node, property, relation and graph workflows; `workflows/` multi-step reviews |
| `services/interaction/`  | Dialogs, notifications, action feedback, shortcuts, navigation and the mutation guard                                                                             |
| `services/persistence/`  | File export and local storage                                                                                                                                     |
| `utils/`                 | Pure helpers without Angular dependencies; most have a spec beside them                                                                                           |
| `directives/`            | Small reusable behaviours: tooltips, autoselect, external links, scroll hints, refinement chips                                                                   |
| `i18n/`                  | `en`, `de`, `es`, `fr` and `it` catalogues and the loader                                                                                                         |
| `examples/`              | The correspondence example model offered when a project is created                                                                                                |
| `view/screens/`          | Routed pages: home, project entry and the workspace                                                                                                               |
| `view/components/`       | Everything else, grouped by area (table below)                                                                                                                    |

### View components

Paths start at `editor/src/app/view/components/`.

| Location                                | Responsibility                                                                                                                                  |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `projects/`                             | Create and open workflows, project forms and entry artwork                                                                                      |
| `shell/`                                | Title bar, settings entry, dialog host and feedback outlets                                                                                     |
| `dialogs/`                              | Settings, project/model/node edits, property details, data types, colours, diagnostics, confirmations                                           |
| `shared/`                               | Building blocks used in several places: editor panel, rule editors, cardinality options, inline rename, settings layout, feedback, scroll hints |
| `workspace/tool-bar/`                   | Graph tools, panel toggles, shortcuts and export                                                                                                |
| `workspace/catalogue/`, `model-levels/` | Base nodes, refinements and model levels                                                                                                        |
| `workspace/graph-view/`                 | Main canvas; `graph/` owns rendering, geometry, layout, viewport and image export                                                               |
| `workspace/inspector/`                  | Read-only summary of the selected node or relation                                                                                              |
| `workspace/property-editor/`            | Node editing: context, neighbourhood graph, properties, relationships and annotation shapes                                                     |
| `workspace/model-validation/`           | Entry point for model findings                                                                                                                  |

Keep a component's template, styles and spec beside it in its own folder.

## State and service boundaries

- **Projects.** `ProjectService` coordinates selection and persistence. `ProjectRepositoryService` and `AppDatabase` own IndexedDB transactions and migrations. Project metadata (`Manifest`) is stored separately from model levels (`ModelRecord`).
- **Preferences.** Appearance and language use `nori.application`; keyboard bindings use `nori.shortcuts`. When the namespaced key is absent, `LocalStorageService` copies the legacy value once. Existing namespaced settings win, and legacy keys are retained for other applications sharing the origin. Projects remain in the `nori` IndexedDB database.
- **Workspace.** `WorkspaceService` is the façade components inject. It exposes `store` (`WorkspaceStore`: loaded Core facades and selection), `queries` (`WorkspaceQueriesService`: derived information) and `actions` (`WorkspaceActionsService`: edits and persistence).
- **Editing sessions.** `PropertyEditingService` owns the open node editor. Node, relation and graph tool services add choosers, confirmations and navigation around actions. The neighbourhood view and the main graph share rendering primitives but keep their own viewport.
- **History.** `ModelHistoryService` records successful commands, keeps the last 50 steps per session and restores snapshots. Keep validation, rollback and history inside the shared command path.
- **Feedback.** `NotificationService` shows transient statuses, `ActionFeedbackService` keeps actions until they are resolved, and `DialogService` with `DialogHostComponent` renders dialogs.
- **Import.** `utils/project-import.ts` validates the file structure and declaration ownership before a project is saved. Semantic findings stay visible in the editor so users can repair them.
- **Validation browser.** `utils/validation-findings.ts` turns Core diagnostics into findings with resolved targets, and `utils/validation-guidance.ts` maps each Core code to translated guidance. `ValidationBrowserService` keeps the selected finding and list position while users leave the `model-diagnostics` dialog to fix it.
- **Name conflicts.** A rejected name raises `NameConflictError` with the existing declaration. `NameConflictFeedbackService` shows it as a notification that opens the conflicting node or data type.
- **Annotation transfer.** The `annotation-transfer` dialog imports & exports annotation types as RAMEN files. `utils/annotations/` holds the pure parts: file format, bundled data types, conflict checks and one validated undo step per imported annotation.
- **Desktop.** IPC stays behind `electron/src/preload.ts` and the sender-checked handlers in `electron/src/core/listener/`. The editor sees only the typed `window.electron` bridge.

## Domain rules Nori relies on

- Node and data type names follow Core's NFC-normalised Unicode identifier rules (1–40 code points); use `ModelNames` from Core. Property names are limited to `PROPERTY_NAME_MAX_LENGTH`. `utils/model-names.ts` adds suffixing, copy names and export file names on top.
- Built-in data type names are reserved. Distinct classifiers cannot share a canonical name within one scope; case and compatibility clashes remain Core warnings and are shown at the edited field.
- Data types are declared on a model level and shared through imports. The data type dialog edits local declarations and shows imported ones read-only.
- Property and data type value rules share one form. The constraint language decides where a rule is edited: limits and a property's allowed values are keywords of the first `json-schema` rule; the text pattern is the first `regex` rule; `format` rules have their own section. NORI writes nothing to `ext`.
- A data type's allowed values are literals with a name and a stored value, which follows the name (spaces become underscores) until it is overwritten. On import, `utils/rule-import.ts` turns `enum` and `const` of a data type into literals, moves `pattern` to a `regex` rule and drops the keywords NORI cannot edit; the home screen lists what was dropped.

## Put a change in the right layer

- **New command:** add the mutation to `WorkspaceActionsService`, reusing its interaction guard and history. Connect the UI through an editing service when the command needs a chooser, confirmation or navigation.
- **New view:** compose Sushi and `shared/` components in the owning feature folder and read derived data from `workspace.queries`.
- **New shortcut:** add it to `utils/shortcuts/definitions.ts`, route it to the existing command and translate its label in all catalogues.
- **New pure logic:** put it in `utils/` with a spec, not in a component.

See also the [coding conventions](coding-conventions.md) and the [testing guide](testing-conventions.md).

## Builds and routing

The editor is built twice from one configuration set in `angular.json`: `production` for the desktop app (base path `./`, output `dist/editor/`) and `production,web` for GitHub Pages (base path from `tools/web-base.mts`, output `dist/web/`). The router always uses hash URLs (`withHashLocation()` in `app.config.ts`): static hosting and `file://` both serve only `index.html`, so the route lives after the `#`. Packaged desktop builds additionally keep `index.html` in their URLs through `DesktopLocationStrategy`.

## Desktop bridge contract

`shared/electron-bridge.d.ts` defines the preload actions once. The Electron preload implements that contract and the editor's `Window.electron` declaration imports it. It is type-only: the sandboxed preload does not load application modules at runtime.

## Test boundaries

Angular unit contracts are in adjacent `editor/src/app/**/*.spec.ts` files, with shared setup in `editor/src/testing/`. Shared models live in `testing/fixtures/`; desktop IPC specs live beside their handlers. Browser modelling journeys are in `e2e/specs/` and run against the full application with fresh browser storage. The browser suite verifies user actions and reload persistence; it does not use Angular debug APIs or replace the separate Electron IPC boundary.

## Editing responsibilities

The editor components retain their view state and template bindings. Smaller owners handle the independent workflows:

- `ClassifierNamesService` checks classifier-name conflicts; `WorkspaceValidationService` formats Core diagnostics; `WorkspaceActionsService` retains mutation, persistence and history.
- `AnnotationCatalogueService` in `queries/` resolves inherited and invalid annotation definitions; `AnnotationManagementService` handles exchange, duplication and confirmed removals.
- `NodeEditorNavigation` owns source bookmarks for one property-editor lifetime. Its host adapter requests view focus; it is not a root service. `PropertyEditingService.focusRequest` holds the single pending focus target.
- `GraphConnectionGesture` owns connection gestures and pending click timers; the graph component retains DOM geometry and rendering.
- `property-issues` groups diagnostic paths by property without depending on Angular.

Application-owned failures use `OperationError` with a translation key. Feedback boundaries resolve it through `errorMessage` in the active language, without parsing English error text. Unexpected error details are retained. Language catalogues load on demand and remain separate build chunks.

## Dialog integration

`DialogService.confirm()` applies the shared confirmation defaults; `confirmAndWait()` also waits for the native close event and returns whether an action completed. The application must register the concretely typed `CONFIRMATION_DIALOG`; a missing provider fails when dialog state is created. The component is imported only as a type by the service, avoiding a runtime import cycle. Use the named size presets for edit, compact and settings windows.

Validation navigation and feedback live in `services/workspace/workflows/`; model commands and diagnostic presentation remain in `model/`.

Sushi tabs currently accept text labels, without a header-icon input. Settings uses a small render-effect adapter for icon masks. Remove that adapter when Sushi offers an icon or header-template API.
