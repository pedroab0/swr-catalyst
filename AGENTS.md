# swr-catalyst Agent Guide

TypeScript React/SWR library to refresh, update and read SWR data from anywhere in an app (`src/`), a zero-dependency CLI that copies the source into projects (`bin/`), and a demo app (`examples/demo/`). Node `>=22`; `react` and `swr` are consumer peer dependencies.

## Layout & Local Files

- `src/`: one folder per function (`utils/<name>/index.ts`, `hooks/useCache/`, `types/`), entrypoint `src/index.ts`, tests next to each file (`index.test.ts(x)`), shared test helpers in `src/testUtils/`.
- `bin/`: the `npx swr-catalyst` CLI in plain ESM JavaScript (`cli.js`, `run.js`, `files.js`, `ui.js`), tested by `run.test.js`. It copies `src/` as published, following relative imports.
- `examples/demo/`: Vite + React demo with Vitest tests (`src/App.test.tsx`) and Playwright E2E/a11y/visual tests (`e2e/`).
- `docs/`: user docs (`recipes.md`, `copied-code.md`, `migration-1.0.md`) and maintainer docs (`ci-cd.md`, `testing-and-coverage.md`). Not published to npm, so the README links to them with absolute GitHub URLs.
- `.docs/` & `.specs/`: gitignored local notes and feature plans. Place any new non-public notes or plans here rather than in the repo root.

## Conventions & Gotchas

- **Lint & format**: native Biome (`biome.json`) is the single source of truth. Use `type` aliases over `interface` and `camelCase`/`PascalCase` filenames.
- **TypeScript 7 + `vite-plugin-dts`**: keep `@typescript/typescript6` in `devDependencies` until `vite-plugin-dts` natively supports TS 7+.
- **Tests**: use real SWR, never a mock: a mocked SWR hid the 0.4.0 clearing bug. Use `renderHookWithSWR` / `createSWRWrapper` from `src/testUtils/` for an isolated cache, and plain promises instead of HTTP mocks.
- **Relative imports in `src/`**: no path aliases, so the CLI can copy the tree unchanged. A new internal file is picked up from its `from "./x"` imports.
- **CLI**: no dependencies, Node built-ins only; user-facing text in English.
- **Visual snapshots**: Playwright maintains separate `*-darwin.png` (local macOS) and `*-linux.png` (CI Ubuntu) baselines; UI changes require updating both.
- **Docs**: README, JSDoc and `docs/` repeat the same examples. Change them together, and type-check every example you touch.
- **Commits**: Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).

## Preflight

Inspect `package.json` for all scripts (`test`, `test:coverage`, `demo:*`, `lint:fix`).

- **Quick check**: `npm run lint && npm run typecheck && npm test -- --run`
- **Full CI parity** (before PR): `npm run lint && npm run typecheck && npm run build && npm run demo:build && npm run size && npm run test:coverage`
- Coverage thresholds (80% lines/functions/branches/statements) are enforced in `vite.config.ts` and `codecov.yml`; bundle budgets are enforced in `.size-limit.json` (requires `npm run build` first).

## References (Read When Relevant)

- **CI/CD pipelines, secrets, or release flow**: read `docs/ci-cd.md` and `.github/workflows/`.
- **Local preflight, test suites, or coverage/Codecov policy**: read `docs/testing-and-coverage.md` and `codecov.yml`.
- **Demo architecture or Playwright snapshot workflow**: read `examples/demo/README.md`.
- **Contributor workflow & guidelines**: read `CONTRIBUTING.md`.
- **Local roadmap or active specs (if present)**: check `TODO.md` and `.specs/`.
