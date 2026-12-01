# Contributing to Nori

## Set up

Use the Node.js version in [`.nvmrc`](.nvmrc) and the npm range in [`package.json`](package.json). Install from the lockfile; install scripts are disabled in [`.npmrc`](.npmrc), so `npm start` prepares Electron itself.

```sh
npm ci
npm run prepare   # enables the commit-msg hook in .githooks/
```

## Everyday commands

| Command                                                    | Purpose                                                   |
| ---------------------------------------------------------- | --------------------------------------------------------- |
| `npm run start:editor`                                     | Browser editor on http://localhost:4200                   |
| `npm start`                                                | Desktop app against the dev server                        |
| `npm test`                                                 | All editor specs, single run                              |
| `npx ng test editor --include="**/property-list*.spec.ts"` | One spec file, in watch mode                              |
| `npm run lint:fix` / `npm run format:fix`                  | Apply lint fixes and Prettier                             |
| `npm run typecheck`                                        | Type-check the editor, specs, Electron and tools          |
| `npm run verify`                                           | Everything CI runs: lint, format, types, tests and builds |
| `npm run make:mac` / `npm run make:win`                    | Desktop packages                                          |

## Make a change

1. Find the owning layer in the [architecture guide](docs/architecture.md). A model edit belongs in `WorkspaceActionsService`; a form collects input and shows field errors.
2. Reuse what exists before you add something: Sushi components, the shared components in `view/components/shared/`, the helpers in `utils/` and the SCSS partials in `styles/`. If a pattern is generic enough for other RAMEN tools, propose it for Sushi.
3. Follow the [coding conventions](docs/coding-conventions.md). ESLint enforces most of them, including import groups and member order.
4. Add or update a spec when behaviour could regress; see the [testing guide](docs/testing.md).
5. Update all three translation files for visible copy and remove keys you no longer use.
6. Run `npm run verify` and try the changed flow by keyboard, including cancel and reload where persistence is involved.

## Commits and pull requests

Commits follow [Conventional Commits](https://www.conventionalcommits.org/); the commit-msg hook runs commitlint.

- Types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `revert`, `style`
- Scopes (required): `editor`, `desktop`, `tools`, `deps`, `release`; combine with a comma when a change spans both apps, for example `refactor(editor,desktop): …`
- Keep the subject short and imperative, and keep each commit focused on one change

In a pull request, describe the user-visible change, how to reproduce it and what you verified.
