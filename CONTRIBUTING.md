# Contributing to Nori

## Setup

```sh
nvm use
npm ci
npm run prepare
npx playwright install chromium firefox webkit
```

Use the Node.js version in `.nvmrc` and the npm range in `package.json`. Installation scripts are disabled in `.npmrc`; `npm start` explicitly prepares Electron. Dependencies have a three-day release cooldown. Keep the lockfile and do not bypass the cooldown for routine updates.

Nori is an application: `editor/` owns the Angular UI and local projects, `electron/` owns native integration and `shared/` holds type-only bridge contracts. Model semantics belong in RAMEN Core; reusable UI belongs in Sushi.

## Choose the relevant guide

| Task                                | Guide                                              |
| ----------------------------------- | -------------------------------------------------- |
| Find the owner of a behaviour       | [Architecture](docs/architecture.md)               |
| Write TypeScript, Angular or styles | [Coding conventions](docs/coding-conventions.md)   |
| Choose and write tests              | [Testing conventions](docs/testing-conventions.md) |
| Use AI assistance                   | [AI conventions](docs/ai-conventions.md)           |
| Report sensitive problems           | [Security policy](SECURITY.md)                     |

## Make a change

1. Define the user-visible behaviour and its owning layer.
2. Reuse existing Sushi controls, Nori helpers and shared styles before adding an abstraction.
3. Change implementation, documentation, translations and meaningful tests together. Preserve unrelated work and stored data formats.
4. Run the narrowest relevant check while editing. For bugs, establish a regression that fails with the old behaviour.
5. Exercise the changed flow with keyboard input, cancellation and reload where persistence matters. Native IPC and signing need separate desktop checks; a browser test cannot prove them.
6. Run the normal checks before review; use `verify:e2e` for the full three-browser suite before release or after shared interaction changes:

```sh
npm run verify
npm run test:e2e:ci
```

## Commands

| Command                                    | Purpose                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| `npm run start:editor`                     | Browser editor on http://localhost:4200                                  |
| `npm start`                                | Electron against the development server                                  |
| `npm run start:network`                    | Browser access on the same trusted network                               |
| `npm test` / `npm run test:watch`          | Unit tests                                                               |
| `npm run build:web`                        | GitHub Pages build in `dist/web/` (base path from `NORI_BASE_HREF`)      |
| `npm run test:e2e:ci`                      | Full Chromium suite plus Firefox/WebKit smoke checks                     |
| `npm run test:e2e` / `npm run test:e2e:ui` | Browser workflows against the Pages build                                |
| `npm run test:e2e:dev`                     | Browser workflows against the development server                         |
| `npm run lint:fix` / `npm run format:fix`  | Apply supported lint fixes and formatting                                |
| `npm run typecheck`                        | Editor, unit tests, Electron, tools and E2E types                        |
| `npm run verify`                           | Non-browser checks and builds                                            |
| `npm run make:mac` / `npm run make:win`    | Unsigned desktop packages                                                |
| `npm run make:mac:signed`                  | Signed and notarised macOS distribution; requires local signing settings |

## Builds and deployment

Nori ships two builds of the same editor:

- **Desktop:** `npm run build` writes `dist/editor/` with base path `./`, because Electron loads `file://` URLs.
- **Web:** `npm run build:web` writes `dist/web/` for GitHub Pages. The base path defaults to `/nori/` (project page `ramen-suite.github.io/nori/`); set `NORI_BASE_HREF=/` for a custom domain.

Both builds use hash URLs such as `/nori/#/ws/…`, so deep links and reloads work without server rewrites, which Pages does not offer. On every push to `main`, the `CI` workflow (`.github/workflows/ci.yml`) uses the shared RAMEN Suite Node, supply-chain and security workflows at version 0.2.11. Only when these pass does it take the base path from `actions/configure-pages`, build the site, run the browser suite in Chromium against that exact build and deploy it. Enable Pages with "GitHub Actions" as the source in the repository settings once.

## Branches and commits

Branch from the latest `main` and write scoped [Conventional Commits](https://www.conventionalcommits.org):

```text
fix(editor): preserve annotation fields when cancelling a review
```

- Types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `revert`, `style`.
- Scopes: `editor`, `desktop`, `tools`, `deps`, `release`; combine scopes for a change spanning layers.
- Keep commits focused and use the same convention for pull request titles.

The local commit hook checks commit messages after `npm run prepare`. CI checks commit messages, pull request titles, application code, configuration and browser workflows. Nori does not currently generate a changelog from commit types.

## Review checklist

- Explain the user problem, resulting behaviour and verification.
- Call out model, persistence, accessibility, theming, dependency and packaging changes.
- Include screenshots when visual behaviour changes.
- Keep unrelated refactors out of the change.
- Do not commit generated output, reports, traces, local configuration or credentials.

Use a pull request for contributed changes. Passing checks do not replace review. Review AI-assisted contributions as described in the [Code of Conduct](CODE_OF_CONDUCT.md).

Contributions are licensed under the repository's [Apache-2.0 licence](LICENSE).
