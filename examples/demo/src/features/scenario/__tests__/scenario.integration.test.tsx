import {
  createDemoTodo,
  renderDemoApp,
  resetDemoTestState,
} from "@demo/testUtils/demoTestHelpers";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const VALIDATION_ERRORS = /Validation errors/u;
const VALIDATION_MODE_ENABLED = /Validation mode enabled/iu;
const MUTATION_ERROR_INSPECTOR = /MutationError Inspector/iu;

describe("scenario feature", () => {
  beforeEach(() => {
    resetDemoTestState();
  });

  afterEach(() => {
    resetDemoTestState();
  });

  it("should reset created todos when resetting demo state", async () => {
    renderDemoApp();

    await waitFor(() => {
      expect(screen.getByText("Document API behavior")).toBeTruthy();
    });

    await createDemoTodo("Todo to be reset");

    fireEvent.click(screen.getByRole("button", { name: "Reset demo state" }));

    await waitFor(() => {
      expect(screen.queryByText("Todo to be reset")).toBeNull();
      expect(screen.getByText("Document API behavior")).toBeTruthy();
    });
  });

  it("should render mutation errors when validation mode is enabled", async () => {
    renderDemoApp();

    fireEvent.click(screen.getByRole("button", { name: VALIDATION_ERRORS }));

    const input = screen.getByPlaceholderText("Create a todo");
    fireEvent.change(input, { target: { value: "Fail" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(
        screen.getAllByText(VALIDATION_MODE_ENABLED).length
      ).toBeGreaterThan(0);
      expect(screen.getByText(MUTATION_ERROR_INSPECTOR)).toBeTruthy();
    });
  });
});
