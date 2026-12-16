import { mutate } from "swr";
import { afterEach } from "vitest";

// Tests share SWR's global cache; start each one empty.
afterEach(async () => {
  await mutate(() => true, undefined, { revalidate: false });
});
