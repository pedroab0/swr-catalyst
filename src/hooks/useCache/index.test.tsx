import { act, render, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { startTransition, useState } from "react";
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

  it.each<[string, CacheTarget]>([
    ["id", "members"],
    ["partial params", { id: "members", params: { tenant: "t1" } }],
    [
      "full key with another group order",
      { ...members, group: ["billing", "members"] } as CacheTarget,
    ],
  ])(
    "by %s, follows an entry created in a later commit, outside the reader",
    async (_name, target) => {
      let login!: () => void;
      const out: unknown[] = [];
      const Page = () => {
        const [on, setOn] = useState(false);
        login = () => setOn(true);
        useSWR(on ? members : null, () => "list");
        return null;
      };
      mount(
        <>
          <Reader out={out} target={target} />
          <Page />
        </>
      );
      await act(async () => login());
      await act(() => wait());
      expect(out.at(-1)).toBe("list");
    }
  );

  it("by id, a second entry created later makes it ambiguous instead of keeping the old data", async () => {
    let next!: () => void;
    const out: unknown[] = [];
    const Page = () => {
      const [tenant, setTenant] = useState("A");
      next = () => startTransition(() => setTenant("B"));
      return (
        <Fetcher
          swrKey={{ id: "company", params: { tenant } }}
          value={() => tenant}
        />
      );
    };
    mount(
      <>
        <Reader out={out} target="company" />
        <Page />
      </>
    );
    await act(() => wait());
    expect(out.at(-1)).toBe("A");
    await act(async () => next());
    await act(() => wait());
    expect(out.at(-1)).toBeUndefined();
  });

  it("a whole key picks its own entry among the ones with more params", async () => {
    const out: unknown[] = [];
    const plain = { id: "list", params: { page: 1 } };
    mount(
      <>
        <Fetcher swrKey={plain} value={() => "plain"} />
        <Fetcher
          swrKey={{ id: "list", params: { page: 1, q: "x" } }}
          value={() => "filtered"}
        />
        <Reader out={out} target={plain} />
      </>
    );
    await act(() => wait());
    expect(out.at(-1)).toBe("plain");
    expect(warn).not.toHaveBeenCalled();
  });

  it("by id, finds an entry written before any useSWR", async () => {
    const out: unknown[] = [];
    const view = mount(<Reader out={out} target="members" />);
    await act(async () => {
      await view.mutate()(members, "list", false);
    });
    expect(out.at(-1)).toBe("list");
  });

  it("does not loop next to a key that changes on every render", async () => {
    let renders = 0;
    const Unstable = () => {
      renders += 1;
      if (renders > 50) {
        throw new Error("render loop");
      }
      useCache("unstable");
      useSWR({ id: "unstable", params: { renders } }, null);
      return null;
    };
    mount(<Unstable />);
    await act(() => wait());
    expect(renders).toBeLessThan(5);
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
