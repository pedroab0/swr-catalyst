import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { ScopedMutator } from "swr";
import useSWR, { useSWRConfig } from "swr";
import useSWRImmutable from "swr/immutable";

import type { MutateCacheOptions, SWRKey } from "../../types";

import { renderHookWithSWR, wait } from "../../testUtils/swr";
import { mutateByGroup } from "../mutateByGroup";
import { mutateById } from "../mutateById";

// mutateMatching is internal: its behavior is tested through both public functions.

const members: SWRKey<string> = {
  group: ["members", "billing"],
  id: "members",
  params: "t1",
};
const plain: SWRKey<string> = { id: "plain", params: "t1" };

const load = async (count: number) => {
  await wait(10);
  return count;
};

/** One mounted key whose fetcher returns how many times it ran. */
function setup(
  fetcher: (count: number) => Promise<unknown> = load,
  key: SWRKey = members
) {
  const frames: unknown[] = [];
  let gets = 0;
  const { result } = renderHookWithSWR(() => {
    const { data, error, isLoading } = useSWR(key, () => fetcher(++gets));
    frames.push(data);
    return { data, error, isLoading, mutate: useSWRConfig().mutate };
  });
  return { frames, gets: () => gets, result };
}

describe("without data", () => {
  it.each([
    ["an id", (o: MutateCacheOptions) => mutateById("members", undefined, o)],
    [
      "ids",
      (o: MutateCacheOptions) => mutateById(["x", "members"], undefined, o),
    ],
    [
      "the first group",
      (o: MutateCacheOptions) => mutateByGroup("members", undefined, o),
    ],
    [
      "the second group",
      (o: MutateCacheOptions) => mutateByGroup(["z", "billing"], undefined, o),
    ],
  ])(
    "by %s: keeps data while refetching, or clears it first",
    async (_name, run) => {
      const s = setup();
      await waitFor(() => expect(s.result.current.data).toBe(1));

      s.frames.length = 0;
      await act(() => run({ mutate: s.result.current.mutate }));
      expect(s.result.current.data).toBe(2);
      expect(s.frames).not.toContain(undefined);

      // React 18 batches renders inside one act: start in one, check, then wait in another.
      let pending: Promise<void> | undefined;
      await act(async () => {
        pending = run({ clear: true, mutate: s.result.current.mutate });
        await wait(2);
      });
      expect(s.result.current.data).toBeUndefined();
      expect(s.result.current.isLoading).toBe(true);
      await act(() => pending);
      expect(s.result.current.data).toBe(3);
      expect(s.gets()).toBe(3);
    }
  );

  it("does not touch other keys, keys without groups or plain string keys", async () => {
    let gets = 0;
    const { result } = renderHookWithSWR(() => ({
      mutate: useSWRConfig().mutate,
      plain: useSWR(plain, async () => ++gets).data,
      text: useSWR("members", async () => ++gets).data,
    }));
    await waitFor(() => expect(gets).toBe(2));

    const { mutate } = result.current;
    await act(async () => {
      await mutateByGroup("members", undefined, { mutate });
      await mutateById("members", undefined, { clear: true, mutate });
      await mutateById("members", "new", { mutate });
    });
    expect(result.current).toMatchObject({ plain: 1, text: 2 });
    expect(gets).toBe(2);
  });

  it("failed refetch keeps the data without clear and leaves it empty with clear", async () => {
    const s = setup(async (count) => {
      if (count > 1) {
        throw new Error("500");
      }
      return count;
    });
    await waitFor(() => expect(s.result.current.data).toBe(1));

    const { mutate } = s.result.current;
    await act(() => mutateById("members", undefined, { mutate }));
    expect(s.result.current.data).toBe(1);
    expect(s.result.current.error).toBeInstanceOf(Error);

    await act(() => mutateById("members", undefined, { clear: true, mutate }));
    expect(s.result.current.data).toBeUndefined();
  });

  it("unmounted immutable key stays old without clear and refetches on return with clear", async () => {
    let gets = 0;
    const { result } = renderHookWithSWR(() => {
      const [on, setOn] = useState(true);
      const { data } = useSWRImmutable(on ? members : null, async () => ++gets);
      return { data, mutate: useSWRConfig().mutate, setOn };
    });
    await waitFor(() => expect(result.current.data).toBe(1));
    const { mutate } = result.current;

    await act(async () => result.current.setOn(false));
    await act(() => mutateById("members", undefined, { mutate }));
    await act(async () => result.current.setOn(true));
    await act(() => wait());
    expect(result.current.data).toBe(1);

    await act(async () => result.current.setOn(false));
    await act(() => mutateById("members", undefined, { clear: true, mutate }));
    await act(async () => result.current.setOn(true));
    await act(() => wait());
    expect(result.current.data).toBe(2);
  });

  it("uses the global cache by default", async () => {
    let gets = 0;
    const { result } = renderHook(
      () => useSWR({ id: "global", params: 1 }, async () => ++gets).data
    );
    await waitFor(() => expect(result.current).toBe(1));
    await act(() => mutateById("global"));
    expect(result.current).toBe(2);
    await act(() => mutateByGroup("none"));
    expect(gets).toBe(2);
  });

  it("revalidate false does nothing alone and clears without refetching with clear", async () => {
    const s = setup();
    await waitFor(() => expect(s.result.current.data).toBe(1));
    const { mutate } = s.result.current;

    await act(() =>
      mutateById("members", undefined, { mutate, revalidate: false })
    );
    expect(s.result.current.data).toBe(1);

    await act(() =>
      mutateById("members", undefined, {
        clear: true,
        mutate,
        revalidate: false,
      })
    );
    await act(() => wait());
    expect(s.result.current.data).toBeUndefined();
    expect(s.gets()).toBe(1);
  });
});

