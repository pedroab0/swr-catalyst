import type { SWRKey } from "../../types";

import { matchesTarget } from "./index";

type CacheKey = NonNullable<SWRKey>;

const me: CacheKey = { id: "me" };
const invoiceA: CacheKey = {
  id: "invoice",
  params: { invoiceId: 1, locale: "pt" },
};
const invoiceB: CacheKey = {
  id: "invoice",
  params: { invoiceId: 2, locale: "pt" },
};
const invoiceC: CacheKey = {
  id: "invoice",
  params: { invoiceId: 2, locale: "en" },
};

describe("matchesTarget", () => {
  it("matches every entry of an id with a string or empty params", () => {
    for (const key of [invoiceA, invoiceB, invoiceC]) {
      expect(matchesTarget(key, "invoice")).toBe(true);
      expect(matchesTarget(key, { id: "invoice", params: {} })).toBe(true);
    }
    expect(matchesTarget(me, "me")).toBe(true);
    expect(matchesTarget(me, { id: "me" })).toBe(true);
    expect(matchesTarget(me, { id: "me", params: {} })).toBe(true);
    expect(matchesTarget(me, "invoice")).toBe(false);
  });

  it("does not reach a key without params by a params value", () => {
    expect(matchesTarget(me, { id: "me", params: { x: 1 } })).toBe(false);
    expect(matchesTarget(me, { id: "me", params: 1 })).toBe(false);
  });

  it("matches partial params by the fields given", () => {
    const target = { id: "invoice", params: { invoiceId: 2 } };
    expect(matchesTarget(invoiceB, target)).toBe(true);
    expect(matchesTarget(invoiceC, target)).toBe(true);
    expect(matchesTarget(invoiceA, target)).toBe(false);
    expect(
      matchesTarget(invoiceB, {
        id: "invoice",
        params: { invoiceId: 2, locale: "en" },
      })
    ).toBe(false);
  });

  it("matches nested objects by part and arrays only when equal, in order", () => {
    const key: CacheKey = {
      id: "list",
      params: { filter: { status: "open", tags: ["a", "b"] }, page: 1 },
    };
    const target = (params: unknown) => ({ id: "list", params });

    expect(matchesTarget(key, target({ filter: { status: "open" } }))).toBe(
      true
    );
    expect(matchesTarget(key, target({ filter: { status: "paid" } }))).toBe(
      false
    );
    expect(matchesTarget(key, target({ filter: { tags: ["a", "b"] } }))).toBe(
      true
    );
    expect(matchesTarget(key, target({ filter: { tags: ["b", "a"] } }))).toBe(
      false
    );
    expect(matchesTarget(key, target({ filter: { tags: ["a"] } }))).toBe(false);
  });

  it("compares simple params, null and dates the way SWR compares keys", () => {
    const at = "2025-01-01T00:00:00.000Z";
    const cases: [unknown, unknown, boolean][] = [
      [2, 2, true],
      [2, "2", false],
      ["m1", "m1", true],
      [null, null, true],
      [null, undefined, false],
      [new Date(at), new Date(at), true],
      [new Date(at), new Date("2025-01-02T00:00:00.000Z"), false],
      [{ a: 1 }, 1, false],
    ];
    for (const [params, expected, result] of cases) {
      expect(
        matchesTarget({ id: "k", params }, { id: "k", params: expected })
      ).toBe(result);
    }
  });

  it("takes a full key as target, ignoring its group", () => {
    const keys = {
      invoice: (invoiceId: number): SWRKey => ({
        group: ["billing", "invoices"],
        id: "invoice",
        params: { invoiceId, locale: "pt" },
      }),
    };
    const stored = { ...keys.invoice(2), group: ["invoices", "billing"] };

    expect(matchesTarget(stored as CacheKey, keys.invoice(2) as CacheKey)).toBe(
      true
    );
    expect(matchesTarget(invoiceA, keys.invoice(2) as CacheKey)).toBe(false);
  });
});
