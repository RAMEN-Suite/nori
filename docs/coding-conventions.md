# Coding conventions

These rules keep the code base predictable: the same problem is solved the same way everywhere. ESLint and Prettier enforce what they can (`npm run lint`, `npm run format`); the rest is listed here.

Write code, comments and technical docs in British English. Keep stored keys, translation keys and external APIs stable unless a migration handles them.

## Shared baseline with RAMEN Core

The shared TypeScript and testing rules below follow RAMEN Core's [contributor conventions](https://github.com/RAMEN-Suite/ramen-core/blob/e2631511e172161d77e8d2cc1ee29832955b61c4/CONTRIBUTING.md#coding-and-testing-conventions), checked against Core commit `e263151`. Keep this baseline in the repository so contributors do not need a neighbouring Core checkout.

- Use strict TypeScript, explicit types, British English, ESLint and Prettier; avoid `any`, non-null assertions and suppression comments.
- Prefer domain names, small methods, early returns and blank lines between semantic blocks.
- Document public behaviour, ownership and failures. Explain decisions rather than restating the code.
- Keep shared constants immutable and detach editable model values from shared reference data.
- Keep model semantics in Core and application integration in Nori; use public package entry points.
- Test public workflows and meaningful failures. Assert diagnostic codes and paths where they are a contract, and cover both accepted and rejected inputs.
- Keep generated output outside version control and use scoped Conventional Commits.

Core's library-specific rules are adapted deliberately: Nori uses Angular's extensionless source imports and kebab-case files, allows framework and persistence adapters in the application, and uses the `editor`, `desktop`, `tools`, `deps` and `release` commit scopes. Callback parameters are explicitly typed in application code and tests, including destructured parameters. The application-specific rules below extend this baseline.

## Files and naming

- File names are kebab-case with a role suffix: `property-list.component.ts`, `data-types.dialog.ts`, `home.screen.ts`, `project.service.ts`, `workspace.store.ts`, `tooltip.directive.ts`.
- Each component, dialog and screen has its own folder with its template, styles and spec. Inline templates are fine up to about 20 lines; longer templates go into a sibling `.html` file.
- Types and classes use PascalCase, members camelCase and constants `UPPER_SNAKE_CASE`. Internal booleans read as predicates: `isSaving`, `canEdit`, `hasChanges`.
- Selectors use the `nori` prefix: `nori-property-list` for components, `noriTooltip` for directives.

## TypeScript

- **Imports** come in three groups: framework/runtime (`@angular/*`, `rxjs`, `electron`, `node:`), external packages, then project files. The local `nori/import-groups` lint rule checks the order. Use public package entry points and `type` for type-only imports.
- **Class members** are ordered fields (function-valued fields last), constructor, methods. `@typescript-eslint/member-ordering` checks fields before methods. Constructor placement is reviewed manually because the lint rule classifies function-valued fields as methods.
- Annotate fields, variables, parameters and return types. Callback parameters and destructuring bindings also require explicit types; use named aliases when a generic type would obscure the operation.
- Treat JSON, storage and IPC input as `unknown` and validate it at the boundary. Avoid `any`, unchecked casts and non-null assertions.
- Prefer guard clauses, short single-purpose functions (lint caps them at 40 lines and complexity 12) and blank lines between declarations, guards, mutations and returns. ESLint checks these structural boundaries; review the domain-specific steps separately.
- Keep regular expressions in named, typed constants near the code that owns them. Test matchers may use short inline patterns. Keep model validation in Core rather than duplicating its constraints.
- Count model identifier lengths in Unicode code points with `nameLength`, not JavaScript UTF-16 `.length`. Let validation show an overlong draft; native `maxlength` must not block valid supplementary letters. Classifier names use Core's NFC normalisation.
- Name magic numbers. Use the shared limits instead of literals, for example `ModelNames.CLASSIFIER_MAX_LENGTH` and `PROPERTY_NAME_MAX_LENGTH`.

## Angular and state

- Standalone OnPush components, `inject()`, `host` metadata and signal APIs (`input`, `output`, `model`, `viewChild`).
- Keep state with its owner and expose it read-only. Use `computed()` for derived values, `linkedSignal()` for writable state that resets with a source, and effects only to synchronise with something outside Angular. Update signal collections immutably.
- Workflows live in services, pure calculations in `utils/`. Components collect input, call a service and render state.
- Resource handles and D3 bookkeeping stay in the layer that creates and destroys them.

## Commands and persistence

- Change models only through `WorkspaceActionsService`. Reuse cached Core facades and keep history and rollback inside the command.
- Serialise conflicting writes. Capture the project and model identity before an `await` and check it before applying the result.
- Handle every promise: `await` it inside `try`/`catch`, or attach `.catch()` that reports through `ProjectService.reportError`. Clean up listeners, observers and timers with their owner.
- On a rejected edit keep the last valid value. Show field errors locally and operation outcomes through shared feedback.

## Reuse before you build

| Need                                   | Use                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Buttons, inputs, selects, lists, cards | Sushi components and directives                                                                   |
| Tooltips                               | `noriTooltip` (text) or `noriIconTooltip` (also sets the accessible name)                         |
| Coloured link to another node          | `button[noriRefinementChip]`                                                                      |
| Inline renaming                        | `nori-inline-name-input` with `InlineRename`                                                      |
| Panels, settings pages, rule editors   | Components in `view/components/shared/`                                                           |
| Unique or copied names, file names     | `availableName`, `copyName`, `exportFileName` in `utils/model-names.ts`                           |
| Name conversion and validation         | Core's `ModelNames`                                                                               |
| Focus rings, list rows, chips          | `styles/_interaction.scss`, `_surface-list.scss`, `_editor-list.scss`, `_relationship-chips.scss` |

When you copy markup or logic a second time, extract it. If the pattern would help other RAMEN tools, propose it for Sushi rather than keeping a Nori-only variant.

## UI and styles

- Neutral soft and text buttons use the shared Sushi hover surface in `styles/customs.css`. Keep secondary text and icons on the surface tokens; do not invert individual card colours on hover. Explicit selection and disabled states remain owned by their components.

- Use Sushi tokens and the type scale in `styles/tailwind.css`. Prefer Tailwind utilities in templates; put repeated or stateful styling in the component stylesheet or a shared partial.
- Use semantic controls with translated labels. Icon-only buttons need an accessible name. Preserve keyboard focus, reduced motion and overflow behaviour. Submit a form through the same guarded action for Enter and the primary button.
- Keep statuses transient, actions visible until resolved and hints contextual.
- Use full translation keys in lookup tables instead of constructing keys from unrestricted strings. `npm run lint:i18n` checks source references and composed namespaces; runtime suffixes still need workflow tests.
- Visible copy goes into all supported catalogues (`en`, `de`, `es`, `fr`, `it`). Titles and short labels have no trailing full stop. Emphasise affected names in confirmations with markup and keep accessible labels plain.

## Comments

Document intent, not mechanics: a one-line JSDoc on exported helpers, services and non-obvious components, and a short comment where a workaround or browser quirk explains the code. Remove comments that restate the code.

Public fields and methods are not automatically considered unused by TypeScript or ESLint: check references in TypeScript, templates, host bindings and framework interfaces before retaining or removing them. Keep helper methods private unless another owner calls them.

See the [architecture guide](architecture.md) for ownership and the [testing guide](testing-conventions.md) for specs.
