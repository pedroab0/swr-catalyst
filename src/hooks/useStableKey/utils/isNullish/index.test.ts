import { describe, expect, it } from "vitest";

import { isNullish } from "./index";

describe("isNullish", () => {
  it("returns true for null and undefined", () => {
    expect(isNullish(null)).toBe(true);
    expect(isNullish(undefined)).toBe(true);
  });

  it.each([0, false, "", Number.NaN, {}, []])(
    "returns false for non-nullish value (%s)",
    (value) => {
      expect(isNullish(value)).toBe(false);
    }
  );
});
