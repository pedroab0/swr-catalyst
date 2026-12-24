# swr-catalyst

<div align="center">

**Refresh, update and read SWR data from anywhere in your app.**

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Bundle Size](https://deno.bundlejs.com/badge?q=swr-catalyst&config=%7B%22esbuild%22%3A%7B%22external%22%3A%5B%22react%22%2C%22swr%22%5D%7D%7D)](https://bundlejs.com/?q=swr-catalyst&config=%7B%22esbuild%22%3A%7B%22external%22%3A%5B%22react%22%2C%22swr%22%5D%7D%7D)
[![npm version](https://img.shields.io/npm/v/swr-catalyst?color=115%252C197%252C52)](https://www.npmjs.com/package/swr-catalyst)
[![npm downloads](https://img.shields.io/npm/dy/swr-catalyst)](https://www.npmjs.com/package/swr-catalyst)
[![CI](https://github.com/pedroab0/swr-catalyst/actions/workflows/ci.yml/badge.svg)](https://github.com/pedroab0/swr-catalyst/actions/workflows/ci.yml)
[![codecov](https://codecov.io/github/pedroab0/swr-catalyst/graph/badge.svg?token=IL8XFDVYHU)](https://codecov.io/github/pedroab0/swr-catalyst)
[![CodeScene Average Code Health](https://codescene.io/projects/73545/status-badges/average-code-health)](https://codescene.io/projects/73545)

[Live demo](https://swr-catalyst-demo.vercel.app/) • [Why](#why) • [Installation](#installation) • [Keys and targets](#keys-and-targets) • [Optimistic updates](#one-write-many-places) • [Tenants](#multi-tenant-and-permissions) • [API](#api) • [Recipes](https://github.com/pedroab0/swr-catalyst/blob/main/docs/recipes.md)

</div>

> **Upgrading from 0.4?** The mutation hooks are gone. See the [migration guide](https://github.com/pedroab0/swr-catalyst/blob/main/docs/migration-1.0.md).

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

// In a component. The fetcher receives the whole key
const { data } = useSWR(keys.members(companyId), (key) => api.members(key.params));

// In any other component: read only, never fetches
const me = useCache<User>(keys.me);

// Anywhere, even outside React
await mutateByGroup("members");
```

A global `fetcher` that expects a URL string receives the key object instead: [adapt it in one line](https://github.com/pedroab0/swr-catalyst/blob/main/docs/recipes.md#adopt-it-in-an-existing-app). Existing string and array keys keep working, but only `resetCache` reaches them.

### When not to use it

SWR alone covers part of this:

| You need to | Without swr-catalyst |
| :--- | :--- |
| Refresh data next to its `useSWR` | The bound `mutate` that `useSWR` returns |
| Refresh several keys | `mutate((key: any) => key?.group === "members")` |
| Clear the whole cache | `unload()`, from SWR 2.5.0 |

swr-catalyst adds what is left: optimistic updates that know which key they are changing, partial matching of `params`, clearing everything except some ids, and reading data by `id`. It is also harder to misuse: in SWR, `mutate(filter, undefined)` clears the data.

Not using SWR yet? TanStack Query has invalidation by key prefix built in (`invalidateQueries`).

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

```bash
npx swr-catalyst@latest add     # menu, everything selected
npx swr-catalyst@latest update  # replaces only files you didn't edit
```

Options, requirements and how updates work: [Copied code](https://github.com/pedroab0/swr-catalyst/blob/main/docs/copied-code.md).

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
| A whole key, such as `keys.invoice(2)` | The entries with that `id` and at least those `params`; `group` is ignored |

Plain objects in `params` match by part, at any depth. Anything else (plain values, arrays, dates) must be equal, compared the way SWR compares keys. `params: {}` matches every entry of the `id`, like the string. To leave out entries that have an extra field, pass it as `undefined`: `{ invoiceId: 2, locale: undefined }`.

```ts
// Write the saved invoice to its own entries, then refresh the list
await mutateById(
  { id: "invoice", params: { invoiceId: 2 } },
  api.saveInvoice(2, changes)
);
await mutateById("invoices");
```

> **Writing one value to many entries.** A value or a promise is written to **every** matched entry. Writing invoice 2 to the entry of invoice 1 is the likeliest mistake with targets, so in development a warning appears when the same value is written to more than one entry. Narrow the target, or pass a function, which runs once per entry.

`useCache` returns the data of the **only** matching entry with data. With more than one, it returns `undefined`, and warns in development, instead of picking one: add fields to `params` to tell them apart.

## One write, many places

The main case: add a member, update the list and the counter at once, with one request. If it fails, both roll back and the error is thrown.

```ts
await mutateByGroup("members", api.addMember(member), {
  optimisticData: (_, shown, key) =>
    shown && // undefined in entries without data, such as the old tenant's
    (key.id === "members"
      ? [...shown, member]
      : { total: shown.total + 1 }),
  populateCache: false,
});
```

Callbacks receive the key as their last argument, because one group holds data of different shapes. `populateCache: false` keeps the API response (one member) out of the cache; the refetch brings the real data.

> **Pass the promise, not a function.** `api.addMember(member)` sends one request. `() => api.addMember(member)` runs once per matched entry: three POSTs with three entries, none with zero.

Errors are not wrapped: `try/catch` around the call gets the one your API threw. For `isMutating` and `error` as state, [use `useSWRMutation`](https://github.com/pedroab0/swr-catalyst/blob/main/docs/recipes.md#with-useswrmutation).

## Refresh or clear

| Call | Current data | Refetch |
| :--- | :--- | :--- |
| `mutateById("members")` | Kept, even if the refetch fails | Yes |
| `mutateById("members", undefined, { clear: true })` | Cleared | Yes |
| `mutateById("members", undefined, { clear: true, revalidate: false })` | Cleared | No |
| `mutateById("members", list)` | Replaced | Yes |
| `mutateById("members", list, { revalidate: false })` | Replaced | No |
| `mutateByGroup("billing")` | Kept; a key matches if any of its groups does | Yes |
| `resetCache()` | Every entry cleared | No |
| `resetCache(["me"], { revalidate: true })` | Every entry but `me` cleared | Yes, but `me` |

Unlike SWR, `undefined` never clears, not even when a promise or function returns it: use `clear: true`. Clear when the old data must not be seen, such as data from another tenant: read [what `resetCache` does not clear](#what-resetcache-does-not-clear) first.

**Unmounted keys don't fetch right away.** When their screen comes back:

| | Without `clear` | With `clear` |
| :--- | :--- | :--- |
| `useSWR` | Shows the old data, then the new | Empty, then the new |
| `useSWRImmutable` | Keeps the old data | Empty, then the new |

Exception: after `clear: true` with `revalidate: false`, an entry that comes back within 2 seconds of its last request (`dedupingInterval`) stays empty until the next focus. `resetCache` doesn't have this limit.

## Multi-tenant and permissions

- **Put the tenant in `params`.** Each tenant gets its own entries, and the fetcher reads it from the key.
- **Update the session before `resetCache`.** The refetch uses the session in effect when it runs.
- **Clear in the same handler that changes the tenant.** The new keys then fetch on their own, and `resetCache(["me"])` only empties the old tenant's entries. If the keys already changed, such as after an `await`, pass `revalidate: true`. The new key may then be fetched twice, which is acceptable: without it, the response in flight would be discarded and the screen would stay empty.
- **Call `resetCache` when the role changes too**, even without a tenant switch. The keys stay the same, so pass `revalidate: true`. Preserve `me` only if it does not hold the role.
- **On logout, load the login page with a full page load.** `resetCache()` empties the cache and fetches nothing, but [can't reach everything](#what-resetcache-does-not-clear).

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

async function logout() {
  await api.logout();
  location.assign("/login"); // not router.push: a page load drops everything in memory
}
```

### What `resetCache` does not clear

`resetCache` empties the cache, `useSWRInfinite` and `useSWRSubscription` included, and drops `preload()` responses not used yet. Old data can still be seen in:

| Where | What to do |
| :--- | :--- |
| `SWRConfig`'s `fallback`, and data you copied to React state | Reload the page |
| Any cache under `<SWRConfig value={{ provider }}>` | [Pass `mutate` and `cache`](https://github.com/pedroab0/swr-catalyst/blob/main/docs/recipes.md#custom-cache-provider) |
| Before SWR 2.5: `useSWR` with `keepPreviousData` | Remount it with a React `key` |
| Before SWR 2.5: `useSWRInfinite` with a page still loading | Put the tenant and the user in its key |

A full page load clears all of them, unless your provider saves the cache, such as in `localStorage`: clear that storage too.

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
| `mutate` | Global | **Required** with `<SWRConfig value={{ provider }}>`: the one from `useSWRConfig()`. Without it, the call changes nothing, and a warning appears in development if the global cache is empty |

**The promise resolves** without `data`: when the refetch of mounted keys finishes, even if it fails (the error shows in `useSWR`). With `data`: once the data is written, without waiting for the refetch, as in SWR.

**It rejects** with the original error when the `data` promise or function fails, even if no key matched. If the promise fails, every matched entry goes back to its data from before the optimistic update. With an async function, only the entry that failed does: the others are still written, even after the rejection. `throwOnError: false` turns the rejection off.

### `resetCache(preservedIds?, options?)`

Clears every entry except those with the given ids. `{ revalidate: true }` refetches the mounted ones; `{ mutate, cache }`, both from `useSWRConfig()`, are required with a custom cache provider: without `cache`, `useSWRInfinite` and `useSWRSubscription` are not cleared. It also clears keys that are not `SWRKey`, such as strings. See [what it does not clear](#what-resetcache-does-not-clear).

### `useCache(target)`

Reads cached data without fetching, and never interferes with another component's refetch. It re-renders when any matched entry appears, changes, gets data or is cleared, even if the entry is created after the reader mounts. `null` returns `undefined`.

It does not read `SWRConfig`'s `fallback`, which is not in the cache.

### `extractSWRKey(cacheKey)`

Turns a key from `cache.keys()` back into an `SWRKey`, or `null` if it isn't one.

```ts
const { cache } = useSWRConfig();
const ids = [...cache.keys()].map((k) => extractSWRKey(k)?.id);
```

### Limitations

- **`useSWRInfinite` and `useSWRSubscription`** results are cleared by `resetCache`, but not refreshed or updated by `mutateById` and `mutateByGroup`. SWR itself skips them in `mutate(filter)`. The pages of an infinite list are separate entries that do match: writing to them does not change the list, and `useCache` may return a single page. [What to do instead](https://github.com/pedroab0/swr-catalyst/blob/main/docs/recipes.md#infinite-lists).
- **Entries written with `mutate(key, data)` before any `useSWR` on that key** are not reached by `mutateById` and `mutateByGroup`. SWR only records the original key once a `useSWR` uses it. `useCache` and `resetCache` do reach them.
- **The whole key identifies the entry, `group` included.** `["a", "b"]` and `["b", "a"]` are different entries, so define keys in one place. Targets ignore `group`, so `mutateById` and `useCache` are not affected.

### Compatibility

- SWR 2.3.0 or later; React 18 and 19.
- ESM and CommonJS builds, about 2.1 kB gzipped (2.3 kB for CommonJS).
- Next.js: import the functions only in Client Components; in a Server Component they break the build. Types and keys work in both. [Example](https://github.com/pedroab0/swr-catalyst/blob/main/docs/recipes.md#nextjs-app-router).
- TypeScript 5.0 or later.
- React Native 0.79 to 0.88: `resetCache` does not reach `useSWRInfinite` or `preload()`, because Metro bundles two copies of SWR.

## Demo

**[Try it online](https://swr-catalyst-demo.vercel.app/).** `examples/demo` is a two-company app where every button shows the call it ran and the cache entries it hit. To run it from a clone:

```bash
npm run demo:dev
```

See [examples/demo/README.md](https://github.com/pedroab0/swr-catalyst/blob/main/examples/demo/README.md).

## Contributing

Contributions are welcome. Read the [Contributing Guide](https://github.com/pedroab0/swr-catalyst/blob/main/CONTRIBUTING.md) and the [changelog](https://github.com/pedroab0/swr-catalyst/blob/main/CHANGELOG.md).

## License

MIT © [Pedro Barbosa](https://github.com/pedroab0)
