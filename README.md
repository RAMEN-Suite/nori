# Nori

_A visual editor for research data models._

Nori helps you decide what your project records and how its data fits together. Define the types of objects you work with, the information you record about them and the connections between them. Start with a simple model and refine it to fit your sources and research questions.

<img src="docs/images/nori-abbw-editor.png" alt="The Antje Brons correspondence model in Nori: letters, witnesses, texts and entities connected through annotations, with details of the selected type on the right." />

_The model for the correspondence of Antje Brons._

With Nori you can:

- **Describe your project:** define types for your sources, collections, people, places and other objects of interest, with their properties and relationships.
- **Plan your annotations:** define annotation types, the information they hold and what they can refer to. Start from Nori’s annotation vocabulary and adapt it to your project.
- **Refine and share your model:** build on RAMEN in model levels, make general types more specific, check the model as you go and exchange it as a RAMEN file.

The interface is available in English, German, French, Italian and Spanish.

Nori is part of the RAMEN Suite. [RAMEN Schema](https://ramen-schema.org/) explains the modelling concepts. [RAMEN Core](https://github.com/RAMEN-Suite/ramen-core) provides validation and file exchange.

## Quick start

Nori is designed for desktop and laptop screens with a mouse or trackpad; touch-only devices see a notice instead. The desktop app opens at 1280 × 720 pixels or more.

```sh
nvm use                # Node.js version from .nvmrc
npm ci
npm run start:editor   # browser editor on http://localhost:4200
npm start              # desktop app (Electron) against the dev server
```

Run `npm run verify:e2e` before review. It runs lint, formatting, type checks, unit tests, both builds and the browser workflows. Install the browsers once with `npx playwright install chromium firefox webkit`.

## Repository layout

| Path                  | Contents                                                                |
| --------------------- | ----------------------------------------------------------------------- |
| `editor/src/app/`     | Angular application; see the [architecture guide](docs/architecture.md) |
| `editor/src/testing/` | Shared test helpers for translations, DOM access and storage            |
| `editor/src/styles/`  | Global styles, themes and the SCSS partials that components share       |
| `editor/public/`      | Static assets: images, the intro video and font licences                |
| `electron/`           | Desktop host: window lifecycle and the validated IPC bridge             |
| `tools/`              | Build and packaging scripts and the local ESLint rule                   |
| `testing/fixtures/`   | Model fixtures shared by unit and browser tests                         |
| `e2e/`                | Playwright model workflows and their browser configuration              |
| `shared/`             | Type-only contracts used by the editor and desktop host                 |
| `docs/`               | Architecture, coding conventions and testing guide                      |
| `icons/`              | Desktop application icons                                               |

## Documentation

- [Contributing](CONTRIBUTING.md): setup, everyday commands, verification and commits
- [Architecture](docs/architecture.md): where code lives and which layer owns a change
- [Coding conventions](docs/coding-conventions.md): TypeScript, Angular, UI and styling rules
- [Testing conventions](docs/testing-conventions.md): unit and browser contracts, locations and commands
- [Annotation vocabulary](docs/annotation-vocabulary.md): annotation types, short descriptions and properties
- [AI conventions](docs/ai-conventions.md), [Code of Conduct](CODE_OF_CONDUCT.md) and [Security policy](SECURITY.md)

## License

Copyright 2026 Sebastian Enns

Licensed under the **Apache License, Version 2.0** (the "License");  
you may not use this file except in compliance with the License.

You may obtain a copy of the License at:

http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an **"AS IS" BASIS**, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.

Roboto Flex is licensed under the [SIL Open Font License 1.1](editor/public/licences/RobotoFlex-OFL.txt). Its copyright notice and full licence ship with both builds under `licences/RobotoFlex-OFL.txt`.
