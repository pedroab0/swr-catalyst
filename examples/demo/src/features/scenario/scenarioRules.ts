import { getScenario } from "./scenario";

export async function maybeDelay(): Promise<void> {
  const { delayMs } = getScenario();
  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}

export function isNetworkFailureMode(): boolean {
  return getScenario().failureMode === "network";
}

export function isValidationFailureMode(): boolean {
  return getScenario().failureMode === "validation";
}

export function getValidationErrorMessage(
  title: string | undefined,
  requireTitle = true
): string {
  const shouldCheckTitle = requireTitle || title !== undefined;

  if (shouldCheckTitle && (!title || title.trim().length < 3)) {
    return "Title must have at least 3 characters.";
  }

  return "Validation mode enabled. Use normal mode to continue.";
}
