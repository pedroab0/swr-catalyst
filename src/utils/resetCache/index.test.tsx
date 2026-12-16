import { act, renderHook, waitFor } from "@testing-library/react";
import useSWR, { useSWRConfig } from "swr";

import { renderHookWithSWR, wait } from "../../testUtils/swr";
import { mutateById } from "../mutateById";
import { resetCache } from "./index";

describe("resetCache", () => {
  it("tenant switch: keeps me without refetching, never shows the old tenant and drops its late response", async () => {
    let tenant = "A";
    let slow = false;
    let meGets = 0;
    const seen: unknown[] = [];
    const { result } = renderHookWithSWR(() => {
      const me = useSWR({ group: "user", id: "me" }, async () => {
        meGets += 1;
        return "me";
      }).data;
      const bill = useSWR({ group: "bill", id: "bill" }, async () => {
        const current = tenant;
        await wait(current === "A" && slow ? 60 : 5);
        return current;
      }).data;
      seen.push(bill);
      return { bill, me, mutate: useSWRConfig().mutate };
    });
    await waitFor(() => expect(result.current.bill).toBe("A"));
    const { mutate } = result.current;

    // A slow refetch of tenant A is still in flight when the tenant changes.
    slow = true;
    await act(async () => {
      void mutateById("bill", undefined, { mutate });
      await wait(5);
    });
    tenant = "B";
    seen.length = 0;
    await act(() => resetCache(["me"], { mutate, revalidate: true }));
    expect(result.current.bill).toBe("B");

    await act(() => wait(80));
    expect(result.current).toMatchObject({ bill: "B", me: "me" });
    expect(meGets).toBe(1);
    expect(seen).not.toContain("A");
  });

  it("logout: clears everything, string keys too, without refetching", async () => {
    let gets = 0;
    const { result } = renderHookWithSWR(() => ({
      me: useSWR({ id: "me" }, async () => ++gets).data,
      mutate: useSWRConfig().mutate,
      text: useSWR("/plain", async () => ++gets).data,
    }));
    await waitFor(() => expect(gets).toBe(2));

    await act(() => resetCache(undefined, { mutate: result.current.mutate }));
    await act(() => wait());
    expect(result.current).toMatchObject({ me: undefined, text: undefined });
    expect(gets).toBe(2);
  });

  it("resolves when the refetch fails, with the error in useSWR", async () => {
    let fail = false;
    const { result } = renderHookWithSWR(() => {
      const { data, error } = useSWR({ id: "a" }, async () => {
        if (fail) {
          throw new Error("refetch");
        }
        return "a";
      });
      return { data, error, mutate: useSWRConfig().mutate };
    });
    await waitFor(() => expect(result.current.data).toBe("a"));

    fail = true;
    await act(() =>
      resetCache([], { mutate: result.current.mutate, revalidate: true })
    );
    expect(result.current.data).toBeUndefined();
    expect(result.current.error?.message).toBe("refetch");
  });

  it("uses the global cache by default", async () => {
    const { result } = renderHook(
      () => useSWR({ id: "global" }, async () => "v").data
    );
    await waitFor(() => expect(result.current).toBe("v"));
    await act(() => resetCache());
    expect(result.current).toBeUndefined();
  });
});
