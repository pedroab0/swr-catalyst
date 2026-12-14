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

- **Unit tests**: collocated next to source files (`src/**/*.test.{ts,tsx}`). Run with `npm run test:unit`.
- **Integration tests**: located in `src/__tests__/integration/`, exercising real SWR cache behavior with MSW HTTP mocks. Reuse `renderHookWithSWR` / `renderHookWithGlobalCache` from `src/__tests__/integration/helpers/`. Run with `npm run test:integration`.
- **Demo integration tests**: located in `examples/demo/src/features/**/__tests__/` and `examples/demo/src/App.demo.test.tsx`.
- **Demo E2E tests**: Playwright suite in `examples/demo/e2e/` (Chromium, Firefox, WebKit + `axe-core` accessibility + visual snapshots).

## Coverage & Reporting

Coverage is enforced in `vite.config.ts` (V8 provider) and tracked on Codecov via `codecov.yml`:

- **Thresholds**: `80%` minimum for lines, functions, branches, and statements.
- **Codecov status gates**:
  - Project target: `80%` (tolerance: `2%`).
  - Patch target: `80%` (tolerance: `5%`).
- **Tracked components**: `src/hooks/**` (Hooks), `src/utils/**` (Utilities), `src/errors/**` (Error Classes).
- **Exclusions**: test files, `src/__tests__/**`, `src/index.ts`, `examples/**`, and declaration/build outputs.

### Local HTML Report
```bash
npm run test:coverage
open coverage/index.html
```

### CI JUnit Report
When `CI` is set, Vitest writes a JUnit XML report to `test-results/junit.xml` (gitignored), which `ci.yml` uploads to Codecov via `codecov/test-results-action`.
