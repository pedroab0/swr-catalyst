# swr-catalyst

<div align="center">

**A lightweight, type-safe library for effortless data mutations with SWR**

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-blue)](https://www.typescriptlang.org/)
[![Bundle Size](https://img.shields.io/bundlephobia/minzip/swr-catalyst)](https://bundlephobia.com/package/swr-catalyst)
[![npm version](https://img.shields.io/npm/v/swr-catalyst?color=115%252C197%252C52)](https://www.npmjs.com/package/swr-catalyst)
[![npm downloads](https://img.shields.io/npm/dy/swr-catalyst)](https://www.npmjs.com/package/swr-catalyst)
[![CI](https://github.com/pedroab0/swr-catalyst/actions/workflows/ci.yml/badge.svg)](https://github.com/pedroab0/swr-catalyst/actions/workflows/ci.yml)
[![codecov](https://codecov.io/github/pedroab0/swr-catalyst/graph/badge.svg?token=IL8XFDVYHU)](https://codecov.io/github/pedroab0/swr-catalyst)
[![CodeScene Average Code Health](https://codescene.io/projects/73545/status-badges/average-code-health)](https://codescene.io/projects/73545)

[Features](#features) • [Installation](#installation) • [Quick Start](#quick-start) • [API Reference](#api-reference)

</div>

---

## Why swr-catalyst?

SWR excels at data fetching, but mutations (create, update, delete) require significant boilerplate—especially with optimistic updates. **swr-catalyst** eliminates this repetition with declarative hooks that handle:

- ✅ **Optimistic UI updates** with automatic rollback
- ✅ **Loading and error states** out of the box
- ✅ **Type-safe mutations** with full TypeScript support
- ✅ **Advanced cache management** utilities
- ✅ **Zero configuration** required

## Features

- 🎯 **Three core hooks**: `useSWRCreate`, `useSWRUpdate`, `useSWRDelete`
- 🚀 **Optimistic updates**: Instant UI feedback with automatic error rollback
- 📦 **Tiny footprint**: ~3KB minified + gzipped
- 🔒 **Type-safe**: Full TypeScript support with generics
- 🛠️ **Cache utilities**: Batch operations with `mutateById`, `mutateByGroup`, `resetCache`
- 🔑 **Structured keys**: Uses typed `SWRKey` objects for enhanced cache management
- ⚡ **Smart error handling**: Custom `MutationError` class with helpful context

## Installation

```bash
npm install swr-catalyst
```

```bash
pnpm add swr-catalyst
```

```bash
yarn add swr-catalyst
```

> **Note:** This library requires `react` and `swr` as peer dependencies. Make sure you have them installed in your project.

## Quick Start

### Basic CRUD Operations

```tsx
import { useSWRCreate, useSWRUpdate, useSWRDelete } from 'swr-catalyst';

// Create
const { trigger: createTodo, isMutating, error } = useSWRCreate(
  { id: 'todos', data: '/api/todos' },
  async (newTodo) => api.post('/todos', newTodo)
);

await createTodo({ title: 'Buy milk' });

// Update
const { trigger: updateTodo } = useSWRUpdate(
  { id: 'todos', data: '/api/todos' },
  async (id, data) => api.patch(`/todos/${id}`, data)
);

await updateTodo(1, { completed: true });

// Delete
const { trigger: deleteTodo } = useSWRDelete(
  { id: 'todos', data: '/api/todos' },
  async (id) => api.delete(`/todos/${id}`)
);

await deleteTodo(1);
```

### Optimistic Updates

Make your UI feel instant with optimistic updates:

```tsx
import { useSWRCreate } from 'swr-catalyst';

const { trigger: addTodo } = useSWRCreate(
  { id: 'todos', data: '/api/todos' },
  createTodoAPI,
  {
    optimisticUpdate: (currentTodos, newTodo) => [
      ...(currentTodos || []),
      { ...newTodo, id: `temp-${Date.now()}` }
    ],
    rollbackOnError: true // Automatically reverts on failure
  }
);

// UI updates immediately, syncs with server in background
await addTodo({ title: 'New task' });
```

### Loading and Error States

```tsx
import { useSWRCreate } from 'swr-catalyst';

function AddTodoForm() {
  const { trigger: addTodo, isMutating, error } = useSWRCreate(
    { id: 'todos', data: '/api/todos' },
    createTodoAPI
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    
    try {
      await addTodo({ title: formData.get('title') });
      e.currentTarget.reset();
    } catch (err) {
      // Error state is automatically updated
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input name="title" type="text" disabled={isMutating} />
      <button type="submit" disabled={isMutating}>
        {isMutating ? 'Adding...' : 'Add Todo'}
      </button>
      {error && <p className="error">Failed to add todo: {error.message}</p>}
    </form>
  );
}
```

### Error Handling

All hooks return a custom `MutationError` when mutations fail. This error class provides rich context and helpful methods for handling failures gracefully.

#### Properties

- `name`: Always `"MutationError"`
- `message`: Human-readable error description
- `context`: Object containing mutation details:
  - `operation`: The type of mutation (`"create"`, `"update"`, or `"delete"`)
  - `key`: The `SWRKey` that was being mutated
  - `data`: The payload data (for create/update operations)
  - `id`: The resource ID (for update/delete operations)
  - `timestamp`: When the error occurred (milliseconds since epoch)
- `originalError`: The underlying error that caused the failure
- `stack`: Error stack trace

#### Methods

**`getUserMessage(): string`**

Returns a user-friendly error message suitable for displaying in UI.

```typescript
const error = mutationError.getUserMessage();
// Returns: "Failed to add todos. Please try again."
```

**`isNetworkError(): boolean`**

Checks if the error was caused by network-related issues (Node/Axios error codes like `ECONNREFUSED`/`ERR_NETWORK`, `NetworkError`/`AbortError` names, timeouts, and browser fetch errors including Safari `"Load failed"`).

```typescript
if (error.isNetworkError()) {
  toast.error('Network error. Check your connection and try again.', {
    action: { label: 'Retry', onClick: handleRetry }
  });
}
```

**`isValidationError(): boolean`**

Checks if the error was caused by validation failures (HTTP `400`/`422` status, `VALIDATION_ERROR`/`UNPROCESSABLE_ENTITY` codes, or validation messages while ignoring false positives like `"Authentication required"` and `"Invalid JSON"`).

```typescript
if (error.isValidationError()) {
  // Show validation-specific message
  toast.error('Please check your input and try again.');
} else {
  // Show generic error with retry option
  toast.error('Something went wrong', { action: 'Retry' });
}
```

**`toJSON(): object`**

Serializes the error to a JSON-compatible object for logging and error tracking services.

```typescript
// Send to error tracking service
Sentry.captureException(mutationError.toJSON());

// Log for debugging
console.error('Mutation failed:', mutationError.toJSON());
```

**`isMutationError(error: unknown): error is MutationError`**

Type guard helper for narrowing unknown caught errors to `MutationError`:

```typescript
import { isMutationError } from 'swr-catalyst';

if (isMutationError(err)) {
  toast.error(err.getUserMessage());
}
```

#### Complete Example

```typescript
import { useSWRCreate, isMutationError } from 'swr-catalyst';

function TodoForm() {
  const { trigger, error } = useSWRCreate(
    { id: 'todos', data: '/api/todos' },
    createTodoAPI
  );

  const handleSubmit = async (data) => {
    try {
      await trigger(data);
    } catch (err) {
      if (isMutationError(err)) {
        // Use helper methods for better UX
        if (err.isNetworkError()) {
          toast.error('Network error. Please check your connection.');
        } else if (err.isValidationError()) {
          toast.error(err.getUserMessage());
        } else {
          // Generic error handling
          toast.error('Something went wrong. Please try again.');
        }
        
        // Log detailed error for debugging
        console.error('Mutation context:', err.context);
        console.error('Original error:', err.originalError);
      }
    }
  };

  // Or use the error state directly (typed as MutationError | null by default)
  if (error) {
    return <Alert>{error.getUserMessage()}</Alert>;
  }

  return <form onSubmit={handleSubmit}>...</form>;
}
```

## Key Structure

**Important:** swr-catalyst requires a specific key structure for all hooks and utilities to work properly.

### SWRKey Type

```typescript
type SWRKey<T = unknown> = {
  id: string;      // Required: Unique identifier for the cache entry
  group?: string;  // Optional: Group name for batch operations
  data: T;         // Required: The actual SWR key (URL, array, etc.)
} | null;
```

### Why Structured Keys?

The structured key format enables powerful cache management features:

- **`id`**: Allows `mutateById()` to update specific cache entries
- **`group`**: Enables `mutateByGroup()` to batch-update related caches
- **`data`**: The actual key passed to SWR's fetcher function

## Key Management

The library handles key stability internally using deep equality comparison, so you don't need to wrap the key object yourself. The `useStableKey` hook automatically detects when values change, even for complex nested objects.

```typescript
// ✅ Simple primitive value for data
const { trigger: createTodo } = useSWRCreate(
  { id: 'todos', data: '/api/todos' },
  createTodoAPI
);

// ✅ Complex object data - no useMemo needed!
// The library handles deep equality automatically
const { trigger: createTodo } = useSWRCreate(
  { id: 'todos', data: { url: '/api/todos', userId: user.id } },
  createTodoAPI
);

// ✅ Even deeply nested objects work automatically
const { trigger: createTodo } = useSWRCreate(
  { 
    id: 'todos', 
    data: { 
      url: '/api/todos', 
      params: { userId: user.id, filter: 'active' } 
    } 
  },
  createTodoAPI
);
```

## API Reference

This library exports a set of hooks and utility functions to streamline your data mutation workflow.

### Exported Types

`swr-catalyst` also exports its core TypeScript types from the package entrypoint:
`SWRKey`, `MutateOptions`, `CreateFunction`, `UpdateFunction`, `DeleteFunction`, `MutationOperation`, and `MutationErrorContext`.

### Hooks

#### `useSWRCreate(key, createFunction, options)`

A hook for creating new data. It handles optimistic updates, loading states, and revalidates the cache in the background upon success: `trigger` resolves as soon as `createFunction` succeeds, and the current data stays on screen during the refetch.

*   **`key`**: A `SWRKey` object that will be revalidated after creation.
*   **`createFunction`**: An async function `(data: TData) => Promise<TResult>` that performs the API call.
*   **`options`** (optional): Configuration for optimistic updates (`optimisticUpdate`, `rollbackOnError`).

**Returns:** `{ trigger, isMutating, error }` (`trigger` returns `Promise<TResult | undefined>`, `error` defaults to `MutationError | null`).

#### `useSWRUpdate(key, updateFunction, options)`

A hook for updating existing data.

*   **`key`**: A `SWRKey` object that will be revalidated after the update.
*   **`updateFunction`**: An async function `(id, data: TData) => Promise<TResult>` that performs the API call.
*   **`options`** (optional): Configuration for optimistic updates.

**Returns:** `{ trigger, isMutating, error }` (`trigger` returns `Promise<TResult | undefined>`, `error` defaults to `MutationError | null`).

#### `useSWRDelete(key, deleteFunction, options)`

A hook for deleting data.

*   **`key`**: A `SWRKey` object that will be revalidated after deletion.
*   **`deleteFunction`**: An async function `(id) => Promise<TResult>` that performs the API call.
*   **`options`** (optional): Configuration for optimistic updates.

**Returns:** `{ trigger, isMutating, error }` (`trigger` returns `Promise<TResult | undefined>`, `error` defaults to `MutationError | null`).

#### `useStableKey(key)`

A utility hook that memoizes an `SWRKey` using deep equality comparison. This prevents unnecessary re-renders in child components when a key's object reference changes but its values do not. It is used internally by all mutation hooks.

*   **`key`**: The `SWRKey` object to stabilize.

**Returns:** A memoized `SWRKey` with a stable reference.

### Utilities

#### `mutateById(ids, newData, options, scopedMutate)`

Mutates all SWR cache entries whose key `id` matches one or more provided IDs.

*   **`ids`**: A single ID string or an array of IDs.
*   **`newData`** (optional): The new data to set for the matched keys (supports falsy values like `0`, `false`, `""`, `null`). If omitted (`undefined`), matching keys are refetched and keep their current data on screen meanwhile.
*   **`options`** (optional): SWR mutator options (`revalidate`, `populateCache`, etc.). Without `newData`, `{ revalidate: false }` clears the matching keys.
*   **`scopedMutate`** (optional): Scoped `mutate` from `useSWRConfig()` when targeting a custom `<SWRConfig provider={...}>` cache (defaults to SWR's global `mutate`).

**Example:**
```typescript
// Refetch all caches related to 'user' and 'profile' in parallel.
// Resolves when the refetch of mounted keys finishes.
await mutateById(['user', 'profile']);
```

#### `mutateByGroup(groups, newData, options, scopedMutate)`

Mutates all SWR cache entries whose key `group` matches one or more provided group names.

*   **`groups`**: A single group string or an array of groups.
*   **`newData`** (optional): The new data to set for the matched keys (supports falsy values). If omitted (`undefined`), matching keys are refetched and keep their current data on screen meanwhile.
*   **`options`** (optional): SWR mutator options. Without `newData`, `{ revalidate: false }` clears the matching keys.
*   **`scopedMutate`** (optional): Scoped `mutate` from `useSWRConfig()` for custom cache providers.

**Example:**
```typescript
// Refetch every cache in the 'user-data' group
await mutateByGroup('user-data');

// Update all caches in the 'user-data' group without revalidating
await mutateByGroup('user-data', updatedData, { revalidate: false });
```

#### `resetCache(preservedKeys, scopedMutate, options)`

Clears the entire SWR cache, with an option to preserve specific entries by their `id`.

*   **`preservedKeys`** (optional): A single ID string or an array of IDs to exclude from the reset.
*   **`scopedMutate`** (optional): Scoped `mutate` from `useSWRConfig()` for custom cache providers.
*   **`options`** (optional): `{ revalidate: true }` refetches mounted keys after clearing them (default: `false`, which leaves mounted screens empty).

**Example:**
```typescript
// On logout, clear all data except for public content
await resetCache(['public-posts', 'app-config']);

// On tenant switch, clear and refetch what is on screen.
// Update the session first: the refetch uses the current one.
await updateSession({ companyId });
await resetCache(['me', 'userCompanies'], undefined, { revalidate: true });
```

#### `to(promise)`

Wraps any promise and converts it into a discriminated `[data, error]` tuple (`Promise<[T, null] | [null, TError]>`), inspired by Go's error handling style. Checking `if (error !== null)` automatically narrows `data` to `T`.

*   **Returns:** A promise that always resolves with `[data, null]` on success or `[null, error]` on failure.

**Example:**
```tsx
import { to } from 'swr-catalyst';

const [result, error] = await to(createTodo({ title: 'New item' }));

if (error !== null) {
  console.error('Mutation failed:', error);
  return;
}
// `result` is narrowed automatically here
```

#### `swrMutate(mutate, key, data, options)`

A type-safe wrapper around SWR's `mutate` function that correctly handles the structured `SWRKey` object (and safely no-ops for `null` keys).

*   **`mutate`**: The `mutate` function from `useSWRConfig()`.
*   **`key`**: The `SWRKey` to mutate (or `null`).
*   **`data`** (optional): The new data to update the cache with. If omitted (`undefined`), the key is refetched and keeps its current data on screen meanwhile.
*   **`options`** (optional): Boolean (`shouldRevalidate`) or SWR `MutatorOptions` object. Without `data`, `false` clears the key.

**Example:**
```typescript
// Perform an optimistic update without revalidation
await swrMutate(mutate, key, optimisticData, false);
```

#### `extractSWRKey(cacheKey)`

Safely extracts a typed `SWRKey` object from any SWR cache key. Supports direct objects, SWR's serialized `stableHash` format (`#...`), and JSON fallback strings.

*   **`cacheKey`**: The SWR cache key to extract from (object or serialized string).

**Returns:** A parsed `SWRKey` object or `null` if extraction fails.

**Example:**
```typescript
import { extractSWRKey } from 'swr-catalyst';

// From serialized cache key
const key = extractSWRKey(cacheKey);
if (key) {
  console.log(key.id, key.data);
}
```

#### `swrGetCache(cache, key)`

A type-safe wrapper around SWR's `cache.get()` method that serializes the structured `SWRKey` object via `unstable_serialize()` before reading from SWR's cache `Map`.

*   **`cache`**: The `cache` object from `useSWRConfig()`.
*   **`key`**: The `SWRKey` to look up (or `null`).

**Returns:** The SWR cache `State` entry (`{ data, error, isValidating, isLoading }`) or `undefined`.

**Example:**
```typescript
const { cache } = useSWRConfig();
const entry = swrGetCache(cache, { id: 'todos', data: '/api/todos' });
const cachedTodos = entry?.data;
```

## Demo App

This repository includes a runnable demo in `examples/demo` that showcases:
- `useSWRCreate`, `useSWRUpdate`, `useSWRDelete`
- Optimistic updates with rollback
- `MutationError` inspection helpers
- Cache utilities: `mutateById`, `mutateByGroup`, `resetCache`
- Utility helpers: `swrMutate`, `swrGetCache`, `extractSWRKey`, `to`
- `useStableKey` behavior with object keys
- Scenario presets (`happy path`, `validation`, `network slow`)
- Data mode switching (`inMemory` direct calls or `msw` fetch handlers)
- Action timeline with replay and cache diff viewer
- **100% E2E Coverage**: Full testing suite with Playwright, including visual regression and accessibility checks.

Run it locally:

```bash
npm run demo:dev
```

Build and preview:

```bash
npm run demo:build
npm run demo:preview
```

Detailed guide: `examples/demo/README.md`

## Bundle Size

| Package | Minified | Minified + Gzipped |
|---------|----------|-------------------|
| swr-catalyst (ESM) | ~10.8KB | ~3.0KB |

Zero dependencies beyond peer dependencies (`react` and `swr`).

## Contributing

Contributions are welcome! Please read our [Contributing Guide](CONTRIBUTING.md) for details.

## License

MIT © [Pedro Barbosa](https://github.com/pedroab0)

---

<div align="center">
Made with ❤️ for the SWR community
</div>
