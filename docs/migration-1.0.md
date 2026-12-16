# Migrating from 0.4 to 1.0

1.0 keeps only what SWR doesn't already do: refreshing, updating and reading the cache by `id` and group. The mutation hooks and the wrappers around SWR are gone.

`^0.4.x` ranges don't install 1.0 on their own.

## Keys: `data` becomes `params`

```ts
// 0.4
{ id: "members", group: "members", data: companyId }
// 1.0
{ id: "members", group: "members", params: companyId }
```

The fetcher receives the whole key and reads `key.params`. Without arguments, leave `params` out: `data: null` becomes nothing.

Search for `data:` in your key definitions and rename it. A key you miss still works by `id`, by group and in the fetcher, so nothing fails: only targets with `params` won't match it. `tsc` only points at keys typed as `SWRKey`.

`key.group` can now be a list (`string | string[]`). Code that reads it as a string must handle both.

## Changed calls

| 0.4 | 1.0 |
| :--- | :--- |
| `mutateById(id)` | The same |
| No way to reach one entry among several with the same `id` | `mutateById({ id, params: { field } })` |
| `mutateById(id, data)` | `mutateById(id, data, { revalidate: false })`: it now revalidates by default |
| `mutateById(id, data, opts, mutate)` | `mutateById(id, data, { ...opts, mutate })` |
| `mutateById(id, undefined, { revalidate: false })` | `mutateById(id, undefined, { clear: true, revalidate: false })` |
| `resetCache(ids, mutate, { revalidate: true })` | `resetCache(ids, { mutate, revalidate: true })` |
| `resetCache(null)` | `resetCache()` |
| `swrMutate(mutate, key, data, opts)` | `mutate(key, data, opts)`; without data, `mutate(key)` |
| `swrGetCache(cache, key)?.data` | `useCache("id")` or `useCache(key)` in components; `cache.get(unstable_serialize(key))?.data` elsewhere |
| `useStableKey(key)` | Remove it: SWR serializes the key |
| `to(promise)` | `try/catch` |
| `MutationError` | The original error from your API |
| `useSWRCreate`, `useSWRUpdate`, `useSWRDelete` | See below |

`mutateByGroup` changes the same way as `mutateById`.

## Replacing the mutation hooks

Without an optimistic update, use SWR's `useSWRMutation` and refresh other screens in `onSuccess`:

```ts
import useSWRMutation from "swr/mutation";
import { mutateByGroup } from "swr-catalyst";

const { trigger, isMutating, error } = useSWRMutation(
  keys.todos(tenantId),
  (_key, { arg }: { arg: TodoInput }) => api.create(arg),
  { onSuccess: () => mutateByGroup("dashboard") }
);
```

With an optimistic update, pass the request as a promise:

```ts
await mutateById<Todo[], void>("todos", api.remove(id), {
  optimisticData: (_, shown) => (shown ?? []).filter((t) => t.id !== id),
  populateCache: false,
});
```

Pass the promise (`api.remove(id)`), not a function (`() => api.remove(id)`): a function runs once per matched entry, so it would send one request per entry, or none if nothing matches.

> **Overlapping `trigger` calls.** In `useSWRMutation`, if two `trigger` calls of the same hook overlap and the first fails, its error is dropped and its promise resolves with `undefined`. In lists, use one hook per item, or the `mutateById` form above, which always throws.

## Errors

`MutationError` is gone. Errors reach you as your API threw them, with their `status` and type intact:

```ts
// 0.4
const [, error] = await to(createTodo(input));
if (isMutationError(error) && error.isValidationError()) showErrors();

// 1.0
try {
  await mutateById("todos", api.create(input));
} catch (error) {
  if (error instanceof ApiError && error.status === 422) showErrors();
}
```

## Build

The UMD build is replaced by CommonJS. `import` and `require` both work, and so does `require("swr-catalyst/package.json")`.

The minimum SWR version is now 2.3.0.
