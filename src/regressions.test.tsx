import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import useSWR, { mutate, preload, SWRConfig, useSWRConfig } from "swr";
import useSWRInfinite from "swr/infinite";

import { mutateByGroup, mutateById, resetCache, useCache } from "./index";
import { wait } from "./testUtils/swr";

// On the global cache, with the default `dedupingInterval`: what an app sees.
const text = (id = "p") => screen.getByTestId(id).textContent;
const settle = (ms = 30) => act(() => wait(ms));

describe("review of 1.0.0", () => {
  afterEach(async () => {
    cleanup();
    await mutate(() => true, undefined, { revalidate: false });
  });

  it("empties a screen that mounted with cached data (CORE-1)", async () => {
    let toggle!: (open: boolean) => void;
    const Page = () => (
      <p data-testid="p">
        {String(useSWR({ id: "r1" }, async () => "ana").data)}
      </p>
    );
    const App = () => {
      const [open, setOpen] = useState(true);
      toggle = setOpen;
      return open ? <Page /> : null;
    };
    render(<App />);
    await waitFor(() => expect(text()).toBe("ana"));
    act(() => toggle(false));
    act(() => toggle(true));
    await settle(60);
    await act(() => resetCache());
    expect(text()).toBe("undefined");
  });

  it("empties useSWRInfinite (CORE-2)", async () => {
    const Page = () => {
      const { data } = useSWRInfinite(
        (page) => ({ id: "r2", params: { page } }),
        async () => "ana"
      );
      return <p data-testid="p">{String(data)}</p>;
    };
    render(<Page />);
    await waitFor(() => expect(text()).toBe("ana"));
    await act(() => resetCache());
    expect(text()).toBe("undefined");
  });

  it("empties and refetches useSWRInfinite under a provider, given its cache", async () => {
    let user = "ana";
    let config!: ReturnType<typeof useSWRConfig>;
    const Page = () => {
      config = useSWRConfig();
      const { data } = useSWRInfinite(
        (page) => ({ id: "r10", params: { page } }),
        async () => user
      );
      return <p data-testid="p">{String(data)}</p>;
    };
    render(
      <SWRConfig value={{ provider: () => new Map() }}>
        <Page />
      </SWRConfig>
    );
    await waitFor(() => expect(text()).toBe("ana"));
    const { cache, mutate: scoped } = config;
    await act(() => resetCache([], { cache, mutate: scoped }));
    expect(text()).toBe("undefined");
    user = "bob";
    await act(() =>
      resetCache([], { cache, mutate: scoped, revalidate: true })
    );
    await waitFor(() => expect(text()).toBe("bob"));
  });

  it("drops a preload (CORE-3)", async () => {
    let user = "ana";
    const fetcher = async () => user;
    preload({ id: "r3" }, fetcher);
    await wait(5);
    await resetCache();
    user = "bob";
    const Page = () => (
      <p data-testid="p">{String(useSWR({ id: "r3" }, fetcher).data)}</p>
    );
    render(<Page />);
    await settle();
    expect(text()).toBe("bob");
  });

  it("recovers an entry whose callback threw (CORE-4)", async () => {
    let gets = 0;
    const Page = () => {
      const { data } = useSWR({ id: "r4", group: "r4" }, async () => {
        gets += 1;
        await wait(gets === 1 ? 20 : 0);
        return { total: gets };
      });
      return <p data-testid="p">{JSON.stringify(data)}</p>;
    };
    render(<Page />);
    await act(async () => {
      await expect(
        mutateByGroup("r4", Promise.resolve(1), {
          optimisticData: (_: any, shown: any) => ({ total: shown.total + 1 }),
          populateCache: false,
        })
      ).rejects.toThrow(TypeError);
    });
    await settle(60);
    expect(text()).toContain("total");
  });

  it("fetches a cleared key that comes back within 2 seconds (CORE-5)", async () => {
    let setTenant!: (tenant: string) => void;
    const Page = () => {
      const [tenant, set] = useState("a");
      setTenant = set;
      const { data } = useSWR(
        { id: "r5", params: { tenant } },
        async () => tenant
      );
      return <p data-testid="p">{String(data)}</p>;
    };
    render(<Page />);
    await waitFor(() => expect(text()).toBe("a"));
    for (const tenant of ["b", "a"]) {
      await act(async () => {
        setTenant(tenant);
        await resetCache();
      });
      await settle();
      expect(text()).toBe(tenant);
    }
  });

  it("keeps the data when a promise resolves with undefined (CORE-6)", async () => {
    const Page = () => (
      <p data-testid="p">
        {String(useSWR({ id: "r6" }, async () => "list").data)}
      </p>
    );
    render(<Page />);
    await waitFor(() => expect(text()).toBe("list"));
    await act(() =>
      mutateById("r6", Promise.resolve(undefined), { revalidate: false })
    );
    expect(text()).toBe("list");
  });

  it("does not write after a later reset (CORE-9)", async () => {
    const Page = () => (
      <p data-testid="p">
        {String(useSWR({ id: "r7" }, async () => "a").data)}
      </p>
    );
    render(<Page />);
    await waitFor(() => expect(text()).toBe("a"));
    await act(async () => {
      const write = mutateById(
        "r7",
        wait(5).then(() => "a-saved"),
        {
          revalidate: false,
        }
      );
      await resetCache();
      await write;
    });
    expect(text()).toBe("undefined");
  });

  it("useCache finds an entry created after it mounted (HOOK-1)", async () => {
    const Header = () => <p data-testid="h">{String(useCache("r8"))}</p>;
    render(<Header />);
    const Page = () => (
      <p data-testid="p">
        {String(useSWR({ id: "r8" }, async () => "me").data)}
      </p>
    );
    render(<Page />);
    await waitFor(() => expect(text("h")).toBe("me"));
  });

  it("scans the cache once per batch of writes (PERF-C)", async () => {
    for (let i = 0; i < 300; i += 1) {
      await mutate({ id: "r9", params: { i } }, i, { revalidate: false });
    }
    let renders = 0;
    const Reader = () => {
      renders += 1;
      return <p data-testid="p">{String(useCache("r9"))}</p>;
    };
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(<Reader />);
    const before = renders;
    const keys = vi.spyOn(Map.prototype, "keys");
    await act(() => resetCache());
    const scans = keys.mock.calls.length;
    vi.restoreAllMocks();
    expect(renders).toBe(before);
    expect(scans).toBeLessThan(20);
  });
});
