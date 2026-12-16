# swr-catalyst

<div align="center">

**Refresh, update and read SWR data from anywhere in your app.**

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-blue)](https://www.typescriptlang.org/)
[![Bundle Size](https://deno.bundlejs.com/badge?q=swr-catalyst&config=%7B%22esbuild%22%3A%7B%22external%22%3A%5B%22react%22%2C%22swr%22%5D%7D%7D)](https://bundlejs.com/?q=swr-catalyst&config=%7B%22esbuild%22%3A%7B%22external%22%3A%5B%22react%22%2C%22swr%22%5D%7D%7D)
[![npm version](https://img.shields.io/npm/v/swr-catalyst?color=115%252C197%252C52)](https://www.npmjs.com/package/swr-catalyst)
[![npm downloads](https://img.shields.io/npm/dy/swr-catalyst)](https://www.npmjs.com/package/swr-catalyst)
[![CI](https://github.com/pedroab0/swr-catalyst/actions/workflows/ci.yml/badge.svg)](https://github.com/pedroab0/swr-catalyst/actions/workflows/ci.yml)
[![codecov](https://codecov.io/github/pedroab0/swr-catalyst/graph/badge.svg?token=IL8XFDVYHU)](https://codecov.io/github/pedroab0/swr-catalyst)
[![CodeScene Average Code Health](https://codescene.io/projects/73545/status-badges/average-code-health)](https://codescene.io/projects/73545)

[Why](#why) • [Installation](#installation) • [Keys and targets](#keys-and-targets) • [Optimistic updates](#one-write-many-places) • [Tenants](#multi-tenant-and-permissions) • [API](#api)

</div>

> **Upgrading from 0.4?** The mutation hooks are gone. See the [migration guide](docs/migration-1.0.md).

## Why

With SWR, refreshing data from another part of the app means knowing its exact key, arguments included. swr-catalyst names each query with an `id` and tags it with groups, so any part of the app can refresh, update or read it without building the key.

```ts
import useSWR from "swr";
import { mutateByGroup, useCache } from "swr-catalyst";

export const keys = {
  me: { id: "me", group: "user" },
  members: (companyId: string) => ({
    id: "members",
    group: ["members", "billing"],
    params: companyId,
  }),
};

// The fetcher receives the whole key
useSWR(keys.members(companyId), (key) => api.members(key.params));

await mutateByGroup("members"); // anywhere in the app
const me = useCache<User>("me"); // read only, no key to build
```

### When not to use it

If every write happens next to its `useSWR`, SWR's bound `mutate` is enough. swr-catalyst helps when a write in one place must refresh data shown somewhere else, or when the cache must be cleared on logout or a tenant switch.

## Installation

The library is five small functions, so it comes two ways: as a package, or as source code the CLI copies into your project.

| | Package | Copied code |
| :--- | :--- | :--- |
| Install | `npm i swr-catalyst` | `npx swr-catalyst@latest add` |
| Lives in | `node_modules` | `src/lib/swr-catalyst`, as TypeScript |
| Fixes | Arrive with `npm update` | You run `update`; edited files are left to you |
| Editing the code | No | Yes, it's yours |
| Best for | Most projects | Adapting the code, or keeping it out of your dependencies |

**Use the package unless you have a reason not to.** `useCache` relies on `swr/_internal`, which a new SWR version may change; with the package, the fix reaches you on the next update. Copied code only changes when you update it.

### Package

```bash
npm install swr-catalyst
# or
pnpm add swr-catalyst
# or
yarn add swr-catalyst
```

`react` (18 or 19) and `swr` (2.3.0 or later) are peer dependencies: install them too if your app doesn't have them yet.

### Copied code

The CLI copies the functions you pick, and the files they import, as TypeScript. You can then change them freely: the code is part of your project. It still needs `react` and `swr`.

```bash
npx swr-catalyst@latest add                         # menu, everything selected
npx swr-catalyst@latest add mutateByGroup useCache  # only these and what they use
npx swr-catalyst@latest update                      # files you didn't edit
npx swr-catalyst@latest status                      # exit code 1 if updates exist
```

Each copied file starts with its version and a hash of its content, so `update` can tell your edits from an outdated file. It replaces only files you didn't edit, ignoring formatting changes, and shows the command to update the others. Nothing is deleted, and nothing is written outside the destination folder.

Options: `--dir <path>` (default `src/lib/swr-catalyst`, or `lib/swr-catalyst` without `src/`), `--force` to overwrite edited files, and `--dry-run`. Always use `@latest`, or `npx` may run an older copy already installed.

Requires TypeScript with `lib` ES2019 or later and `moduleResolution: "bundler"`. With `nodenext`, use the package: the copied imports have no extensions.

## Keys and targets

A key has three fields:

| Field | Role | Example |
| :--- | :--- | :--- |
| `id` | Which query it is | `"invoice"` |
| `group` | Labels to refresh different queries together | `["billing"]` |
| `params` | Optional. The fetcher's arguments; each distinct value is its own cache entry | `{ invoiceId: 2, locale: "pt" }` |

`mutateById` and `useCache` take a **target**. The string is the common case:

| Target | Matches |
| :--- | :--- |
| `"invoice"` | Every entry with that `id` |
| `{ id: "invoice", params: { invoiceId: 2 } }` | The entries with that `id` whose `invoiceId` is `2`. Fields left out are ignored |
| `{ id: "invoice", params: 2 }` | The entries with that `id` and `params` equal to `2` |
| A whole key, such as `keys.invoice(2)` | The entries with that `id` and those `params`; `group` is ignored |

Plain objects in `params` match by part, at any depth. Anything else (plain values, arrays, dates) must be equal, compared the way SWR compares keys. `params: {}` matches every entry of the `id`, like the string.

With B `{ invoiceId: 2, locale: "pt" }` and C `{ invoiceId: 2, locale: "en" }` in the cache, `{ id: "invoice", params: { invoiceId: 2 } }` reaches both. To reach only B, add `locale`.

```ts
// Write the saved invoice to its own entries, then refresh the list
await mutateById(
  { id: "invoice", params: { invoiceId: 2 } },
  api.saveInvoice(2, changes)
);
await mutateById("invoices");
```

> **Writing one value to many entries.** A value or a promise is written to **every** matched entry. Writing invoice 2 to the entry of invoice 1 is the likeliest mistake with targets, so in development a warning appears when the same value is written to more than one entry. Narrow the target, or pass a function, which runs once per entry.

`useCache` returns the data of the **only** matching entry with data. With more than one, it returns `undefined` and warns, instead of picking one: add fields to `params` to tell them apart.

## One write, many places

The main case: add a member, update the list and the counter at once, with one request. If it fails, both roll back and the error is thrown.

```ts
await mutateByGroup("members", api.addMember(member), {
  optimisticData: (_, shown, key) =>
    key.id === "members"
      ? [...shown, member]
      : { total: shown.total + 1 },
  populateCache: false,
});
```

Callbacks receive the key as their last argument, because one group holds data of different shapes. `populateCache: false` keeps the API response (one member) out of the cache; the refetch brings the real data.

> **Pass the promise, not a function.** `api.addMember(member)` sends one request. `() => api.addMember(member)` runs once per matched entry: three POSTs with three entries, none with zero.

Errors are not wrapped: catch them where you call.

```ts
try {
  await mutateByGroup("members", api.addMember(member), options);
} catch (error) {
  toast(error instanceof ApiError ? error.message : "Try again");
}
```

## Refresh or clear

| Call | Current data | Refetch |
| :--- | :--- | :--- |
| `mutateById("members")` | Kept, even if the refetch fails | Yes |
| `mutateById("members", undefined, { clear: true })` | Cleared | Yes |
| `mutateById("members", undefined, { clear: true, revalidate: false })` | Cleared | No |
| `mutateById("members", list)` | Replaced | Yes |
| `mutateById("members", list, { revalidate: false })` | Replaced | No |
| `mutateByGroup("billing")` | Kept; a key matches if any of its groups does | Yes |
| `resetCache()` | Everything cleared | No |
| `resetCache(["me"], { revalidate: true })` | Everything but `me` cleared | Yes, but `me` |

Unlike SWR, `undefined` data never clears: use `clear: true`. Clear when the old data must not be seen, such as data from another tenant.

**Unmounted keys don't fetch right away.** When their screen comes back:

| | Without `clear` | With `clear` |
| :--- | :--- | :--- |
| `useSWR` | Shows the old data, then the new | Empty, then the new |
| `useSWRImmutable` | Keeps the old data | Empty, then the new |

## Multi-tenant and permissions

- **Put the tenant in `params`.** Each tenant gets its own entries, and the fetcher reads it from the key.
- **Update the session before `resetCache`.** The refetch uses the session in effect when it runs.
- **Clear in the same handler that changes the tenant.** The new keys then fetch on their own, and `resetCache(["me"])` only empties the old tenant's entries. If the keys already changed, such as after an `await`, pass `revalidate: true`. The new key may then be fetched twice, which is acceptable: without it, the response in flight would be discarded and the screen would stay empty.
- **Call `resetCache` when the role changes too**, even without a tenant switch. The keys stay the same, so pass `revalidate: true`.
- **On logout, `resetCache()`** clears everything and fetches nothing.

```ts
function switchCompany(companyId: string) {
  session.set({ companyId }); // first: the refetch uses it
  setCompanyId(companyId); // the new keys fetch on their own
  resetCache(["me"]); // empty the old company's entries
}

async function changeRole(role: Role) {
  await api.setRole(role);
  await resetCache(["me"], { revalidate: true }); // same keys, new answers
}
```

> The cache is not access control. Clearing it keeps old data off the screen; authorization still happens on the server.

## API

```ts
mutateById(target: CacheTarget | CacheTarget[], data?, options?): Promise<void>
mutateByGroup(groups: string | string[], data?, options?): Promise<void>
resetCache(preservedIds?: string | string[], options?): Promise<void>
useCache<TData>(target: CacheTarget | null): TData | undefined
extractSWRKey(cacheKey): SWRKey | null
```

Types: `SWRKey`, `CacheTarget`, `MutateCacheData`, `MutateCacheOptions` and `ResetCacheOptions`.

### `mutateById` and `mutateByGroup`

The same signature as SWR's `mutate`, with a target or groups in place of the key.

`data`:

| Value | Effect |
| :--- | :--- |
| Left out or `undefined` | The data is not changed |
| A value, including `null`, `0`, `false` and `""` | The same value is written to every matched entry |
| A promise | Awaited once; the result is written to every matched entry |
| `(current, key) => ...` | Runs once per matched entry; never if nothing matches |

`options` are SWR's, plus `clear` and `mutate`:

| Option | Default | Notes |
| :--- | :--- | :--- |
| `revalidate` | `true` | Boolean or `(data, key) => boolean`. The function only applies with `data` |
| `optimisticData` | — | A value or `(committed, displayed, key) => data` |
| `populateCache` | `true` | Boolean or `(result, current, key) => data` |
| `rollbackOnError` | `true` | As in SWR |
| `throwOnError` | `true` | As in SWR |
| `clear` | `false` | Clears before anything else |
| `mutate` | Global | The one from `useSWRConfig()`, when the app sets `<SWRConfig value={{ provider }}>` |

**The promise resolves** without `data`: when the refetch of mounted keys finishes, even if it fails (the error shows in `useSWR`). With `data`: once the data is written, without waiting for the refetch, as in SWR.

**It rejects** with the original error when the `data` promise or function fails, even if no key matched. The matched entries roll back. `throwOnError: false` turns this off.

### `resetCache(preservedIds?, options?)`

Clears every entry except those with the given ids. `{ revalidate: true }` refetches the mounted ones; `{ mutate }` targets a custom cache. It also clears keys that are not `SWRKey`, such as strings.

### `useCache(target)`

Reads cached data without fetching, and never interferes with another component's refetch. It re-renders when any matched entry changes, gets data or is cleared. `null` returns `undefined`.

A reader that mounts before the first fetch:
- with the whole key (`useCache(keys.me)`), re-renders as soon as the data arrives;
- with an `id` or partial `params`, finds the entries created in the same commit it renders in, as on first load and on a tenant switch. An entry created later, in a commit where the reader does not render, is found on its next render. SWR has no event for "a new entry appeared".

It does not read `SWRConfig`'s `fallback`, which is not in the cache.

### `extractSWRKey(cacheKey)`

Turns a key from `cache.keys()` back into an `SWRKey`, or `null` if it isn't one.

```ts
const { cache } = useSWRConfig();
const ids = [...cache.keys()].map((k) => extractSWRKey(k)?.id);
```

### Limitations

- **`useSWRInfinite`** keys are not reached. SWR itself skips them in `mutate(filter)`.
- **Entries written with `mutate(key, data)` before any `useSWR` on that key** are not reached by `mutateById`, `mutateByGroup`, or `useCache` with an `id` or partial `params`. SWR only records the original key once a `useSWR` uses it. `resetCache` clears them.
- **The whole key identifies the entry, `group` included.** `["a", "b"]` and `["b", "a"]` are different entries, so define keys in one place. Targets ignore `group`, so `mutateById` and `useCache` are not affected.

### Compatibility

- SWR 2.3.0 or later; React 18 and 19.
- ESM and CommonJS builds, about 1.6 kB gzipped.
- Next.js: use the functions in Client Components. Server Components may import types only: SWR does not export `mutate` there, so importing a function breaks the build.

## Demo

`examples/demo` is a two-company app where every button shows the call it ran and the cache entries it hit.

```bash
npm run demo:dev
```

See [examples/demo/README.md](examples/demo/README.md).

## Contributing

Contributions are welcome. Read the [Contributing Guide](CONTRIBUTING.md).

## License

MIT © [Pedro Barbosa](https://github.com/pedroab0)
