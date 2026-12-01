# Security policy

## Reporting a vulnerability

Use GitHub's private vulnerability reporting when available. Otherwise contact the maintainer privately through the [profile contact options](https://github.com/sebenns). Do not post undisclosed vulnerabilities or personal project data in a public issue.

Include the affected version, platform, minimal reproduction, impact and any known mitigation. Agree disclosure details privately before publication.

## Review boundaries

Nori imports model files, stores projects locally and exposes a narrow Electron bridge. Treat imported JSON, external URLs and IPC input as untrusted. Keep schema checks, ownership validation and rollback at their existing boundaries. Never include credentials in a report or fixture.

Installation scripts are disabled and dependency updates observe the configured release cooldown. Signing and notarisation are part of the macOS distribution command; a successful browser build alone does not establish a signed release.
