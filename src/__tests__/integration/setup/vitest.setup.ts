import { mutate } from "swr";
import { afterAll, afterEach, beforeAll } from "vitest";

beforeAll(async () => {
  const { server } = await import("./server");
  server.listen({ onUnhandledFrame: "error" });
});

afterEach(async () => {
  const { resetServerData, server } = await import("./server");
  server.resetHandlers();
  // Required under MSW v3 + jsdom: restarting the interceptor prevents concurrent
  // requests to the same route from stalling in subsequent tests.
  server.close();
  server.listen({ onUnhandledFrame: "error" });
  resetServerData();
  await mutate(() => true, undefined, { revalidate: false });
});

afterAll(async () => {
  const { server } = await import("./server");
  server.close();
});
