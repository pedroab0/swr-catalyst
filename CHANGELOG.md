# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Added

- `resetCache` accepts `cache`, which comes with the scoped `mutate` in `useSWRConfig()`. Pass both with a custom provider
- `SWRKey<Params, Data>` types the cached data, and `useCache` infers it from the key
- A development warning when a call reaches nothing because SWR's global cache is empty, as with a custom provider and no `mutate`
- [Recipes](docs/recipes.md) and a guide to the [copied code](docs/copied-code.md)

### Changed

- A promise or function that returns `undefined` no longer clears the data. Use `clear: true`
- Bundle size went from 1.6 kB to 2.1 kB gzipped

### Fixed

- `resetCache` and `clear: true` left the old data on screens that had mounted with it already cached, such as after going back to a page
- `resetCache` did not clear `useSWRInfinite`, `useSWRSubscription`, unused `preload()` responses, or the data kept by `keepPreviousData` (the last one needs SWR 2.5)
- After `resetCache`, a screen that came back within 2 seconds stayed empty
- `resetCache` cleared preserved ids written with `mutate(key, data)` before any `useSWR`
- An error thrown by `optimisticData` or `populateCache` blocked every later fetch of the entry
- `clear: true` with `data` could write after a later `resetCache`
- `useCache` did not find entries created after it mounted
- CLI: edits inside strings and comments were lost on `update`, an older CLI replaced newer files, and `add --force` from the menu overwrote functions you had unchecked

## [1.0.0] - 2026-12-16

swr-catalyst now does only what SWR doesn't: refresh, update and read the cache by `id` and group. Read the [migration guide](docs/migration-1.0.md).

### Breaking

- Removed `useSWRCreate`, `useSWRUpdate`, `useSWRDelete`, `useStableKey`, `swrMutate`, `swrGetCache`, `to`, `MutationError` and `isMutationError`. Use SWR's `useSWRMutation` or `mutateById` with a promise, `mutate` and `try/catch`
- Removed the types `MutateOptions`, `CreateFunction`, `UpdateFunction`, `DeleteFunction`, `MutationOperation` and `MutationErrorContext`
- `SWRKey.data` is now `params`, and optional
- `mutateById` and `mutateByGroup` take `(target, data?, options?)`, like SWR's `mutate`. The scoped `mutate` moved into `options`, and passing `data` now revalidates by default
- `undefined` data never clears the cache: pass `clear: true`
- `resetCache(ids, mutate, options)` is now `resetCache(ids?, { mutate, revalidate })`
- Errors are no longer wrapped: you get the original error from your API
- The UMD build is replaced by CommonJS
- `swr` 2.3.0 or later is required

### Added

- `useCache(target)` reads cached data without fetching
- Targets: `mutateById({ id, params })` reaches one entry among several with the same `id`, matching `params` by part
- `group` accepts a list, so a key can belong to several groups
- `optimisticData`, `populateCache` and `revalidate` callbacks receive the key as their last argument
- A development warning when the same data is written to more than one entry
- `npx swr-catalyst add | update | status` copies the source into your project and keeps it up to date
- `require("swr-catalyst/package.json")` works
- New demo built around a tenant switch, covering the whole API

## [0.4.1] - 2026-12-14

### Added

- `resetCache` accepts `{ revalidate: true }` as an optional third argument to refetch mounted keys after clearing them

### Changed

- `await mutateById()` and `await mutateByGroup()` without `newData` now resolve after matching mounted keys finish refetching
- `trigger()` no longer waits for, or rejects because of, the background refetch on any supported SWR version

### Fixed

- Mutation hooks, `mutateById`, `mutateByGroup`, and `swrMutate` no longer clear cached data before revalidating. Data stays on screen during the refetch and is kept if it fails. Unmounted keys read with `useSWRImmutable` or `revalidateIfStale: false` therefore keep their cached data until it is cleared

## [0.4.0] - 2026-12-14

### Added

- Versioned `AGENTS.md` agent guide and `docs/` documentation (`docs/ci-cd.md`, `docs/testing-and-coverage.md`)
- Separate ESM (`.d.mts`) and CJS (`.d.cts`) `types` conditions in `package.json` `exports["."]` for `node16`/`nodenext` compatibility, plus `"sideEffects": false`
- Public re-exports for `CreateFunction`, `UpdateFunction`, and `DeleteFunction` types from the package entrypoint
- Optional `scopedMutate` parameter in `mutateById`, `mutateByGroup`, and `resetCache` for custom `<SWRConfig provider={...}>` caches, plus `MutatorOptions` support in `swrMutate`
- `isMutationError` type guard exported from `swr-catalyst`
- `TResult` return type inference on `useSWRCreate`, `useSWRUpdate`, and `useSWRDelete` `trigger()` functions
- Vitest JUnit XML reporter output (`test-results/junit.xml`) in CI wired to `codecov/test-results-action`

