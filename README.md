# Nori

_A visual editor for research data models._

Nori helps you decide what your project records and how its data fits together. Define the types of objects you work with, the information you want to record about them, and the connections between them. Start with a simple model and refine it to fit your sources and research questions.

<img src="docs/images/nori-abbw-editor.png" width="1440" height="960" alt="Editing a person-name annotation in the Antje Brons correspondence model: connected object types on the left, annotation types in the middle, and properties and reference targets on the right." />

_Editing a person-name annotation in the model for the correspondence of Antje Brons._

With Nori you can:

- **Describe your project:** define types for your source material, collections, people, places and other objects of interest, then choose their properties and relationships.
- **Plan your annotations:** define annotation types, choose what information they contain and what they can refer to, and reuse terms from existing vocabularies such as TEI.
- **Develop and share your model:** make general types more specific, check your model, undo changes, and import or export RAMEN files.

Nori is part of the RAMEN Suite. [RAMEN Schema](https://ramen-schema.org/) explains the modelling concepts. [RAMEN Core](https://github.com/RAMEN-Suite/ramen-core) provides validation and file exchange.

## Quick start

Nori is designed for desktop and laptop screens. It requires a browser window of at least 1280 × 720 pixels.

```sh
nvm use                # Node.js version from .nvmrc
npm ci
npm run start:editor   # browser editor on http://localhost:4200
npm start              # desktop app (Electron) against the dev server
```

Run `npm run verify:e2e` before review. It checks lint, formatting, types, units, both builds and browser model workflows. Install the browsers once with `npx playwright install chromium firefox webkit`.

## Repository layout

| Path                  | Contents                                                                     |
| --------------------- | ---------------------------------------------------------------------------- |
| `editor/src/app/`     | Angular application; see the [architecture guide](docs/architecture.md)      |
| `editor/src/testing/` | Shared test helpers for translations, DOM access and storage                 |
| `editor/src/styles/`  | Global styles, themes and the SCSS partials that components share            |
| `editor/public/`      | Static assets: images, the intro video, font licences and vocabulary notices |
| `electron/`           | Desktop host: window lifecycle and the validated IPC bridge                  |
| `tools/`              | Build and packaging scripts and the local ESLint rule                        |
| `e2e/`                | Playwright model workflows and their browser configuration                   |
| `shared/`             | Type-only contracts used by the editor and desktop host                      |
| `docs/`               | Architecture, coding conventions and testing guide                           |
| `icons/`              | Desktop application icons                                                    |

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
