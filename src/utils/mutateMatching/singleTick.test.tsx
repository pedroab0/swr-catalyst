import { cleanup, configure, render } from "@testing-library/react";
import useSWR, { useSWRConfig } from "swr";

import { createSWRWrapper, wait } from "../../testUtils/swr";
import { mutateById } from "../mutateById";
import { resetCache } from "../resetCache";

// Without act(), React renders between promise steps, as in a real app.
describe("clear and refetch in the same tick", () => {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  let previous: boolean | undefined;
  beforeEach(() => {
    previous = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
    configure({ reactStrictMode: false });
  });
  afterEach(() => {
    cleanup();
    env.IS_REACT_ACT_ENVIRONMENT = previous;
  });

  it.each<[string, (mutate: any) => Promise<void>]>([
    ["resetCache", (mutate) => resetCache([], { mutate, revalidate: true })],
    [
      "mutateById",
      (mutate) => mutateById("list", undefined, { clear: true, mutate }),
    ],
  ])("%s never renders empty data with isLoading false", async (_, run) => {
    let mutate: any;
    const frames: string[] = [];
    function List() {
      mutate = useSWRConfig().mutate;
      const { data, error, isLoading } = useSWR({ id: "list" }, async () => {
        await wait(5);
        return ["a"];
      });
      frames.push(`${data}/${isLoading}`);
      if (error) return <p>error</p>;
      if (isLoading) return <p>loading</p>;
      return <p>{(data as string[]).map((item) => item)}</p>;
    }
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => {
      errors.push(event.error?.message);
      event.preventDefault();
    };
    window.addEventListener("error", onError);
    render(<List />, { wrapper: createSWRWrapper() });
    await wait(40);
    frames.length = 0;
    await run(mutate);
    await wait(40);
    window.removeEventListener("error", onError);
    expect({ errors, frames, html: document.body.textContent }).toEqual({
      errors: [],
      frames: ["undefined/true", "a/false"],
      html: "a",
    });
  });
});
