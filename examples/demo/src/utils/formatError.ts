import { isMutationError } from "swr-catalyst";

export function getDemoErrorMessage(error: unknown): string {
  if (isMutationError(error)) {
    return error.getUserMessage();
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Unexpected error";
}
