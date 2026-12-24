# CI/CD & Release Guide

GitHub Actions workflows live in `.github/workflows/` (source of truth) alongside `.github/dependabot.yml`.

## Workflows

### CI (`.github/workflows/ci.yml`)
Single-run jobs use Node `26.x` (current LTS). The `test` matrix keeps `22.x`, the oldest version in `engines`.

Runs on pushes to `main` and pull requests to `main` and `release/**` (cancels superseded runs per ref):

- **`lint`**: runs `npm run lint` (Biome).
- **`typecheck`**: runs `npm run typecheck` (`tsconfig.json` and `examples/demo/tsconfig.json`).
- **`build`**: runs `npm run build`, `npm run demo:build`, and `npm run size`; then packs the package, runs `npx swr-catalyst add` in an empty project and type-checks the copied code with `tsc --strict`, which catches files missing from `files`. Uploads `dist/` and `examples/demo/dist/` as the `dist` artifact.
- **`test`** (matrix: Node `22.x`, `24.x`, `26.x`): runs `npm run test:coverage` (generates JUnit XML at `test-results/junit.xml` when `CI` is set), uploads coverage artifact and Codecov coverage from Node `26.x`, and uploads JUnit test results to Codecov.
- **`compat`** (matrix: SWR 2.3.0, React 18): installs the older peer and runs the library tests (`npx vitest run --dir src`).
- **`e2e`** (`needs: build`): downloads `dist`, installs Playwright browsers (5-minute limit), runs `npx playwright test`, and uploads `playwright-report/`.
- **`ci-success`**: summary gate requiring all jobs above to succeed.

### Bundle Size (`.github/workflows/size.yml`)
Runs on pull requests to `main` and `release/**`. Builds the library and comments bundle-size diffs against `.size-limit.json`.

### Dependabot Lint Autofix (`.github/workflows/dependabot-autofix.yml`)
Runs on `dependabot[bot]` pull requests to `main`. Executes `npm run lint:fix` and commits formatting updates when needed.

### Publish Package (`.github/workflows/publish.yml`)
Runs when a GitHub Release is `published` (also when a draft is published later):

- **`test-and-build`**: stops if the Release tag is not `v` plus the version in `package.json`; then runs `npm run test:coverage` and `npm run build`, uploading `dist/`. It has no publish credentials.
- **`publish-npm`**: publishes `swr-catalyst` to npm with `--provenance`.
- **`publish-gpr`**: publishes `@pedroab0/swr-catalyst` to GitHub Packages with `--provenance --access public`.

The two publish jobs hold the credentials, so they run no `npm ci` and no package scripts (`--ignore-scripts`): they publish the `dist/` that was tested. Actions are pinned by commit SHA, with the version in a comment that Dependabot updates.

Both publish a Release marked as *pre-release* under the `next` tag. Any other gets no `--tag`, so npm uses `latest` and refuses a pre-release version or one older than the current `latest`. To publish a fix for an older line, publish it by hand with its own `--tag`.

### Dependabot (`.github/dependabot.yml`)
Weekly updates (Mondays) for `github-actions` and `npm`. Groups `minor`/`patch` dev-dependency updates (excluding `react`, `react-dom`, `swr`) and ignores semver-major updates for `react` and `swr` peer dependencies.

## Required Secrets

- `NPM_TOKEN`: npm automation token required by `publish-npm`.
- `GITHUB_TOKEN`: provided automatically by GitHub Actions for GitHub Packages and PR comments.
- `CODECOV_TOKEN`: used by `ci.yml` for Codecov coverage and test-results uploads.

## Branches

`main` stays publishable. A major version is built on `release/<version>` (such as `release/1.0.0`), with one PR per part, and merges into `main` only when complete. CI runs on PRs to both. Merging into `main` requires `CI Success` (ruleset `require-ci`).

## Release Process

1. Run full local CI checks (see `docs/testing-and-coverage.md`).
2. Bump the version (`npm version patch | minor | major`, or `npm version 1.0.0-rc.1` for a pre-release) and update `CHANGELOG.md`.
3. Push commits and tags (`git push origin main --tags`).
4. Create a GitHub Release for the new tag, ticking *Set as a pre-release* for release candidates. `publish.yml` publishes to npm and GitHub Packages automatically.
5. For a pre-release, check `npm dist-tag ls swr-catalyst`: `latest` must not move.
