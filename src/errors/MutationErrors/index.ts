import type {
  ErrorConstructorWithStackTrace,
  MutationErrorContext,
} from "./types";

const NETWORK_CODE_RE =
  /^(?:ECONN(?:ABORTED|REFUSED|RESET)|ENOTFOUND|ERR_NETWORK|ETIMEDOUT)$/;
const NETWORK_MSG_RE = /fetch|network|timeout|load failed/i;
const VALIDATION_CODE_RE = /^(?:VALIDATION_ERROR|UNPROCESSABLE_ENTITY)$/;
const VALIDATION_MSG_RE = /validation|invalid|required|must (?:be|have)/i;
const VALIDATION_IGNORE_RE = /authentication required|invalid json/i;

/**
 * Safely serializes an unknown `originalError` value for `MutationError.toJSON()`.
 *
 * - `Error` instances become `{ message, name, stack }`
 * - Primitives and JSON-serializable plain objects are preserved as-is
 * - Non-serializable objects (e.g. circular references) fall back to `String(value)`
 *
 * @param originalError - Underlying error value attached to a `MutationError`
 * @returns JSON-compatible representation of `originalError`
 */
function serializeOriginalError(originalError: unknown): unknown {
  if (originalError instanceof Error) {
    return {
      message: originalError.message,
      name: originalError.name,
      stack: originalError.stack,
    };
  }

  if (originalError !== null && typeof originalError === "object") {
    try {
      JSON.stringify(originalError);
      return originalError;
    } catch {
      return String(originalError);
    }
  }

  return originalError;
}

/**
 * Custom error class for mutation operations.
 * Provides consistent error handling with context across all hooks and utilities.
 */
export class MutationError extends Error {
  readonly name = "MutationError";
  readonly context: MutationErrorContext;
  readonly originalError: unknown;

  /**
   * Creates a new MutationError with context and original error information.
   *
   * @param message - Human-readable error message describing what failed
   * @param context - Contextual information about the mutation operation
   * @param originalError - The underlying error that caused the mutation to fail
   */
  constructor(
    message: string,
    context: MutationErrorContext,
    originalError: unknown
  ) {
    super(message, { cause: originalError });
    this.context = context;
    this.originalError = originalError;

    if ("captureStackTrace" in Error) {
      (Error as ErrorConstructorWithStackTrace).captureStackTrace(
        this,
        MutationError
      );
    }
  }

  /**
   * Returns a user-friendly error message suitable for displaying in UI.
   *
   * @returns A formatted error message like `"Failed to add todos. Please try again."`
   */
  getUserMessage(): string {
    const { operation, key } = this.context;
    const resource = key?.id || "resource";

    const operationText = {
      create: "add",
      delete: "delete",
      update: "update",
    }[operation];

    return `Failed to ${operationText} ${resource}. Please try again.`;
  }

  /**
   * Serializes the error to a JSON-compatible object for logging and monitoring.
   *
   * @returns An object containing all error details including context and original error
   */
  toJSON() {
    return {
      context: this.context,
      message: this.message,
      name: this.name,
      originalError: serializeOriginalError(this.originalError),
      stack: this.stack,
    };
  }

  /**
   * Determines if the error was caused by network-related issues.
   *
   * Checks error codes (Node/Axios), error names (`NetworkError`, `AbortError`),
   * and browser/runtime network error messages (including Safari `"Load failed"`).
   *
   * @returns `true` if the error appears to be network-related, `false` otherwise
   */
  isNetworkError(): boolean {
    const err = this.originalError;

    if (
      err !== null &&
      typeof err === "object" &&
      "code" in err &&
      typeof err.code === "string" &&
      NETWORK_CODE_RE.test(err.code)
    ) {
      return true;
    }

    return (
      err instanceof Error &&
      (err.name === "NetworkError" ||
        err.name === "AbortError" ||
        NETWORK_MSG_RE.test(err.message))
    );
  }

  /**
   * Determines if the error was caused by validation failures.
   *
   * Checks HTTP status (`400`/`422`), structured error codes (`VALIDATION_ERROR`,
   * `UNPROCESSABLE_ENTITY`), and common validation message patterns while avoiding
   * obvious false positives such as `"Authentication required"` or `"Invalid JSON"`.
   *
   * @returns `true` if the error appears to be validation-related, `false` otherwise
   */
  isValidationError(): boolean {
    const err = this.originalError;

    if (err !== null && typeof err === "object") {
      if ("status" in err && (err.status === 400 || err.status === 422)) {
        return true;
      }
      if (
        "code" in err &&
        typeof err.code === "string" &&
        VALIDATION_CODE_RE.test(err.code)
      ) {
        return true;
      }
    }

    return (
      err instanceof Error &&
      !VALIDATION_IGNORE_RE.test(err.message) &&
      VALIDATION_MSG_RE.test(err.message)
    );
  }
}

/**
 * Type guard that checks whether an unknown error value is a `MutationError`.
 *
 * @param error - Unknown caught error value
 * @returns `true` if `error` is an instance of `MutationError`
 */
export function isMutationError(error: unknown): error is MutationError {
  return error instanceof MutationError;
}