### Changed

- Migrated linting/formatting from Ultracite to native Biome (`biome.json`) with a Dependabot autofix workflow
- Expanded `npm run typecheck` to check both root `tsconfig.json` and `examples/demo/tsconfig.json`, and updated `tsconfig.json` to `"jsx": "react-jsx"`
- Aligned `.editorconfig` with Biome defaults and updated `.gitignore`, `.size-limit.md`, hook JSDocs, `CONTRIBUTING.md`, `examples/demo/README.md`, and README documentation & bundle size metrics
- Excluded test declaration files (`*.test.d.*`, `__tests__/**`) from `dist/` builds
- Unified `useSWRCreate`, `useSWRUpdate`, and `useSWRDelete` onto a shared internal `useSWRMutationBase` hook (removing unused `executeMutation`) with stable `trigger` references via callback refs
- Defaulted `TError` to `MutationError` in mutation hooks and narrowed `to()` return type to a discriminated tuple `Promise<[T, null] | [null, TError]>`
- Improved `MutationError.isNetworkError()` (Node/Axios codes, `AbortError`, Safari `"Load failed"`), `isValidationError()` (HTTP `400`/`422`, structured codes, fewer false positives), and `toJSON()` (preserves serializable plain objects)
- Adjusted `.size-limit.json` budgets for `extractSWRKey` (`600 B`), `MutationError` (`800 B`), and `mutateByGroup`/`mutateById`/`resetCache` (`1.5 KB`)

### Fixed

- Serialized structured `SWRKey` objects with `unstable_serialize` in `swrGetCache` so real SWR `Map` lookups, optimistic updates, and rollbacks work as expected
- Moved `applyOptimisticUpdate` inside `try/catch/finally` in `useSWRCreate`, `useSWRUpdate`, and `useSWRDelete` so thrown optimistic updaters reset `isMutating` and populate `error`
- Decoupled `useSWRCreate`'s `key` parameter (`SWRKey`) from the mutation payload generic `TData`
- Fixed concurrent `isMutating` tracking, concurrency-safe optimistic rollback, cache revalidation on unmount after successful mutations, revalidation errors no longer rolling back succeeded writes, and `null`-key guards in mutation hooks and `swrMutate`
- Preserved falsy values (`0`, `false`, `""`, `null`) and `options.revalidate` defaults in `mutateById` and `mutateByGroup`, plus fast-path clearing in `resetCache`
- Replaced regex parsing in `extractSWRKey` with a depth-aware SWR `stableHash` parser that decodes JSON escapes, reconstructs non-string `data`, and prevents nested `group` fields from matching top-level groups
- Made `useStableKey` render-pure (no ref mutation during render), accepted falsy non-nullish `data` (`0`, `false`), omitted undefined `group`, and replaced `JSON.stringify` in `deepEqual` with structural deep equality
- Preserved numeric `id: 0` in `createMutationError` messages
- Regenerated the demo `mockServiceWorker.js` for MSW v3 (`3.0.8`), deduplicated worker startup/stop, fixed demo stale closures, toast timer leaks, double-fetches, validation on `PATCH { completed }`, and isolated demo Vitest tests (plus included `e2e/` in demo typecheck)

## [0.3.2] - 2026-10-13

### Added

- Complete interactive Demo App showcasing `swr-catalyst` capabilities:
  - Domain-based architecture with separated features (todos, scenario, timeline, cache, core)
  - Interactive components: Action Timeline, Cache Viewer, Cache Diff Viewer, Error Inspector, Scenario Presets, and Tour Overlay
  - State management for data modes (in-memory vs MSW) and scenario configuration
  - Custom orchestration hooks for timeline, scenarios, cache snapshots, and toasts
  - Comprehensive README documentation for demo architecture and usage
- Comprehensive reliability suite for the Demo App:
  - Playwright E2E testing across Chromium, Firefox, and WebKit
  - 100% feature coverage for demo interactions (CRUD, Replay, Toasts, Utilities)
  - Automated accessibility (a11y) audits via `@axe-core/playwright`
  - Visual regression testing with dynamic content masking
  - CI workflow integration: demo build verification and E2E gate on PRs
- New npm scripts for demo management: `demo:test`, `demo:test:ui`, `demo:test:update`
- Demo App section in the main README
- Playwright E2E testing documentation in `CONTRIBUTING.md`

### Fixed

- Initialized `isMountedRef` to `true` on mount in mutation hooks to prevent state updates on unmounted components
- Improved heading hierarchy in Demo App for better accessibility

## [0.3.1]

### Changed

- Upgraded `ultracite` to v7 with updated Biome config paths
- Extracted nullish check into reusable `isNullish` utility function
- Routine dev dependency and GitHub Actions bumps

### Fixed

- Biome config compatibility for `ultracite` v7 (`useConsistentTypeDefinitions` override, updated extends paths)

