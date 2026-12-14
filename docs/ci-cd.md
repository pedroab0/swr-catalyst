# CI/CD & Release Guide

GitHub Actions workflows live in `.github/workflows/` (source of truth) alongside `.github/dependabot.yml`.

## Workflows

### CI (`.github/workflows/ci.yml`)
Runs on pushes and pull requests to `main` (cancels superseded runs per ref):

- **`lint`**: runs `npm run lint` (Biome).
- **`typecheck`**: runs `npm run typecheck` (`tsconfig.json` and `examples/demo/tsconfig.json`).
- **`build`**: runs `npm run build`, `npm run demo:build`, and `npm run size`; uploads `dist/` and `examples/demo/dist/` as the `dist` artifact.
- **`test`** (matrix: Node `22.x`, `24.x`): runs `npm run test:coverage` (generates JUnit XML at `test-results/junit.xml` when `CI` is set), uploads coverage artifact and Codecov coverage from Node `22.x`, and uploads JUnit test results to Codecov.
- **`e2e`** (`needs: build`): downloads `dist`, installs Playwright browsers, runs `npx playwright test`, and uploads `playwright-report/`.
- **`ci-success`**: summary gate requiring all jobs above to succeed.

### Bundle Size (`.github/workflows/size.yml`)
Runs on pull requests to `main`. Builds the library and comments bundle-size diffs against `.size-limit.json`.

### Dependabot Lint Autofix (`.github/workflows/dependabot-autofix.yml`)
Runs on `dependabot[bot]` pull requests to `main`. Executes `npm run lint:fix` and commits formatting updates when needed.

### Publish Package (`.github/workflows/publish.yml`)
Runs when a GitHub Release is `created`:

- **`test-and-build`**: runs `npm run test:coverage` and `npm run build`, uploading `dist/`.
- **`publish-npm`**: publishes `swr-catalyst` to npm with `--provenance`.
- **`publish-gpr`**: publishes `@pedroab0/swr-catalyst` to GitHub Packages with `--provenance --access public`.

### Dependabot (`.github/dependabot.yml`)
Weekly updates (Mondays) for `github-actions` and `npm`. Groups `minor`/`patch` dev-dependency updates (excluding `react`, `react-dom`, `swr`) and ignores semver-major updates for `react` and `swr` peer dependencies.

## Required Secrets

- `NPM_TOKEN`: npm automation token required by `publish-npm`.
- `GITHUB_TOKEN`: provided automatically by GitHub Actions for GitHub Packages and PR comments.
- `CODECOV_TOKEN`: used by `ci.yml` for Codecov coverage and test-results uploads.

## Release Process

1. Run full local CI checks (see `docs/testing-and-coverage.md`).
2. Bump the version (`npm version patch | minor | major`) and update `CHANGELOG.md`.
3. Push commits and tags (`git push origin main --tags`).
4. Create a GitHub Release for the new tag — `publish.yml` publishes to npm and GitHub Packages automatically.
