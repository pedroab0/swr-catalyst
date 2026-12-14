import {
  getValidationErrorMessage,
  isNetworkFailureMode,
  isValidationFailureMode,
  maybeDelay,
} from "@demo/features/scenario/scenarioRules";
import {
  createTodo,
  deleteTodo,
  getAppConfig,
  getTodos,
  getTodosSummary,
  updateTodo,
} from "@demo/mocks/dataStore";
import type {
  AppConfig,
  Todo,
  TodoInput,
  TodosSummary,
  TodoUpdate,
} from "@demo/types";

function failNetworkIfNeeded() {
  if (isNetworkFailureMode()) {
    throw new Error("Network request failed.");
  }
}

function failValidationIfNeeded(title?: string, requireTitle = true) {
  if (!isValidationFailureMode()) {
    return;
  }

  throw new Error(getValidationErrorMessage(title, requireTitle));
}

export async function getTodosDirect(): Promise<Todo[]> {
  await maybeDelay();
  failNetworkIfNeeded();
  return getTodos();
}

export async function getTodosSummaryDirect(): Promise<TodosSummary> {
  await maybeDelay();
  failNetworkIfNeeded();
  return getTodosSummary();
}

export async function getAppConfigDirect(): Promise<AppConfig> {
  await maybeDelay();
  failNetworkIfNeeded();
  return getAppConfig();
}

export async function createTodoDirect(input: TodoInput): Promise<Todo> {
  await maybeDelay();
  failNetworkIfNeeded();
  failValidationIfNeeded(input.title, true);
  return createTodo(input);
}

export async function updateTodoDirect(
  id: string | number,
  update: TodoUpdate
): Promise<Todo> {
  await maybeDelay();
  failNetworkIfNeeded();
  failValidationIfNeeded(update.title, false);

  const updated = updateTodo(Number(id), update);
  if (!updated) {
    throw new Error(`Todo ${id} not found.`);
  }

  return updated;
}

export async function deleteTodoDirect(
  id: string | number
): Promise<{ deletedId: number }> {
  await maybeDelay();
  failNetworkIfNeeded();

  const deleted = deleteTodo(Number(id));
  if (!deleted) {
    throw new Error(`Todo ${id} not found.`);
  }

  return deleted;
}
