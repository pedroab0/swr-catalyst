# Testing, Preflight & Coverage

## Local Preflight

### Quick Check
```bash
npm run lint && npm run typecheck && npm test -- --run
```

### Full CI Parity
```bash
npm run lint && \
npm run typecheck && \
npm run build && \
npm run demo:build && \
npm run size && \
npm run test:coverage
```

For end-to-end, accessibility, and visual regression tests against the demo app:
```bash
npm run demo:test
```

See `package.json` for all available scripts and `examples/demo/README.md` for Playwright snapshot update instructions (`-darwin.png` vs `-linux.png`).

## Test Suites

- **Library tests**: next to each source file (`src/**/index.test.{ts,tsx}`), with real SWR and an isolated cache per test from `src/testUtils/swr.tsx`. No HTTP mocks: the fetchers are plain promises.
- **CLI tests**: `bin/run.test.js` runs the CLI in temporary folders, without spawning processes.
- **Demo tests**: `examples/demo/src/App.test.tsx`.
- **Demo E2E tests**: Playwright suite in `examples/demo/e2e/` (Chromium, Firefox, WebKit + `axe-core` accessibility + visual snapshots).
- **Compatibility**: CI also runs the library tests with SWR 2.3.0 and with React 18 (`npx vitest run --dir src`).

`npm test` and `npm run test:coverage` run the library, CLI and demo tests together.

## Coverage & Reporting

Coverage is enforced in `vite.config.ts` (V8 provider) and tracked on Codecov via `codecov.yml`:

- **Thresholds**: `80%` minimum for lines, functions, branches, and statements.
- **Codecov status gates**:
  - Project target: `80%` (tolerance: `2%`).
  - Patch target: `80%` (tolerance: `5%`).
- **Tracked components**: `src/**` (Library) and `bin/**` (CLI). Both count toward the thresholds.
- **Exclusions**: test files, `src/testUtils/**`, `src/index.ts`, `bin/cli.js` (only calls `run()`), `examples/**`, and declaration/build outputs.

### Local HTML Report
```bash
npm run test:coverage
open coverage/index.html
```

### CI JUnit Report
When `CI` is set, Vitest writes a JUnit XML report to `test-results/junit.xml` (gitignored), which `ci.yml` uploads to Codecov via `codecov/codecov-action` with `report_type: test_results`.