## [0.3.0]

### Added

- Comprehensive integration test suite with MSW (closes #10)
  - 53 integration tests covering all hooks and utilities
  - Tests for `useSWRCreate`, `useSWRUpdate`, `useSWRDelete` with real SWR cache
  - Tests for `mutateById`, `mutateByGroup`, `resetCache` utilities
  - Error recovery scenarios including server validation errors (400/422)
  - Cache consistency and revalidation timing tests
  - Test helpers: `renderHookWithSWR`, `renderHookWithGlobalCache`, `ApiError` class
- Testing guidelines added to CONTRIBUTING.md
- CodeScene code health badge to README

### Changed

- Dependabot versioning strategy set to `increase` for npm package ecosystem
- Reorganized Dependabot grouped updates to exclude React and SWR from minor/patch group

### Fixed

- Codecov workflow now uploads test results alongside coverage data, configured to run even if previous steps are cancelled

## [0.2.2] - 2025-11-06

### Fixed

- Fixed GitHub Packages publish to include `--access public` flag for provenance generation

## [0.2.1] - 2025-11-06

### Changed

- Updated GitHub Actions to latest versions (checkout@v5, setup-node@v6, upload-artifact@v5, download-artifact@v6, codecov-action@v5.5.1)
- Updated development dependencies to latest versions (Biome 2.3.4, Vitest 4.0.7, Vite 7.2.1, ultracite 6.3.2, and others)
- Removed Node.js 18.x from CI test matrix (EOL as of April 2025)
- Added Node.js engine requirement (>=20.0.0) to package.json

### Fixed

- Fixed CI test command to use `npm run test:coverage` instead of `npm test` to prevent watch mode hanging
- Fixed publish workflow test command to properly run tests with coverage
- Fixed Biome configuration to use full paths for ultracite extends instead of npm package resolution
- Added missing `npm ci` step before publish commands in publish workflow
- Fixed all linting errors (16 total): added error messages to Error constructors and extracted magic numbers to constants

## [0.2.0] - 2025-11-06

### Added

- Dependabot configuration for automated dependency updates with weekly checks
- Bundle size monitoring workflow with size-limit-action for PR checks
- Comprehensive CI workflow with parallel jobs for linting, type checking, building, and testing across Node.js 18.x, 20.x, and 22.x
- Codecov integration for test coverage tracking and reporting
- CI and code coverage badges in README
- Bundle size monitoring with size-limit (5 KB limit for bundles, 100 B - 2 KB for individual exports)
- Comprehensive test coverage for `MutationError` class
- Comprehensive test coverage for mutation helpers (`applyOptimisticUpdate`, `createMutationError`, `executeMutation`)
- Edge case test coverage for SWR mutation hooks (unmount scenarios, undefined cache handling, operations without optimistic updates)

### Changed

- Optimized publish workflow with build artifact caching and provenance signing
- Improved build tooling: changed UMD output extension from `.js` to `.cjs` for proper CommonJS module recognition
- Updated `.gitignore` to exclude test coverage artifacts and AI tool directories

### Fixed

- GitHub Packages workflow configuration with improved permissions and authentication

## [0.1.2] - 2025-10-30

### Fixed

- GitHub Packages workflow authentication and npm publish steps
- Package registry configuration and verbose logging

## [0.1.1] - 2025-10-30

### Added

- GitHub Actions workflow for automated publishing to npm and GitHub Packages
- CI/CD pipeline that runs tests before publishing

## [0.1.0] - 2025-10-27

Initial release.

### Added

- `useSWRCreate` hook for creating data with optimistic updates
- `useSWRUpdate` hook for updating data with optimistic updates
- `useSWRDelete` hook for deleting data with optimistic updates
- `mutateById` utility to mutate cache entries by ID
- `mutateByGroup` utility to mutate cache entries by group
- `resetCache` utility to clear cache with optional key preservation
- `MutationError` class with context and helper methods
- `to()` helper for Go-style error handling
- Full TypeScript support with generics
- Comprehensive JSDoc documentation

[Unreleased]: https://github.com/pedroab0/swr-catalyst/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/pedroab0/swr-catalyst/compare/v0.4.1...v1.0.0
[0.4.1]: https://github.com/pedroab0/swr-catalyst/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/pedroab0/swr-catalyst/compare/v0.3.2...v0.4.0
[0.3.2]: https://github.com/pedroab0/swr-catalyst/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/pedroab0/swr-catalyst/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/pedroab0/swr-catalyst/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/pedroab0/swr-catalyst/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/pedroab0/swr-catalyst/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/pedroab0/swr-catalyst/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/pedroab0/swr-catalyst/releases/tag/v0.1.2
[0.1.1]: https://github.com/pedroab0/swr-catalyst/releases/tag/v0.1.1
[0.1.0]: https://github.com/pedroab0/swr-catalyst/releases/tag/v0.1.0
