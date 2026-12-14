import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SWRKey } from "@/types";

import { isMutationError, MutationError } from "./index";

describe("MutationError", () => {
  const testKey: SWRKey = { data: "/api/todos", id: "todos" };
  const timestamp = Date.now();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("constructor", () => {
    it("should create error with all properties and standard Error inheritance", () => {
      const originalError = new Error("Network failed");
      const context = {
        data: { title: "New todo" },
        key: testKey,
        operation: "create" as const,
        timestamp,
      };

      const error = new MutationError(
        "Failed to create resource",
        context,
        originalError
      );

      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(MutationError);
      expect(error.name).toBe("MutationError");
      expect(error.message).toBe("Failed to create resource");
      expect(error.context).toEqual(context);
      expect(error.originalError).toBe(originalError);
      expect(error.cause).toBe(originalError);
      expect(error.stack).toBeDefined();
    });

    it("should handle non-Error originalError", () => {
      const context = {
        key: testKey,
        operation: "update" as const,
        timestamp,
      };

      const error = new MutationError("Failed", context, "string error");

      expect(error.originalError).toBe("string error");
    });

    it("should capture stack trace when available and work without captureStackTrace", () => {
      const error = new MutationError(
        "Test error",
        { key: testKey, operation: "delete", timestamp },
        new Error("Original")
      );

      expect(error.stack).toBeDefined();
      expect(error.stack).toContain("MutationError");

      const originalCapture = (
        Error as unknown as { captureStackTrace?: unknown }
      ).captureStackTrace;

      try {
        Reflect.deleteProperty(Error, "captureStackTrace");
        const noCaptureError = new MutationError(
          "No capture",
          { key: testKey, operation: "create", timestamp },
          new Error("Original")
        );
        expect(noCaptureError).toBeInstanceOf(MutationError);
      } finally {
        if (originalCapture) {
          Object.defineProperty(Error, "captureStackTrace", {
            configurable: true,
            value: originalCapture,
            writable: true,
          });
        }
      }
    });
  });

  describe("isMutationError", () => {
    it("should narrow MutationError instances and reject other values", () => {
      const err = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        new Error("Boom")
      );

      expect(isMutationError(err)).toBe(true);
      expect(isMutationError(new Error("Regular"))).toBe(false);
      expect(isMutationError({ name: "MutationError" })).toBe(false);
      expect(isMutationError(null)).toBe(false);
      expect(isMutationError(undefined)).toBe(false);
    });
  });

  describe("getUserMessage", () => {
    it("should return user-friendly message for create operation", () => {
      const error = new MutationError(
        "Technical error",
        { key: testKey, operation: "create", timestamp },
        new Error("Test error")
      );

      expect(error.getUserMessage()).toBe(
        "Failed to add todos. Please try again."
      );
    });

    it("should return user-friendly message for update operation", () => {
      const error = new MutationError(
        "Technical error",
        { key: testKey, operation: "update", timestamp },
        new Error("Test error")
      );

      expect(error.getUserMessage()).toBe(
        "Failed to update todos. Please try again."
      );
    });

    it("should return user-friendly message for delete operation", () => {
      const error = new MutationError(
        "Technical error",
        { key: testKey, operation: "delete", timestamp },
        new Error("Test error")
      );

      expect(error.getUserMessage()).toBe(
        "Failed to delete todos. Please try again."
      );
    });

    it("should handle missing key or empty id", () => {
      const nullKeyError = new MutationError(
        "Technical error",
        { key: null, operation: "create", timestamp },
        new Error("Test error")
      );
      expect(nullKeyError.getUserMessage()).toBe(
        "Failed to add resource. Please try again."
      );

      const emptyIdError = new MutationError(
        "Technical error",
        { key: { data: "/api", id: "" }, operation: "update", timestamp },
        new Error("Test error")
      );
      expect(emptyIdError.getUserMessage()).toBe(
        "Failed to update resource. Please try again."
      );
    });
  });

  describe("toJSON", () => {
    it("should serialize error with Error originalError and work with JSON.stringify", () => {
      const originalError = new Error("Network failed");
      originalError.stack = "Error stack trace";

      const error = new MutationError(
        "Failed to create",
        {
          data: { title: "New" },
          key: testKey,
          operation: "create",
          timestamp,
        },
        originalError
      );

      const json = error.toJSON();

      expect(json).toEqual({
        context: {
          data: { title: "New" },
          key: testKey,
          operation: "create",
          timestamp,
        },
        message: "Failed to create",
        name: "MutationError",
        originalError: {
          message: "Network failed",
          name: "Error",
          stack: "Error stack trace",
        },
        stack: error.stack,
      });

      const reparsed = JSON.parse(JSON.stringify(error));
      expect(reparsed.name).toBe("MutationError");
      expect(reparsed.originalError.message).toBe("Network failed");
    });

    it("should preserve primitive and serializable object originalError values", () => {
      const stringErr = new MutationError(
        "Failed to update",
        { key: testKey, operation: "update", timestamp },
        "string error"
      );
      expect(stringErr.toJSON().originalError).toBe("string error");

      const numberErr = new MutationError(
        "Failed",
        { key: testKey, operation: "delete", timestamp },
        404
      );
      expect(numberErr.toJSON().originalError).toBe(404);

      const objErr = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        { code: "ERR_001" }
      );
      expect(objErr.toJSON().originalError).toEqual({ code: "ERR_001" });

      const nullErr = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        null
      );
      expect(nullErr.toJSON().originalError).toBeNull();
    });

    it("should fall back to String() for non-serializable circular objects", () => {
      const circular: Record<string, unknown> = {};
      circular.self = circular;

      const error = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        circular
      );

      expect(error.toJSON().originalError).toBe("[object Object]");
    });
  });

  describe("isNetworkError", () => {
    it.each([
      [
        "NetworkError name",
        Object.assign(new Error("Lost"), { name: "NetworkError" }),
      ],
      [
        "AbortError name",
        Object.assign(new Error("Aborted"), { name: "AbortError" }),
      ],
      ["fetch message", new Error("fetch failed")],
      ["Safari Load failed", new TypeError("Load failed")],
      ["network message", new Error("Network connection failed")],
      ["timeout message", new Error("Request timeout")],
      ["uppercase message", new Error("FETCH FAILED")],
      [
        "Node ECONNREFUSED code",
        Object.assign(new Error("connect"), { code: "ECONNREFUSED" }),
      ],
      ["Axios ERR_NETWORK code", { code: "ERR_NETWORK" }],
    ])("should return true for %s", (_label, originalError) => {
      const error = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        originalError
      );

      expect(error.isNetworkError()).toBe(true);
    });

    it("should return false for non-network errors and non-Error values", () => {
      expect(
        new MutationError(
          "Failed",
          { key: testKey, operation: "create", timestamp },
          new Error("Validation failed")
        ).isNetworkError()
      ).toBe(false);

      expect(
        new MutationError(
          "Failed",
          { key: testKey, operation: "create", timestamp },
          "string error"
        ).isNetworkError()
      ).toBe(false);
    });
  });

  describe("isValidationError", () => {
    it.each([
      ["validation message", new Error("Validation failed")],
      ["invalid message", new Error("Invalid input")],
      ["required message", new Error("Title is required")],
      [
        "must have message",
        new Error("Title must have at least 3 characters."),
      ],
      ["must be message", new Error("Completed must be a boolean")],
      ["uppercase message", new Error("VALIDATION ERROR")],
      [
        "HTTP 400 status",
        Object.assign(new Error("Bad request"), { status: 400 }),
      ],
      ["HTTP 422 status", { status: 422 }],
      ["VALIDATION_ERROR code", { code: "VALIDATION_ERROR" }],
      ["UNPROCESSABLE_ENTITY code", { code: "UNPROCESSABLE_ENTITY" }],
    ])("should return true for %s", (_label, originalError) => {
      const error = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        originalError
      );

      expect(error.isValidationError()).toBe(true);
    });

    it.each([
      ["network error", new Error("Network failed")],
      [
        "auth 401 required false positive",
        new Error("Authentication required"),
      ],
      ["invalid JSON parse error", new Error("Invalid JSON response")],
      ["non-Error string", "string error"],
    ])("should return false for %s", (_label, originalError) => {
      const error = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        originalError
      );

      expect(error.isValidationError()).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("should preserve all context fields", () => {
      const testId = 123;
      const error = new MutationError(
        "Failed",
        {
          data: { title: "Updated" },
          id: testId,
          key: testKey,
          operation: "update",
          timestamp,
        },
        new Error("Original")
      );

      expect(error.context.id).toBe(testId);
      expect(error.context.data).toEqual({ title: "Updated" });
    });

    it("should handle minimal context and null/undefined originalError", () => {
      const minimal = new MutationError(
        "Failed",
        { key: testKey, operation: "delete", timestamp },
        new Error("Test error")
      );
      expect(minimal.context.data).toBeUndefined();
      expect(minimal.context.id).toBeUndefined();

      const withNull = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        null
      );
      expect(withNull.originalError).toBeNull();
      expect(withNull.isNetworkError()).toBe(false);
      expect(withNull.isValidationError()).toBe(false);

      const withUndefined = new MutationError(
        "Failed",
        { key: testKey, operation: "create", timestamp },
        undefined
      );
      expect(withUndefined.originalError).toBeUndefined();
      expect(withUndefined.isNetworkError()).toBe(false);
      expect(withUndefined.isValidationError()).toBe(false);
    });
  });
});
