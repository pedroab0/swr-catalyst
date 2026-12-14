# swr-catalyst Agent Guide

TypeScript ESM React/SWR mutation library (`src/`) with a feature-based playground app (`examples/demo/`). Node `>=22`; `react` and `swr` are consumer peer dependencies.

## Layout & Local Files

- `src/`: library source (`hooks/`, `utils/`, `errors/`, `types/`, entrypoint `src/index.ts`) and collocated unit tests (`*.test.ts`/`*.test.tsx`).
- `src/__tests__/integration/`: real-SWR integration tests with MSW (`setup/`, `helpers/`, `hooks/`, `utilities/`, `scenarios/`, `errors/`, `types/`).
- `examples/demo/`: Vite + React playground with Vitest integration tests (`src/features/**/__tests__/`) and Playwright E2E/a11y/visual tests (`e2e/`).
- `docs/`: versioned maintainer and testing docs (`ci-cd.md`, `testing-and-coverage.md`).
- `.docs/` & `.specs/`: gitignored local notes and feature plans. Place any new non-public notes or plans here rather than in the repo root.

## Conventions & Gotchas

- **Lint & format**: native Biome (`biome.json`) is the single source of truth. Use `type` aliases over `interface` and `camelCase`/`PascalCase` filenames.
- **TypeScript 7 + `vite-plugin-dts`**: keep `@typescript/typescript6` in `devDependencies` until `vite-plugin-dts` natively supports TS 7+.
- **Integration tests**: exercise real SWR cache behavior (use MSW for HTTP; keep SWR unmocked) and reuse `renderHookWithSWR` / `renderHookWithGlobalCache` from `src/__tests__/integration/helpers/`.
- **Visual snapshots**: Playwright maintains separate `*-darwin.png` (local macOS) and `*-linux.png` (CI Ubuntu) baselines; UI changes require updating both.
- **Commits**: Conventional Commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`).

## Preflight

Inspect `package.json` for all scripts (`test:unit`, `test:integration`, `demo:*`, `lint:fix`).

- **Quick check**: `npm run lint && npm run typecheck && npm test -- --run`
- **Full CI parity** (before PR): `npm run lint && npm run typecheck && npm run build && npm run demo:build && npm run size && npm run test:coverage`
- Coverage thresholds (80% lines/functions/branches/statements) are enforced in `vite.config.ts` and `codecov.yml`; bundle budgets are enforced in `.size-limit.json` (requires `npm run build` first).

## References (Read When Relevant)

- **CI/CD pipelines, secrets, or release flow**: read `docs/ci-cd.md` and `.github/workflows/`.
- **Local preflight, test suites, or coverage/Codecov policy**: read `docs/testing-and-coverage.md` and `codecov.yml`.
- **Demo architecture or Playwright snapshot workflow**: read `examples/demo/README.md`.
- **Contributor workflow & guidelines**: read `CONTRIBUTING.md`.
- **Local roadmap or active specs (if present)**: check `TODO.md` and `.specs/`.
