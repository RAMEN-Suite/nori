# Nori

Nori is a browser and desktop editor for multi-level modelling across heterogeneous domains, with a focus on the Digital Humanities. It is part of the RAMEN suite: [RAMEN Core](https://www.npmjs.com/package/@ramen-suite/core) defines the model semantics and [Sushi](https://ramen-suite.github.io/sushi-angular/) supplies the UI components.

With Nori you can:

- create projects with model levels that refine the RAMEN base level
- model nodes, properties, relations and shared data types with value rules or JSON Schema
- define annotation shapes, reuse curated vocabularies (TEI, ATAG, CIDOC CRM) and share annotation properties
- work on a graph canvas, inspect a node's neighbourhood and export either view as SVG or PNG
- validate models, undo and redo every command, and import or export RAMEN files
- switch between English, German, French, Spanish and Italian, and between light, dark and custom themes

## Quick start

```sh
nvm use                # Node.js version from .nvmrc
npm ci
npm run start:editor   # browser editor on http://localhost:4200
npm start              # desktop app (Electron) against the dev server
```

Run `npm run verify:e2e` before review. It checks lint, formatting, types, units, both builds and browser model workflows. Install the browsers once with `npx playwright install chromium firefox webkit`.

## Repository layout

| Path                  | Contents                                                                |
| --------------------- | ----------------------------------------------------------------------- |
| `editor/src/app/`     | Angular application; see the [architecture guide](docs/architecture.md) |
| `editor/src/testing/` | Shared test helpers for translations, DOM access and storage            |
| `editor/src/styles/`  | Global styles, themes and the SCSS partials that components share       |
| `editor/public/`      | Static assets: fonts, images, the intro video and vocabulary notices    |
| `electron/`           | Desktop host: window lifecycle and the validated IPC bridge             |
| `tools/`              | Build and packaging scripts and the local ESLint rule                   |
| `e2e/`                | Playwright model workflows and their browser configuration              |
| `shared/`             | Type-only contracts used by the editor and desktop host                 |
| `docs/`               | Architecture, coding conventions and testing guide                      |
| `icons/`              | Desktop application icons                                               |

## Documentation

- [Contributing](CONTRIBUTING.md): setup, everyday commands, verification and commits
- [Architecture](docs/architecture.md): where code lives and which layer owns a change
- [Coding conventions](docs/coding-conventions.md): TypeScript, Angular, UI and styling rules
- [Testing conventions](docs/testing-conventions.md): unit and browser contracts, locations and commands
- [AI conventions](docs/ai-conventions.md), [Code of Conduct](CODE_OF_CONDUCT.md) and [Security policy](SECURITY.md)

## License

Copyright 2026 Sebastian Enns

Licensed under the **Apache License, Version 2.0** (the "License");  
you may not use this file except in compliance with the License.

You may obtain a copy of the License at:

http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an **"AS IS" BASIS**, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.

Roboto Flex is licensed under the [SIL Open Font License 1.1](editor/public/licences/RobotoFlex-OFL.txt). Its copyright notice and full licence ship with both builds under `licences/RobotoFlex-OFL.txt`.
