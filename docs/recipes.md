# Recipes

- [Adopt it in an existing app](#adopt-it-in-an-existing-app)
- [Typed keys](#typed-keys)
- [With `useSWRMutation`](#with-useswrmutation)
- [Infinite lists](#infinite-lists)
- [Custom cache provider](#custom-cache-provider)
- [Next.js App Router](#nextjs-app-router)
- [Testing your components](#testing-your-components)
- [My key is not reached](#my-key-is-not-reached)

## Adopt it in an existing app

You can move one key at a time: string and array keys keep working next to the new ones.

The fetcher receives the whole key. If your global fetcher expects a URL, keep the URL in `params` and read it from there:

```tsx
import { SWRConfig } from "swr";
import type { SWRKey } from "swr-catalyst";

type UrlKey = string | NonNullable<SWRKey<string>>;

const fetcher = (key: UrlKey) => fetchJson(typeof key === "string" ? key : key.params);

<SWRConfig value={{ fetcher }}>{children}</SWRConfig>;
```

```ts
useSWR("/api/plans"); // still works
useSWR({ id: "members", group: "members", params: "/api/members" });
```

Without this change, `fetch` receives the object and requests `/[object Object]`.

## Typed keys

Keep every key in one file. `SWRKey<T>` makes `params` required and types it in the fetcher:

```ts
import type { SWRKey } from "swr-catalyst";

type Key<T = never> = NonNullable<SWRKey<T>>;

export const keys = {
  me: { id: "me" } satisfies Key,
  members: (companyId: string): Key<{ companyId: string }> => ({
    id: "members",
    group: ["members", "billing"],
    params: { companyId },
  }),
};
```

Add the type of the data, `SWRKey<Params, Data>`, and `useCache(keys.members(companyId))` returns it without `useCache<Member[]>`.

An `id` passed as a string is not checked: `mutateById("member")` compiles and matches nothing. Pass a key to avoid typos in code that has the arguments, such as `mutateById(keys.members(companyId))`.

## With `useSWRMutation`

Use it when a form needs `isMutating` and `error`. It updates and refetches its own key; refresh the others in `onSuccess`:

```tsx
import useSWRMutation from "swr/mutation";
import { mutateByGroup } from "swr-catalyst";

const { trigger, isMutating, error } = useSWRMutation(
  keys.members(companyId),
  (_key, { arg }: { arg: Member }) => api.addMember(arg),
  { onSuccess: () => mutateByGroup("billing") }
);

await trigger(member, {
  optimisticData: (list?: Member[]) => [...(list ?? []), member],
});
```

Here only the list is optimistic. To change several keys at once, use [`mutateByGroup` with a promise](https://github.com/pedroab0/swr-catalyst#one-write-many-places).

## Infinite lists

`resetCache` clears `useSWRInfinite`. `mutateById` and `mutateByGroup` don't refresh it: use SWR's own serializer for each list:

```ts
import { mutate } from "swr";
import { unstable_serialize } from "swr/infinite";

const feedKey = (companyId: string) => (page: number) => ({
  id: "feed",
  params: { companyId, page },
});

// Refresh every loaded page
await mutate(unstable_serialize(feedKey(companyId)));
```

With the tenant and the user in the key, a switch shows a new list and never the old one.

## Custom cache provider

With `<SWRConfig value={{ provider }}>`, SWR's global `mutate` points to another cache. The functions then change nothing, and a warning appears in development if the global cache is empty. Pass the `mutate` from `useSWRConfig()` to every call, and also its `cache` to `resetCache`, or do it once in a hook:

```ts
import { useSWRConfig } from "swr";
import { mutateByGroup, resetCache } from "swr-catalyst";

export function useAppCache() {
  const { cache, mutate } = useSWRConfig();
  return {
    refresh: (groups: string | string[]) => mutateByGroup(groups, undefined, { mutate }),
    reset: (keep?: string | string[]) => resetCache(keep, { cache, mutate }),
  };
}
```

`useCache` finds the right cache on its own.

## Next.js App Router

Keep keys in a file of their own, without `"use client"` and without importing the functions, so both sides can use them. Import the functions only in Client Components.

```tsx
// app/user.tsx
"use client";
import useSWR, { SWRConfig, unstable_serialize } from "swr";
import { mutateById } from "swr-catalyst";
import { keys } from "./keys";

export function UserPanel({ me }: { me: User }) {
  return (
    <SWRConfig value={{ fallback: { [unstable_serialize(keys.me)]: me } }}>
      <UserName />
      <button onClick={() => mutateById("me")}>Refresh</button>
    </SWRConfig>
  );
}

function UserName() {
  const { data } = useSWR(keys.me, () => api.me());
  return <p>{data?.name}</p>;
}
```

```tsx
// app/page.tsx, a Server Component
import { UserPanel } from "./user";

export default async function Page() {
  return <UserPanel me={await getMe()} />;
}
```

`useCache` does not read `fallback`, so it returns `undefined` in the server HTML. Use `useSWR` for data that must be there.

## Testing your components

Use the real SWR and clear its cache between tests:

```ts
import { mutate, unload } from "swr";
import { afterEach } from "vitest";

afterEach(() => {
  unload({ revalidate: false }); // SWR 2.5.0 or later
  // Before: mutate(() => true, undefined, { revalidate: false })
});
```

SWR's documentation suggests a new `provider` per test. With it, `mutateById`, `mutateByGroup` and `resetCache` do nothing unless your code passes `mutate` (and `cache` to `resetCache`): see [Custom cache provider](#custom-cache-provider).

## My key is not reached

Check, in this order:

1. **Is there a custom `provider`?** [Pass `mutate`](#custom-cache-provider).
2. **Is it `useSWRInfinite` or `useSWRSubscription`?** Only `resetCache` [reaches them](#infinite-lists).
3. **Does the key have the right shape?** `id` must be a string at the top level: `{ id: "members" }`. Only `resetCache` reaches strings and arrays such as `["members", 1]`.
4. **Did you call `unload()`?** Screens that stayed mounted are not reached until they mount again.
5. **Do the values match exactly?** `"2"` is not `2`, and `"Members"` is not `"members"`.
6. **Is the argument in `params`?** A key that still uses `data`, from 0.4, matches by `id` but not by `params`.
7. **Has a `useSWR` used the key?** `mutateById` and `mutateByGroup` don't find data written with `mutate(key, data)` alone, and nothing finds `fallback`.
8. **Is it unmounted?** Then it fetches when its screen comes back, not right away. With `useSWRImmutable`, pass `clear: true`.

To see what is in the cache, list it in a component:

```ts
const { cache } = useSWRConfig();
console.table([...cache.keys()].map((key) => extractSWRKey(key) ?? { id: key }));
```

If `useCache` returns `undefined`, there may be more than one entry with data: add `params`. It warns in development.