type List = string[];
type Count = { total: number };

const listA = { group: "members", id: "list", params: "A" };
const listB = { group: "members", id: "list", params: "B" };
const count = { group: ["x", "members"], id: "count", params: "A" };

/** Two entries of one id and a third of another shape, all in the "members" group. */
async function setupThree() {
  const gets = vi.fn();
  const fetcher = (key: { id: string; params: string }): any => {
    gets(key.id + key.params);
    return key.id === "count" ? { total: 1 } : [key.params];
  };
  const { result } = renderHookWithSWR(() => ({
    a: useSWR<List>(listA, fetcher).data,
    b: useSWR<List>(listB, fetcher).data,
    c: useSWR<Count>(count, fetcher).data,
    mutate: useSWRConfig().mutate,
  }));
  await act(() => wait());
  gets.mockClear();
  const { mutate } = result.current;
  return {
    gets,
    mutate,
    see: () => [result.current.a, result.current.b, result.current.c],
  };
}

/** Optimistic update on the whole group, leaving list B untouched. */
function addMember(
  mutate: ScopedMutator,
  request: Promise<unknown>,
  options: MutateCacheOptions = {}
) {
  return mutateByGroup("members", request, {
    mutate,
    optimisticData: (_committed, shown, key) => {
      if (key.params === "B") {
        return shown;
      }
      return key.id === "count" ? { total: shown.total + 1 } : [...shown, "x"];
    },
    populateCache: false,
    ...options,
  });
}

