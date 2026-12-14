import {
  renderDemoApp,
  resetDemoTestState,
} from "@demo/testUtils/demoTestHelpers";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("demo app smoke test", () => {
  beforeEach(() => {
    resetDemoTestState();
  });

  afterEach(() => {
    resetDemoTestState();
  });

  it("should render the app and show initial todos", async () => {
    renderDemoApp();

    await waitFor(() => {
      expect(screen.getByText("swr-catalyst demo app")).toBeTruthy();
      expect(screen.getByText("Document API behavior")).toBeTruthy();
    });
  });
});
