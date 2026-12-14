import { describe, expect, expectTypeOf, it } from "vitest";

import { to } from "./index";

describe("to", () => {
  it("should return [data, null] when the promise resolves and narrow types", async () => {
    const promise = Promise.resolve("success");
    const [data, error] = await to(promise);

    if (error !== null) {
      throw new Error("Expected promise to resolve");
    }

    expectTypeOf(data).toEqualTypeOf<string>();
    expect(data).toBe("success");
    expect(error).toBeNull();
  });

  it.each([0, false, "", null, undefined])(
    "should preserve falsy resolved value (%s)",
    async (value) => {
      const [data, error] = await to(Promise.resolve(value));

      expect(data).toBe(value);
      expect(error).toBeNull();
    }
  );

  it("should return [null, error] when the promise rejects", async () => {
    const errorObject = new Error("failure");
    const promise = Promise.reject(errorObject);
    const [data, error] = await to<string, Error>(promise);

    expect(data).toBeNull();
    expect(error).toBe(errorObject);
  });

  it("should handle non-Error rejection values", async () => {
    const [data, error] = await to(Promise.reject("raw failure"));

    expect(data).toBeNull();
    expect(error).toBe("raw failure");
  });
});
