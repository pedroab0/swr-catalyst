import useSWR from "swr";

import type { SWRKey } from "./index";

// Type-level checks: they fail in `tsc`, not at runtime.
describe("SWRKey", () => {
  it("types params in the fetcher when its type is given, and requires it", () => {
    const key: SWRKey<{ invoiceId: number }> = {
      id: "invoice",
      params: { invoiceId: 2 },
    };
    const check = () =>
      useSWR(key, ({ params }) => params.invoiceId satisfies number);

    // @ts-expect-error params is required when its type is given
    const missing: SWRKey<{ invoiceId: number }> = { id: "invoice" };

    expect([check, missing]).toHaveLength(2);
  });

  it("makes params optional when no type is given, and accepts any typed key", () => {
    const me = { id: "me" } satisfies SWRKey;
    const typed: SWRKey<string> = { id: "user", params: "u1" };
    const keys: SWRKey[] = [me, typed, null, { group: ["a"], id: "x" }];

    expect(keys).toHaveLength(4);
  });
});
