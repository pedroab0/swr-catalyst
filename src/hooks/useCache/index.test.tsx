import { act, render, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { useState } from "react";
import type { ScopedMutator } from "swr";
import useSWR, { unstable_serialize, useSWRConfig } from "swr";
import type { MockInstance } from "vitest";

import type { CacheTarget, SWRKey } from "../../types";

import { mutateById } from "../../utils/mutateById";
import { resetCache } from "../../utils/resetCache";

import { createSWRWrapper, renderHookWithSWR, wait } from "../../testUtils/swr";
import { useCache } from "./index";

const members: SWRKey<{ tenant: string }> = {
  group: ["members", "billing"],
  id: "members",
  params: { tenant: "t1" },
};

/** Renders the children in one isolated cache and exposes its mutate. */
function mount(children: ReactNode) {
  const Wrapper = createSWRWrapper();
  const handle: { mutate?: ScopedMutator } = {};
  const Mutate = () => {
    handle.mutate = useSWRConfig().mutate;
    return null;
  };
  const view = render(
    <Wrapper>
      <Mutate />
      {children}
    </Wrapper>
  );
  return { ...view, mutate: () => handle.mutate as ScopedMutator };
}

function Reader({
  target,
  out,
}: {
  target: CacheTarget | null;
  out: unknown[];
}) {
  out.push(useCache(target));
  return null;
}

function Fetcher({ swrKey, value }: { swrKey: SWRKey; value: () => unknown }) {
  useSWR(swrKey, async () => {
    await wait(5);
    return value();
  });
  return null;
}

describe("useCache", () => {
  let warn: MockInstance<typeof console.warn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("by full key, mounted before the fetcher: follows load, refetch and clear without blocking the refetch", async () => {
    const out: unknown[] = [];
    const otherTenant: unknown[] = [];
    let gets = 0;
    const view = mount(
      <>
        <Reader
          out={out}
          target={{ ...members, group: ["billing", "members"] } as CacheTarget}
        />
        <Reader
          out={otherTenant}
          target={{ ...members, params: { tenant: "t2" } } as CacheTarget}
        />
        <Fetcher swrKey={members} value={() => `v${++gets}`} />
      </>
    );
    await act(() => wait());
    expect(out.at(-1)).toBe("v1");

    await act(() =>
      mutateById("members", undefined, { mutate: view.mutate() })
    );
    expect(out.at(-1)).toBe("v2");

    await act(() => resetCache([], { mutate: view.mutate() }));
    expect(out.at(-1)).toBeUndefined();
    expect(new Set(otherTenant)).toEqual(new Set([undefined]));
  });

  it.each<[string, CacheTarget]>([
    ["id", "members"],
    ["partial params", { id: "members", params: { tenant: "t1" } }],
    ["full key", members as CacheTarget],
  ])(
    "reads by %s, mounted in the same commit as the fetcher",
    async (_name, target) => {
      const out: unknown[] = [];
      mount(
        <>
          <Reader out={out} target={target} />
          <Fetcher swrKey={members} value={() => "list"} />
        </>
      );
      await act(() => wait());
      expect(out.at(-1)).toBe("list");
    }
  );

  it("same id with different params: undefined and a warning without params, the right entry with them", async () => {
    const byId: unknown[] = [];
    const byParams: unknown[] = [];
    const view = mount(
      <>
        <Fetcher
          swrKey={{ id: "invoice", params: { invoiceId: 1 } }}
          value={() => "one"}
        />
        <Fetcher
          swrKey={{ id: "invoice", params: { invoiceId: 2 } }}
          value={() => "two"}
        />
        <Reader out={byId} target="invoice" />
        <Reader
          out={byParams}
          target={{ id: "invoice", params: { invoiceId: 2 } }}
        />
      </>
    );
    await act(() => wait());
    expect(byId.at(-1)).toBeUndefined();
    expect(byParams.at(-1)).toBe("two");
    expect(warn).toHaveBeenCalledWith(
      'swr-catalyst: useCache found 2 entries with data for "invoice". Add params to pick one.'
    );

    warn.mockClear();
    vi.stubEnv("NODE_ENV", "production");
    await act(() =>
      view.mutate()({ id: "invoice", params: { invoiceId: 2 } }, "two again", {
        revalidate: false,
      })
    );
    expect(byParams.at(-1)).toBe("two again");
    expect(warn).not.toHaveBeenCalled();
  });

  it("by id after a tenant switch: the emptied old entry does not count", async () => {
    const out: unknown[] = [];
    let switchTenant!: (tenant: string) => void;
    const App = () => {
      const [tenant, setTenant] = useState("A");
      switchTenant = setTenant;
      return (
        <>
          <Reader out={out} target="members" />
          <Fetcher
            swrKey={{ id: "members", params: { tenant } }}
            value={() => `list-${tenant}`}
          />
        </>
      );
    };
    const view = mount(<App />);
    await act(() => wait());
    expect(out.at(-1)).toBe("list-A");

    await act(async () => {
      await resetCache([], { mutate: view.mutate() });
      switchTenant("B");
    });
    await act(() => wait());
    expect(out.at(-1)).toBe("list-B");
    expect(warn).not.toHaveBeenCalled();
  });

  it("by id, mounted before an entry created in a later commit: finds it on its next render (documented limit)", async () => {
    let showFetcher!: () => void;
    let rerenderReader!: () => void;
    const out: unknown[] = [];
    const ReaderHost = () => {
      const [, setCount] = useState(0);
      rerenderReader = () => setCount((count) => count + 1);
      return <Reader out={out} target="members" />;
    };
    const FetcherHost = () => {
      const [on, setOn] = useState(false);
      showFetcher = () => setOn(true);
      return on ? <Fetcher swrKey={members} value={() => "list"} /> : null;
    };
    mount(
      <>
        <ReaderHost />
        <FetcherHost />
      </>
    );
    await act(async () => showFetcher());
    await act(() => wait());
    expect(out.at(-1)).toBeUndefined();

    await act(async () => rerenderReader());
    expect(out.at(-1)).toBe("list");
  });

  it("follows key changes and null", async () => {
    const key = { id: "plain", params: 1 };
    const { result, rerender } = renderHookWithSWR(
      ({ target }: { target: CacheTarget | null }) => ({
        data: useCache(target),
        mutate: useSWRConfig().mutate,
      }),
      { initialProps: { target: null as CacheTarget | null } }
    );
    expect(result.current.data).toBeUndefined();

    await act(async () => {
      await result.current.mutate(key, "p", false);
    });
    rerender({ target: key });
    expect(result.current.data).toBe("p");

    await act(async () => {
      await result.current.mutate(key, "q", false);
    });
    expect(result.current.data).toBe("q");

    rerender({ target: null });
    expect(result.current.data).toBeUndefined();
  });

  // SWR keeps each key's first server snapshot in a module-level map, so each case has its own key.
  it.each<[string, SWRKey, CacheTarget]>([
    [
      "full key",
      { id: "hydrated-full", params: 1 },
      { id: "hydrated-full", params: 1 },
    ],
    ["id", { id: "hydrated-id", params: 1 }, "hydrated-id"],
  ])(
    "hydrates by %s an entry filled on the client first",
    async (_name, key, target) => {
      // Only a mounted useSWR stores the original key that lookups by id need.
      const { unmount } = renderHook(() => useSWR(key, () => "v"));
      await act(() => wait());
      unmount();

      const onRecoverableError = vi.fn();
      const { result } = renderHook(() => useCache(target), {
        hydrate: true,
        onRecoverableError,
      });
      expect(result.current).toBe("v");
      expect(onRecoverableError).not.toHaveBeenCalled();
    }
  );

  it("skips useSWRInfinite and subscription entries with the same id", () => {
    const wrapper = createSWRWrapper();
    const { cache } = renderHook(() => useSWRConfig(), { wrapper }).result
      .current;
    const key = { id: "members" };
    const hash = unstable_serialize(key);
    cache.set(hash, { _k: key, data: "list" } as never);
    cache.set(`$inf$${hash}`, { _k: key, data: ["page"] } as never);
    cache.set(`$sub$${hash}`, { _k: key, data: "live" } as never);

    const { result } = renderHook(() => useCache("members"), { wrapper });

    expect(result.current).toBe("list");
    expect(warn).not.toHaveBeenCalled();
  });

  it("renders fast with 1,000 cache entries", () => {
    const wrapper = createSWRWrapper();
    const { cache } = renderHook(() => useSWRConfig(), { wrapper }).result
      .current;
    for (let index = 0; index < 1000; index += 1) {
      const key = { id: `entry-${index}`, params: { index } };
      cache.set(unstable_serialize(key), { _k: key, data: index } as never);
    }

    const started = performance.now();
    const { result } = renderHook(
      () => useCache({ id: "entry-999", params: { index: 999 } }),
      { wrapper }
    );
    const elapsed = performance.now() - started;

    console.info(`useCache with 1,000 entries: ${elapsed.toFixed(1)} ms`);
    expect(result.current).toBe(999);
    expect(elapsed).toBeLessThan(100);
  });
});
