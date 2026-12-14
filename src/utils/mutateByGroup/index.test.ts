import { mutate, type ScopedMutator } from "swr";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { mutateByGroup } from "./index";

vi.mock("swr", () => ({
  mutate: vi.fn(() => Promise.resolve()),
}));

describe("mutateByGroup", () => {
  beforeEach(() => {
    (mutate as any).mockReset().mockResolvedValue(undefined);
  });

  it("should call global mutate with a filter for a single group", async () => {
    await mutateByGroup("group-1", { name: "test" });

    const filter = (mutate as any).mock.calls[0][0];

    expect(filter({ group: "group-1", id: "any" })).toBe(true);
    expect(filter({ group: "group-2", id: "any" })).toBe(false);
    expect(filter({ id: "any" })).toBe(false);
  });

  it("should call global mutate with a filter for multiple groups", async () => {
    await mutateByGroup(["group-1", "group-2"], { name: "test" });

    const filter = (mutate as any).mock.calls[0][0];

    expect(filter({ group: "group-1", id: "any" })).toBe(true);
    expect(filter({ group: "group-2", id: "any" })).toBe(true);
    expect(filter({ group: "group-3", id: "any" })).toBe(false);
  });

  it("should pass newData and revalidate options to global mutate", async () => {
    const newData = { name: "new-data" };
    await mutateByGroup("group-1", newData, { revalidate: false });

    const dataUpdater = (mutate as any).mock.calls[0][1];
    const options = (mutate as any).mock.calls[0][2];

    expect(dataUpdater()).toEqual(newData);
    expect(options.revalidate).toBe(false);
  });

  it.each([0, false, "", null])(
    "should preserve falsy newData (%s) and default revalidate to false",
    async (falsyValue) => {
      await mutateByGroup("group-1", falsyValue);

      const dataUpdater = (mutate as any).mock.calls[0][1];
      const options = (mutate as any).mock.calls[0][2];

      expect(typeof dataUpdater).toBe("function");
      expect(dataUpdater()).toBe(falsyValue);
      expect(options.revalidate).toBe(false);
    }
  );

  it("should preserve computed revalidate when options.revalidate is undefined", async () => {
    await mutateByGroup("group-1", undefined, { revalidate: undefined });

    const options = (mutate as any).mock.calls[0][2];
    expect(options.revalidate).toBe(true);
  });

  it("should use custom scopedMutate when provided", async () => {
    const scopedMutate = vi.fn().mockResolvedValue(undefined);

    await mutateByGroup(
      "group-1",
      { ok: true },
      undefined,
      scopedMutate as unknown as ScopedMutator
    );

    expect(scopedMutate).toHaveBeenCalledTimes(1);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("should throw a descriptive error on failure", async () => {
    const originalError = new Error("SWR mutation failed");
    (mutate as any).mockRejectedValueOnce(originalError);

    const groups = ["group-1", "group-2"];

    await expect(mutateByGroup(groups, { name: "test" })).rejects.toThrow(
      `Failed to mutate cache by group(s): ${groups.join(", ")}`
    );
  });
});
