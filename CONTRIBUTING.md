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
6. Run the handoff gate before review:

```sh
npm run verify:e2e
```

## Commands

| Command                                    | Purpose                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------ |
| `npm run start:editor`                     | Browser editor on http://localhost:4200                                  |
| `npm start`                                | Electron against the development server                                  |
| `npm run start:network`                    | Browser access on the same trusted network                               |
| `npm test` / `npm run test:watch`          | Unit tests                                                               |
| `npm run test:e2e` / `npm run test:e2e:ui` | Browser workflows                                                        |
| `npm run lint:fix` / `npm run format:fix`  | Apply supported lint fixes and formatting                                |
| `npm run typecheck`                        | Editor, unit tests, Electron, tools and E2E types                        |
| `npm run verify`                           | Non-browser checks and builds                                            |
| `npm run make:mac` / `npm run make:win`    | Unsigned desktop packages                                                |
| `npm run make:mac:signed`                  | Signed and notarised macOS distribution; requires local signing settings |

## Commits and review

Keep changes focused and use scoped [Conventional Commits](https://www.conventionalcommits.org). The hook checks commit messages.

- Types: `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `revert`, `style`.
- Scopes: `editor`, `desktop`, `tools`, `deps`, `release`; combine scopes for a change spanning layers.
- Explain the problem, resulting behaviour and verification. Include screenshots for visual changes and call out model, persistence, accessibility, dependency and packaging changes.
- Use a pull request for contributed changes. Passing checks do not replace review.
- Do not commit generated output, reports, traces, local configuration or credentials.

Review AI-assisted contributions as described in the [Code of Conduct](CODE_OF_CONDUCT.md). Nori uses the [Apache-2.0 licence](LICENSE); do not copy package-release or branch-protection claims from the library repositories unless they are configured here.