describe("with data", () => {
  it("writes a value and refetches by default, or not with revalidate false", async () => {
    let s = await setupThree();
    await act(() =>
      mutateById<List>("count", { total: 5 } as never, {
        mutate: s.mutate,
        revalidate: false,
      })
    );
    expect(s.see()).toEqual([["A"], ["B"], { total: 5 }]);
    expect(s.gets).not.toHaveBeenCalled();

    s = await setupThree();
    await act(async () => {
      await mutateById("count", { total: 5 }, { mutate: s.mutate });
      await wait();
    });
    expect(s.see()[2]).toEqual({ total: 1 });
    expect(s.gets.mock.calls).toEqual([["countA"]]);
  });

  it.each([0, false, "", null])("writes the falsy value %s", async (value) => {
    const s = await setupThree();
    await act(() =>
      mutateById("count", value, { mutate: s.mutate, revalidate: false })
    );
    expect(s.see()[2]).toBe(value);
  });

  it("runs a function once per key with the current value and the key", async () => {
    const s = await setupThree();
    const updater = vi.fn((current: List | undefined, key) =>
      key.params === "A" ? [...(current ?? []), "x"] : current
    );
    await act(() =>
      mutateById<List>("list", updater, { mutate: s.mutate, revalidate: false })
    );
    expect(updater).toHaveBeenCalledTimes(2);
    expect(s.see()).toEqual([["A", "x"], ["B"], { total: 1 }]);
  });

  it("optimistic update by group shows at once, survives a refetch and rolls back on failure", async () => {
    const s = await setupThree();
    let reject!: (error: Error) => void;
    const request = new Promise((_resolve, fail) => {
      reject = fail;
    });

    let outcome: Promise<unknown> | undefined;
    await act(async () => {
      outcome = addMember(s.mutate, request).then(
        () => "resolved",
        (error: Error) => error.message
      );
      await wait(5);
      // A refetch in the middle must not overwrite the optimistic data.
      window.dispatchEvent(new Event("online"));
      await wait();
    });
    expect(s.see()).toEqual([["A", "x"], ["B"], { total: 2 }]);

    await act(async () => {
      reject(new Error("500"));
      expect(await outcome).toBe("500");
    });
    expect(s.see()).toEqual([["A"], ["B"], { total: 1 }]);
  });

  it("on success, makes one write request and one refetch per key", async () => {
    const s = await setupThree();
    const write = vi.fn(async () => "saved");
    await act(async () => {
      await addMember(s.mutate, write());
      await wait();
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(s.gets.mock.calls.flat().sort()).toEqual([
      "countA",
      "listA",
      "listB",
    ]);
  });

  it("honors rollbackOnError false and throwOnError false", async () => {
    const s = await setupThree();
    await act(() =>
      addMember(s.mutate, Promise.reject(new Error("x")), {
        revalidate: false,
        rollbackOnError: false,
        throwOnError: false,
      })
    );
    expect(s.see()).toEqual([["A", "x"], ["B"], { total: 2 }]);
  });

  it("passes the key to populateCache and revalidate functions", async () => {
    const s = await setupThree();
    const revalidate = vi.fn(
      (_data: unknown, key: { id: string }) => key.id === "count"
    );
    await act(async () => {
      await mutateByGroup<List | Count, string>(
        "members",
        Promise.resolve("z"),
        {
          mutate: s.mutate,
          populateCache: (result, current, key) =>
            key.id === "count"
              ? (current as Count)
              : [...(current as List), result],
          revalidate,
        }
      );
      await wait();
    });
    expect(s.see()).toEqual([["A", "z"], ["B", "z"], { total: 1 }]);
    expect(s.gets.mock.calls).toEqual([["countA"]]);
    expect(revalidate.mock.calls.map(([, key]) => key.id).sort()).toEqual([
      "count",
      "list",
      "list",
    ]);
  });
});

class ApiError extends Error {
  status = 422;
}

const keyA = { group: "g", id: "a" };
const keyB = { group: "g", id: "b" };

/** Two keys in group "g" whose fetcher can be made to fail. */
async function setupErrors() {
  const failing = { on: false };
  const fetcher = async (key: { id: string }) => {
    if (failing.on) {
      throw new ApiError("refetch");
    }
    return [key.id];
  };
  const { result } = renderHookWithSWR(() => {
    const a = useSWR<unknown, ApiError>(keyA, fetcher);
    const b = useSWR<unknown, ApiError>(keyB, fetcher);
    return {
      a: a.data,
      aError: a.error,
      b: b.data,
      mutate: useSWRConfig().mutate,
    };
  });
  await act(() => wait());
  return { failing, mutate: result.current.mutate, result };
}

function watchUnhandled() {
  const unhandled = vi.fn();
  process.on("unhandledRejection", unhandled);
  return {
    stop: () => process.off("unhandledRejection", unhandled),
    unhandled,
  };
}

describe("errors", () => {
  // Writing one value to both keys is intended here; the warning has its own tests.
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects with the same error instance the API threw", async () => {
    const s = await setupErrors();
    const error = new ApiError("x");
    let caught: unknown;
    await act(async () => {
      caught = await mutateByGroup("g", Promise.reject(error), {
        mutate: s.mutate,
      }).catch((reason) => reason);
    });
    expect(caught).toBe(error);
    expect(s.result.current.a).toEqual(["a"]);
  });

  it("does not throw when the refetch fails: keeps the data and shows the error in useSWR", async () => {
    const s = await setupErrors();
    s.failing.on = true;
    await act(() => mutateByGroup("g", undefined, { mutate: s.mutate }));
    expect(s.result.current.a).toEqual(["a"]);
    expect(s.result.current.aError?.status).toBe(422);
  });

  it("when the function fails for one key, only that key rolls back and the call rejects", async () => {
    const s = await setupErrors();
    const watcher = watchUnhandled();
    let caught: Error | undefined;
    await act(async () => {
      caught = await mutateByGroup(
        "g",
        async (_current: unknown, key) => {
          await wait(key.id === "a" ? 1 : 10);
          if (key.id === "a") {
            throw new Error("a failed");
          }
          return ["saved"];
        },
        { mutate: s.mutate, revalidate: false }
      ).catch((reason) => reason);
    });
    await act(() => wait(30));
    watcher.stop();

    expect(caught?.message).toBe("a failed");
    expect(s.result.current.a).toEqual(["a"]);
    expect(s.result.current.b).toEqual(["saved"]);
    expect(watcher.unhandled).not.toHaveBeenCalled();
  });

  it("leaves no unhandled rejection when every key fails", async () => {
    const s = await setupErrors();
    const watcher = watchUnhandled();
    await act(async () => {
      await mutateByGroup(
        "g",
        async () => {
          await wait(2);
          throw new Error("x");
        },
        { mutate: s.mutate }
      ).catch(() => undefined);
      await wait(30);
    });
    watcher.stop();
    expect(watcher.unhandled).not.toHaveBeenCalled();
  });

  it.each(["optimisticData", "populateCache"] as const)(
    "writes nothing and rejects when %s throws",
    async (option) => {
      const s = await setupErrors();
      let caught: Error | undefined;
      await act(async () => {
        caught = await mutateByGroup("g", Promise.resolve(["new"]), {
          mutate: s.mutate,
          [option]: () => {
            throw new Error(option);
          },
        }).catch((reason) => reason);
        await wait();
      });
      expect(caught?.message).toBe(option);
      expect(s.result.current.a).toEqual(["a"]);
    }
  );

  it("rejects after writing when revalidate throws", async () => {
    const s = await setupErrors();
    let caught: Error | undefined;
    await act(async () => {
      caught = await mutateByGroup("g", Promise.resolve(["new"]), {
        mutate: s.mutate,
        revalidate: () => {
          throw new Error("revalidate");
        },
      }).catch((reason) => reason);
    });
    expect(caught?.message).toBe("revalidate");
    expect(s.result.current.a).toEqual(["new"]);
  });

  it("with no matching key, a failed promise still rejects, unless throwOnError is false", async () => {
    const s = await setupErrors();
    await expect(
      mutateById("none", Promise.reject(new Error("500")), { mutate: s.mutate })
    ).rejects.toThrow("500");

    const watcher = watchUnhandled();
    await expect(
      mutateById("none", Promise.reject(new Error("500")), {
        mutate: s.mutate,
        throwOnError: false,
      })
    ).resolves.toBeUndefined();
    await wait();
    watcher.stop();
    expect(watcher.unhandled).not.toHaveBeenCalled();
  });

  it("with no matching key, a function never runs", async () => {
    const s = await setupErrors();
    const write = vi.fn();
    await expect(
      mutateById("none", write, { mutate: s.mutate })
    ).resolves.toBeUndefined();
    expect(write).not.toHaveBeenCalled();
  });
});
