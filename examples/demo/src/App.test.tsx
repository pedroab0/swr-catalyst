import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SWRConfig, unstable_serialize } from "swr";
import { cache } from "swr/_internal";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { App } from "./App";
import { api } from "./api";
import { keys } from "./keys";

const panel = (name: string) => screen.getByRole("article", { name });
const text = (name: string) => panel(name).textContent ?? "";
const click = (name: RegExp | string) =>
  fireEvent.click(screen.getByRole("button", { name }));

async function renderApp() {
  // No deduping: a request from the previous test must not answer this one.
  render(
    <SWRConfig value={{ dedupingInterval: 0 }}>
      <App />
    </SWRConfig>
  );
  await waitFor(() =>
    expect(screen.getAllByText("Up to date")).toHaveLength(4)
  );
}

const settled = () =>
  waitFor(() => expect(screen.getAllByText("Up to date")).toHaveLength(4));

describe("demo", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/?delay=5");
    api.reset();
  });

  // A request still in flight would answer the next test.
  afterEach(() =>
    waitFor(() => expect(screen.queryAllByText("Revalidating")).toEqual([]))
  );

  it("adds a member to both panels of the group at once, and fetches nothing else", async () => {
    // Slow enough to look before the write answers.
    window.history.replaceState(null, "", "/?delay=100");
    await renderApp();
    const before = {
      invoice: api.fetched("invoice"),
      member: api.fetched("member"),
    };

    click("Add member");

    // Optimistic: both panels change before the write answers and anything is refetched.
    await within(panel("Members")).findByText("Gabi");
    expect(text("Pending payments")).toContain("2payments pending");
    expect(api.fetched("members")).toBe(1);
    expect(panel("Members").dataset.lit).toBe("members");
    expect(panel("Invoice").dataset.lit).toBeUndefined();

    await waitFor(() => expect(api.fetched("members")).toBe(2));
    await settled();
    expect(api.fetched("pending")).toBe(2);
    expect({
      invoice: api.fetched("invoice"),
      member: api.fetched("member"),
    }).toEqual(before);
  });

  it("rolls both panels back and shows the original error", async () => {
    await renderApp();

    fireEvent.click(screen.getByLabelText("Fail next"));
    click("Add member");
    await within(panel("Members")).findByText("Gabi");

    await screen.findByText(/Failed with 500: Internal Server Error/);
    expect(text("Members")).not.toContain("Gabi");
    expect(text("Pending payments")).toContain("1payment pending");
  });

  it("keeps a newer call in Last call when an older one fails", async () => {
    window.history.replaceState(null, "", "/?delay=100");
    await renderApp();

    fireEvent.click(screen.getByLabelText("Fail next"));
    click("Add member");
    click("Pay invoice");

    await waitFor(() => expect(text("Members")).not.toContain("Gabi"));
    await waitFor(() => expect(text("Invoice")).toContain("Paid"));
    await settled();
    const call = screen.getByRole("region", { name: "Last call" }).textContent;
    expect(call).toContain('mutateByGroup("billing")');
    expect(call).not.toContain("Failed");
  });

  it("never renders the previous company's data after switching", async () => {
    await renderApp();
    const shown: string[] = [];
    const observer = new MutationObserver(() =>
      shown.push(
        screen.getByRole("region", { name: "Panels" }).textContent ?? ""
      )
    );
    observer.observe(document.body, {
      characterData: true,
      childList: true,
      subtree: true,
    });

    fireEvent.change(screen.getByLabelText("Company"), {
      target: { value: "globex" },
    });
    shown.push(
      screen.getByRole("region", { name: "Panels" }).textContent ?? ""
    );
    await within(panel("Members")).findByText("Felipe");
    await settled();
    observer.disconnect();

    expect(
      shown.filter((t) => /Bruno|Carla|\$1,240|3 members/.test(t))
    ).toEqual([]);
    // The company is in params: each new key fetches once.
    expect(api.fetched("members")).toBe(2);
    expect(screen.getByText('resetCache(["me"])')).toBeTruthy();
  });

  it("renames from the API answer, revalidates the list and leaves other members alone", async () => {
    await renderApp();
    click("Bruno");
    await within(panel("Member")).findByText("bruno@acme.test");
    click("Carla");
    // Cached data shows at once; SWR refetches it on the next frame.
    await waitFor(() => expect(api.fetched("member")).toBe(3));
    await settled();

    click("Rename Carla");

    await within(panel("Member")).findByText("Carla Souza");
    await waitFor(() => expect(text("Members")).toContain("Carla Souza"));
    await settled();
    expect(api.fetched("member")).toBe(3);
    expect(api.fetched("members")).toBe(2);
    const bruno = cache.get(unstable_serialize(keys.member("acme", "bruno")));
    expect(bruno?.data).toMatchObject({ name: "Bruno" });
  });

  it("reads the cache with useCache without fetching", async () => {
    await renderApp();

    // Whole key, params target and id only.
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rename Carla" })).toBeTruthy();
    expect(text("Pending payments")).toContain("3 members");
    expect(["me", "member", "members"].map(api.fetched)).toEqual([1, 1, 1]);

    fireEvent.change(screen.getByLabelText("Company"), {
      target: { value: "globex" },
    });
    await waitFor(() =>
      expect(text("Pending payments")).toContain("2 members")
    );
    expect(screen.getByRole("button", { name: "Rename Eva" })).toBeTruthy();
    expect(screen.getByText("Ana")).toBeTruthy();
    expect(api.fetched("me")).toBe(1);
  });

  it("shows No access for the Team role and empties everything on logout", async () => {
    await renderApp();

    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "team" },
    });
    await within(panel("Invoice")).findByText("No access");
    expect(api.fetched("members")).toBe(2);

    click("Log out");
    await waitFor(() => expect(screen.getAllByText("Empty")).toHaveLength(4));
    expect(screen.queryByText("Ana")).toBeNull();
  });
});
