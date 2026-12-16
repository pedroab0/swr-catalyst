# Demo App

One screen that answers a single question: **what happens in the rest of the app when something changes here?**

It is a small admin for a company, with an in-memory API. Each of the four panels fetches with its own `useSWR`, like distant components in a real app. Every action runs a `swr-catalyst` call, prints it under **Last call** and lights up the panels it reached.

## What it shows

**Colour is the group.** `members` is blue and `billing` is orange, the same on the buttons, on the key printed in each panel and in Last call. A call to a group lights only the panels in that group; the others keep their data and their fetch count.

| Panel | Key | Groups |
| :--- | :--- | :--- |
| Members | `members` + `companyId` | `members` |
| Member | `member` + `companyId`, `memberId` | none |
| Pending payments | `pending` + `companyId` | `members`, `billing` |
| Invoice | `invoice` + `companyId` | `billing` |

| Action | Call | What to look at |
| :--- | :--- | :--- |
| Add member | `mutateByGroup("members", promise, { optimisticData, populateCache: false })` | Members and Pending change at once; Member and Invoice do not fetch |
| Add member with **Fail next** | Same | Both roll back and the original error shows |
| Rename | `mutateById({ id: "member", params: { memberId } }, promise, { revalidate: false })`, then `mutateById("members")` | Member shows the API answer without a fetch; the list revalidates; other cached members stay |
| Pay invoice | `mutateByGroup("billing")` after the write | Pending and Invoice revalidate and keep their data meanwhile |
| Pay invoice with **Clear first** | `mutateByGroup("billing", undefined, { clear: true })` | Both empty before fetching |
| Change company | `resetCache(["me"])` | The company is in `params`: new keys fetch on their own, old entries stay empty |
| Change role | `resetCache(["me"], { revalidate: true })` | The role is in no key, so the same keys fetch again; Team gets "No access" on Invoice |
| Log out | `resetCache()` | Everything empties, nothing fetches |

`useCache` reads, always in a component that does not fetch:

- **User name** in the header: `useCache(keys.me)`, the whole key.
- **Rename button**: `useCache({ id: "member", params: { memberId } })`, one of several cached members.
- **"3 members"** next to Pending payments: `useCache("members")`, the id alone.

The **Cache** strip lists every entry read back with `extractSWRKey`. Emptied entries stay in the cache, marked "(empty)".

The `mutate` option, for apps with their own `<SWRConfig value={{ provider }}>`, is left out: it would add `{ mutate }` to every call. The library tests cover it.

## Files

```text
src/
├── main.tsx
├── App.tsx              # session and UI state; wires actions to components
├── App.test.tsx
├── styles.css           # tokens, base elements and page layout
├── actions/             # every swr-catalyst write, with the code Last call shows
│   ├── types.ts         # Action, Tone, inGroup
│   ├── addMember.ts
│   ├── renameMember.ts
│   ├── payInvoice.ts
│   └── session.ts       # changeCompany, changeRole, logout
├── api/                 # in-memory API with latency, failures and fetch counts
│   ├── index.ts
│   ├── data.ts
│   └── types.ts
├── hooks/
│   └── useLastCall.ts   # runs an action and keeps the latest for Last call
├── keys/                # every SWR key
└── components/          # one folder each, with its own styles.css
    ├── Panel/           # frame shared by the four panels: key, state, fetch count
    ├── MembersPanel/    # one useSWR each
    ├── MemberPanel/
    ├── PendingPanel/
    ├── InvoicePanel/
    ├── Intro/
    ├── SessionBar/      # company, role, user (useCache by whole key)
    ├── ActionBar/       # writes and their options (useCache by params)
    ├── LastCall/
    ├── CacheStrip/      # cache entries via extractSWRKey
    ├── CopyButton/
    └── GroupTag/        # a group name in its colour
```

To add an action, write it in `actions/` and call it from `App.tsx` with `write()` (writes to the API) or `perform()` (cache only).

`?delay=` sets the API latency in milliseconds (600 by default), so tests do not wait for it.

## Start

From the repository root:

```bash
npm run demo:dev
```

Build and preview:

```bash
npm run demo:build
npm run demo:preview
```

## Testing

Vitest tests in `src/App.test.tsx` run with the library tests:

```bash
npx vitest run examples/demo
```

Playwright tests in `e2e/` run in Chromium, Firefox and WebKit, with accessibility checks (axe) and a screenshot of the loaded screen:

```bash
npm run demo:build
npm run demo:test
```

Open the interactive UI mode for debugging:

```bash
npm run demo:test:ui
```

Update local visual regression baseline screenshots:

```bash
npm run demo:test:update
```

## Maintaining Visual Snapshots

Visual regression tests are notoriously sensitive to OS-level rendering differences (fonts, antialiasing). To keep the CI green while allowing fast local development, Playwright uses platform-specific snapshots:

- **Mac (`-darwin.png`)**: Used when running `npm run demo:test` locally.
- **Linux (`-linux.png`)**: Used in GitHub Actions.

### Updating Snapshots

When you intentionally change the UI, you need to update both sets of images:

1.  **Local (Mac):** Run `npm run demo:test:update`.
2.  **CI (Linux):**
    - Push your changes and let the CI fail.
    - Go to the failed GitHub Action run.
    - Download the `playwright-report` from the **Artifacts** section.
    - Extract the zip and copy the "Actual" images into the snapshots folder (ensure they end in `-linux.png`).
    - Commit and push the new Linux baselines.

**Note:** Running the Mac tests will *not* overwrite the Linux files, and vice versa. You should commit both sets of files to the repository. This ensures that the CI environment remains the source of truth for Linux rendering, bypassing local hardware architecture differences (ARM64 vs AMD64).
