import {
  getValidationErrorMessage,
  isNetworkFailureMode,
  isValidationFailureMode,
  maybeDelay,
} from "@demo/features/scenario/scenarioRules";
import type { TodoInput, TodoUpdate } from "@demo/types";
import { HttpResponse, http } from "msw";

import {
  createTodo,
  deleteTodo,
  getAppConfig,
  getTodos,
  getTodosSummary,
  updateTodo,
} from "./dataStore";

const DEFAULT_HEADERS = {
  "Content-Type": "application/json",
};

export const handlers = [
  http.get("/api/config", async () => {
    await maybeDelay();

    if (isNetworkFailureMode()) {
      return HttpResponse.error();
    }

    return HttpResponse.json(getAppConfig(), { headers: DEFAULT_HEADERS });
  }),
  http.get("/api/todos", async ({ request }) => {
    await maybeDelay();

    if (isNetworkFailureMode()) {
      return HttpResponse.error();
    }

    const requestUrl = new URL(request.url);
    const view = requestUrl.searchParams.get("view");

    if (view === "summary") {
      return HttpResponse.json(getTodosSummary(), {
        headers: DEFAULT_HEADERS,
      });
    }

    return HttpResponse.json(getTodos(), { headers: DEFAULT_HEADERS });
  }),
  http.post("/api/todos", async ({ request }) => {
    await maybeDelay();

    if (isNetworkFailureMode()) {
      return HttpResponse.error();
    }

    const payload = (await request.json()) as TodoInput;
    if (isValidationFailureMode()) {
      return HttpResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: getValidationErrorMessage(payload.title, true),
        },
        {
          headers: DEFAULT_HEADERS,
          status: 422,
        }
      );
    }

    const created = createTodo(payload);
    return HttpResponse.json(created, {
      headers: DEFAULT_HEADERS,
      status: 201,
    });
  }),
  http.patch("/api/todos/:id", async ({ params, request }) => {
    await maybeDelay();

    if (isNetworkFailureMode()) {
      return HttpResponse.error();
    }

    const payload = (await request.json()) as TodoUpdate;
    if (isValidationFailureMode()) {
      return HttpResponse.json(
        {
          code: "VALIDATION_ERROR",
          message: getValidationErrorMessage(payload.title, false),
        },
        {
          headers: DEFAULT_HEADERS,
          status: 422,
        }
      );
    }

    const todoId = Number(params.id);
    const updated = updateTodo(todoId, payload);

    if (!updated) {
      return HttpResponse.json(
        { message: `Todo ${todoId} not found.` },
        { headers: DEFAULT_HEADERS, status: 404 }
      );
    }

    return HttpResponse.json(updated, { headers: DEFAULT_HEADERS });
  }),
  http.delete("/api/todos/:id", async ({ params }) => {
    await maybeDelay();

    if (isNetworkFailureMode()) {
      return HttpResponse.error();
    }

    const todoId = Number(params.id);
    const deleted = deleteTodo(todoId);
    if (!deleted) {
      return HttpResponse.json(
        { message: `Todo ${todoId} not found.` },
        { headers: DEFAULT_HEADERS, status: 404 }
      );
    }

    return HttpResponse.json(deleted, { headers: DEFAULT_HEADERS });
  }),
];
