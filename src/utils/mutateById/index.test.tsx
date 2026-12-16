import { act } from "@testing-library/react";
import useSWR, { useSWRConfig } from "swr";
import type { MockInstance } from "vitest";

import { renderHookWithSWR, wait } from "../../testUtils/swr";
import { mutateByGroup } from "../mutateByGroup";
import { mutateById } from "./index";

const keys = {
  invoice: (invoiceId: number, locale = "pt") => ({
    group: "billing",
    id: "invoice",
    params: { invoiceId, locale },
  }),
  invoices: { group: "billing", id: "invoices" },
  me: { id: "me" },
};

/** Invoices 1 and 2 (pt), invoice 2 (en), the invoice list and "me". */
async function setup() {
  const gets = vi.fn();
  let version = 0;
  const fetcher = (key: { id: string; params?: object }) => {
    gets(key);
    return `${key.id}${JSON.stringify(key.params ?? {})}#${version}`;
  };
  const { result } = renderHookWithSWR(() => ({
    a: useSWR(keys.invoice(1), fetcher).data,
    b: useSWR(keys.invoice(2), fetcher).data,
    c: useSWR(keys.invoice(2, "en"), fetcher).data,
    list: useSWR(keys.invoices, fetcher).data,
    me: useSWR(keys.me, fetcher).data,
    mutate: useSWRConfig().mutate,
  }));
  await act(() => wait());
  gets.mockClear();
  version = 1;
  const fetched = () =>
    gets.mock.calls.map(
      ([key]) =>
        `${key.id}${key.params ? `:${key.params.invoiceId}${key.params.locale}` : ""}`
    );
  return { fetched, mutate: result.current.mutate, result };
}

describe("mutateById targets", () => {
  it("revalidating invoice 2 neither fetches nor changes invoice 1", async () => {
    const s = await setup();
    const before = s.result.current.a;
    await act(() =>
      mutateById({ id: "invoice", params: { invoiceId: 2 } }, undefined, {
        mutate: s.mutate,
      })
    );
    expect(s.fetched().sort()).toEqual(["invoice:2en", "invoice:2pt"]);
    expect(s.result.current.a).toBe(before);
    expect(s.result.current.b).toMatch(/#1$/);
  });

  it("writes only to the entries of the target", async () => {
    const s = await setup();
    await act(() =>
      mutateById(
        { id: "invoice", params: { invoiceId: 2, locale: "pt" } },
        "paid",
        { mutate: s.mutate, revalidate: false }
      )
    );
    expect(s.result.current).toMatchObject({ b: "paid" });
    expect(s.result.current.a).not.toBe("paid");
    expect(s.result.current.c).not.toBe("paid");
  });

  it("takes a mixed list of ids and targets", async () => {
    const s = await setup();
    await act(() =>
      mutateById(
        ["invoices", { id: "invoice", params: { invoiceId: 1 } }],
        undefined,
        {
          mutate: s.mutate,
        }
      )
    );
    expect(s.fetched().sort()).toEqual(["invoice:1pt", "invoices"]);
  });

  it("takes a full key, whatever the order of its groups", async () => {
    const s = await setup();
    const fullKey = { ...keys.invoice(1), group: ["x", "billing"] };
    await act(() => mutateById(fullKey, undefined, { mutate: s.mutate }));
    expect(s.fetched()).toEqual(["invoice:1pt"]);
  });

  it("reaches a key without params by its id or by empty params only", async () => {
    const s = await setup();
    await act(() =>
      mutateById({ id: "me", params: { x: 1 } }, undefined, {
        mutate: s.mutate,
      })
    );
    expect(s.fetched()).toEqual([]);
    await act(() =>
      mutateById({ id: "me", params: {} }, undefined, { mutate: s.mutate })
    );
    await act(() => mutateById("me", undefined, { mutate: s.mutate }));
    expect(s.fetched()).toEqual(["me", "me"]);
  });
});

describe("same data written to many entries", () => {
  let warn: MockInstance<typeof console.warn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("warns for a value and for a promise", async () => {
    const s = await setup();
    await act(() =>
      mutateById("invoice", "x", { mutate: s.mutate, revalidate: false })
    );
    await act(() =>
      mutateByGroup("billing", Promise.resolve("y"), {
        mutate: s.mutate,
        revalidate: false,
      })
    );
    expect(warn.mock.calls.map(([message]) => message)).toEqual([
      "swr-catalyst: the same data was written to 3 entries (invoice, invoice, invoice). Narrow the target or pass a function.",
      "swr-catalyst: the same data was written to 4 entries (invoice, invoice, invoice, invoices). Narrow the target or pass a function.",
    ]);
  });

  it("does not warn for a function, populateCache false, one entry or in production", async () => {
    const s = await setup();
    const options = { mutate: s.mutate, revalidate: false };
    await act(async () => {
      await mutateById("invoice", () => "x", options);
      await mutateById("invoice", Promise.resolve("x"), {
        ...options,
        optimisticData: (_committed, shown) => shown,
        populateCache: false,
      });
      await mutateById(
        { id: "invoice", params: { invoiceId: 1 } },
        "x",
        options
      );
      vi.stubEnv("NODE_ENV", "production");
      await mutateById("invoice", "x", options);
    });
    expect(warn).not.toHaveBeenCalled();
  });
});
