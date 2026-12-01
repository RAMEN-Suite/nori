# Testing

Nori's specs protect behaviour that users rely on and that is easy to break: model commands, history, validation, import and the editing forms. They do not try to cover every branch. A small suite that fails for a real reason is worth more than a large one that has to be updated after every refactor.

Run the suite with `npm test` (single run) or one file with `npx ng test editor --include="**/<name>.spec.ts"` (watch mode). Specs run in Vitest with jsdom through Angular's unit-test builder.

## What to test

Write a spec when a change touches one of these:

1. **Commands and history** – a model edit, its rollback after a failed save and how it appears in undo/redo (`workspace-actions.service.spec.ts`).
2. **Rules with edge cases** – names, value rules, data type removal, import validation and graph projection. Test the pure helper in `utils/` rather than the component that uses it.
3. **Form contracts** – what a form emits on Enter, blur and cancel, which field shows the error and that the last valid value survives a rejected edit.
4. **Bugs** – reproduce the bug in a spec before you fix it.

Skip specs for static markup, styling, simple getters and Angular or Sushi behaviour. Test through the public surface (inputs, outputs, rendered text, service methods), not private methods.

## Keep specs compact

- One `it` per behaviour; name it as a sentence about the outcome (`'keeps a failed undo retryable …'`).
- Use `it.each` for input tables instead of copying a test.
- Build models with Core (`RamenModel.create(...)`) instead of hand-written JSON, so fixtures follow format changes.
- Mock only what the subject injects and only the members it uses.
- Use top-level `it` blocks; add `describe` only to group several cases that share setup.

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
