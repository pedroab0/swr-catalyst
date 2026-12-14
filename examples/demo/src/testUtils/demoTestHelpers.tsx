import App from "@demo/App";
import { setDataMode } from "@demo/features/core/dataMode";
import { scenarioPresets, setScenario } from "@demo/features/scenario/scenario";
import { resetDemoData } from "@demo/mocks/dataStore";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SWRConfig } from "swr";
import { expect } from "vitest";

const TOUR_STORAGE_KEY = "swr-catalyst-demo-tour-dismissed-v1";

export function resetDemoTestState() {
  resetDemoData();
  setScenario(scenarioPresets[0].scenario);
  setDataMode("inMemory");
  window.localStorage.setItem(TOUR_STORAGE_KEY, "true");
}

export function renderDemoApp() {
  const provider = () => new Map();

  return render(
    <SWRConfig value={{ dedupingInterval: 0, provider }}>
      <App />
    </SWRConfig>
  );
}

export async function createDemoTodo(title: string) {
  const input = screen.getByPlaceholderText("Create a todo");
  fireEvent.change(input, {
    target: { value: title },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));

  await waitFor(() => {
    expect(screen.getByText(title)).toBeTruthy();
  });
}
