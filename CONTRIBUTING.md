# Contributing to swr-catalyst

First off, thank you for considering contributing! It's people like you that make open source such a great community.

## Getting Started

1.  **Fork the repository** and clone it to your local machine.
2.  **Install dependencies** (Node.js 22 or later):
    ```bash
    npm install
    ```
3.  **Run the tests** to make sure everything is set up correctly:
    ```bash
    npm test
    ```

## Making Changes

1.  Create a new branch for your feature or bug fix.
2.  Make your changes. Please make sure to add or update tests as appropriate.
    Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`).
3.  Run `npm run lint && npm run typecheck && npm test -- --run` before submitting your change.

## Testing

This project uses Vitest for the library, the CLI and the demo, and Playwright for the demo in real browsers.

### Commands

| Command | Description |
|---------|-------------|
| `npm run lint` | Check linting and formatting with Biome |
| `npm run lint:fix` | Auto-fix linting and formatting with Biome |
| `npm run typecheck` | Type-check the library (`tsconfig.json`) and the demo (`examples/demo/tsconfig.json`) |
| `npm run build` | Build the ESM and CJS bundles and the type declarations (`dist/`) |
| `npm run size` | Check bundle size budgets against `.size-limit.json` |
| `npm test` | Run all Vitest tests in watch mode |
| `npm run test:coverage` | Run all Vitest tests once, with coverage |
| `npm run demo:dev` | Run the demo app locally |
| `npm run demo:build` | Build the demo app |
| `npm run demo:test` | Run the Playwright tests for the demo |
| `npm run demo:test:ui` | Run the Playwright tests in interactive UI mode |
| `npm run demo:test:update` | Update local baseline screenshots |

### Library Tests

Each function has its own folder, with its test next to it:

```
src/
├── index.ts               # Public exports
├── types/                 # SWRKey, CacheTarget and option types
├── hooks/
│   └── useCache/
│       ├── index.ts
│       └── index.test.tsx
├── utils/
│   ├── mutateById/
│   ├── mutateByGroup/
│   ├── mutateMatching/    # Shared by mutateById and mutateByGroup
│   ├── matchesTarget/
│   ├── resetCache/
│   └── extractSWRKey/
└── testUtils/             # Test helpers, not published
```

Use relative imports only: the CLI copies this tree as it is.

**Guidelines:**
- Use real SWR. Never mock it: a mocked SWR hid the cache clearing bug of 0.4.0
- Give each test its own cache with `renderHookWithSWR` or `createSWRWrapper` from `src/testUtils/swr.tsx`
- Fake the API with plain promises; there is no HTTP mock
- Cover the edge cases: falsy data, failed writes, rollbacks and keys that are not `SWRKey`
- Keep tests fast and deterministic

```tsx
import { waitFor } from "@testing-library/react";
import useSWR from "swr";

import { renderHookWithSWR } from "../../testUtils/swr";
import { useCache } from "./index";

it("reads the cached data by id", async () => {
  const key = { id: "me" };
  const { result } = renderHookWithSWR(() => ({
    cached: useCache<string>("me"),
    swr: useSWR(key, async () => "Ana"),
  }));

  await waitFor(() => expect(result.current.cached).toBe("Ana"));
});
```

### CLI Tests

`bin/run.test.js` calls `run()` in a temporary folder, without spawning processes. It covers each command, file state, error message and exit code. In CI, the `build` job also packs the package, runs `npx swr-catalyst add` in an empty project and type-checks the result.

### End-to-End (E2E) Tests

We use [Playwright](https://playwright.dev/) to test the demo application in real browsers (Chromium, Firefox, and WebKit). These tests ensure that the library integrates correctly within a React application and that the user interface behaves as expected.

**Features tested:**
- Optimistic updates, rollbacks and clearing
- Tenant and role switching, and logout
- Keyboard use
- Accessibility (via `axe-core`)
- Visual regression (screenshot comparison)

The demo's own Vitest tests live in `examples/demo/src/App.test.tsx`.

Run E2E tests locally. They run against the built demo, so build it first:
```bash
npx playwright install   # once
npm run demo:build
npm run demo:test
```

When you change the UI, update the macOS **and** the Linux screenshots: see [Maintaining Visual Snapshots](examples/demo/README.md#maintaining-visual-snapshots).

### Test Coverage

We aim for high test coverage. Run `npm run test:coverage` to generate a coverage report. The CI pipeline uploads coverage to [Codecov](https://codecov.io/).

## Submitting a Pull Request

1.  Push your changes to your fork.
2.  Open a pull request to the `main` branch of the original repository.
3.  Provide a clear description of the problem and solution in your pull request. Include the relevant issue number if applicable.
4.  Ensure all CI checks pass (lint, typecheck, build, tests, compat, E2E).

Thank you for your contribution!
