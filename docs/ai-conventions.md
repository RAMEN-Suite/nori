# AI conventions

AI may assist development; the contributor remains responsible for every changed line and asset.

## Before editing

Read the owning code, public APIs, tests and relevant conventions. Preserve unrelated changes. Prefer existing components, utilities and dependencies, and keep model semantics in Core. Surface uncertain product choices instead of inventing policy.

## Implementation and tests

- Keep changes within the requested scope and avoid unrelated refactors.
- Validate external input and handle failures through the existing command and feedback paths.
- Test observable contracts. Do not generate trivial tests, weaken assertions or disable typing and accessibility checks to make the gate pass.
- Verify licences and provenance for added dependencies, fonts, icons and datasets.
- Never add credentials, private information, copied proprietary code or unverifiable attribution.
- Keep architectural decisions and test instructions in the repository, not only in chat history.

## Handoff

Review the complete diff, run the relevant gates and state what was actually checked. Distinguish units, browser tests, native desktop checks, packaging and signing. List deleted files and explain why they were unnecessary. Keep local commits, pushes and CI results separate; disclose material AI assistance where it affects review or provenance.
