# Coding conventions

These rules keep the code base predictable: the same problem is solved the same way everywhere. ESLint and Prettier enforce what they can (`npm run lint`, `npm run format`); the rest is listed here.

Write code, comments and technical docs in British English. Keep stored keys, translation keys and external APIs stable unless a migration handles them.

## Files and naming

- File names are kebab-case with a role suffix: `property-list.component.ts`, `data-types.dialog.ts`, `home.screen.ts`, `project.service.ts`, `workspace.store.ts`, `tooltip.directive.ts`.
- Each component, dialog and screen has its own folder with its template, styles and spec. Inline templates are fine up to about 20 lines; longer templates go into a sibling `.html` file.
- Types and classes use PascalCase, members camelCase and constants `UPPER_SNAKE_CASE`. Internal booleans read as predicates: `isSaving`, `canEdit`, `hasChanges`.
- Selectors use the `nori` prefix: `nori-property-list` for components, `noriTooltip` for directives.

## TypeScript

- **Imports** come in three groups: framework/runtime (`@angular/*`, `rxjs`, `electron`, `node:`), external packages, then project files. The local `nori/import-groups` lint rule checks the order. Use public package entry points and `type` for type-only imports.
- **Class members** are ordered fields (function-valued fields last), constructor, methods. `@typescript-eslint/member-ordering` checks this.
- Annotate fields, variables, parameters and return types. Contextually typed callbacks may rely on inference.
- Treat JSON, storage and IPC input as `unknown` and validate it at the boundary. Avoid `any`, unchecked casts and non-null assertions.
- Prefer guard clauses, short single-purpose functions (lint caps them at 40 lines and complexity 12) and a blank line between steps.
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

- Use Sushi tokens and the type scale in `styles/tailwind.css`. Prefer Tailwind utilities in templates; put repeated or stateful styling in the component stylesheet or a shared partial.
- Use semantic controls with translated labels. Icon-only buttons need an accessible name. Preserve keyboard focus, reduced motion and overflow behaviour. Submit a form through the same guarded action for Enter and the primary button.
- Keep statuses transient, actions visible until resolved and hints contextual.
- Visible copy goes into all three catalogues (`en`, `de`, `it`). Titles and short labels have no trailing full stop. Emphasise affected names in confirmations with markup and keep accessible labels plain.

## Comments

Document intent, not mechanics: a one-line JSDoc on exported helpers, services and non-obvious components, and a short comment where a workaround or browser quirk explains the code. Remove comments that restate the code.

See the [architecture guide](architecture.md) for ownership and the [testing guide](testing.md) for specs.
