import {
  renderDemoApp,
  resetDemoTestState,
} from "@demo/testUtils/demoTestHelpers";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const EVENT_TITLE_PATTERN = /Event #/u;

describe("timeline feature", () => {
  beforeEach(() => {
    resetDemoTestState();
  });

  afterEach(() => {
    resetDemoTestState();
  });

  it("should create timeline entries and cache diff from utilities actions", async () => {
    renderDemoApp();

    await waitFor(() => {
      expect(screen.getByText("Document API behavior")).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "mutateById revalidate" })
    );

    await waitFor(() => {
      expect(
        screen.getAllByText("mutateById revalidate").length
      ).toBeGreaterThan(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "Show cache diff" }));

    await waitFor(() => {
      expect(screen.getByText(EVENT_TITLE_PATTERN)).toBeTruthy();
    });
  });
});
