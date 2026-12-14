import { useTrackedAction } from "@demo/hooks/useTrackedAction";
import { appConfigKey, todosKey, todosSummaryKey } from "@demo/keys";
import type { AppEventInput, Todo } from "@demo/types";
import { useEffect, useRef, useState } from "react";
import { type Key, unstable_serialize, useSWRConfig } from "swr";
import {
  extractSWRKey,
  mutateByGroup,
  mutateById,
  resetCache,
  swrGetCache,
  swrMutate,
} from "swr-catalyst";

type UtilitiesSectionProps = {
  onActionEvent: (event: AppEventInput) => void;
  onMutationError: (error: unknown) => void;
};

function parseCommaSeparatedList(value: string): string[] {
  return value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function UtilitiesSection({
  onActionEvent,
  onMutationError,
}: UtilitiesSectionProps) {
  const { cache, mutate } = useSWRConfig();

  const [statusMessage, setStatusMessage] = useState(
    "No utility action executed yet."
  );
  const [cacheValue, setCacheValue] = useState("[]");
  const [serializedKey, setSerializedKey] = useState("");
  const [extractedKey, setExtractedKey] = useState("null");
  const [targetIdsInput, setTargetIdsInput] = useState("todos,todos-summary");
  const [targetGroupsInput, setTargetGroupsInput] = useState("tasks");
  const [injectedTitle, setInjectedTitle] = useState(
    "Injected via swrMutate()"
  );

  const injectedIdRef = useRef(-1000);

  const runTrackedUtility = useTrackedAction({
    category: "utilities",
    onActionEvent,
    onErrorStatus: (message) => {
      setStatusMessage(`Utility failed: ${message}`);
    },
    onMutationError,
    onSuccessStatus: (message) => {
      setStatusMessage(message);
    },
  });

  function readTodosFromCache(): Todo[] {
    const entry = swrGetCache(cache, todosKey);
    return Array.isArray(entry?.data) ? (entry.data as Todo[]) : [];
  }

  function readAndDisplayCache() {
    setCacheValue(JSON.stringify(readTodosFromCache(), null, 2));
  }

  async function revalidateById(idsOverride?: string[]) {
    const ids = idsOverride ?? parseCommaSeparatedList(targetIdsInput);
    if (ids.length === 0) {
      setStatusMessage("Provide at least one id (comma-separated).");
      return;
    }

    await runTrackedUtility({
      action: "mutateById revalidate",
      execute: async () => {
        await mutateById(ids, undefined, undefined, mutate);
        return ids;
      },
      payloadSummary: ids.join(", "),
      replayAction: async () => {
        await revalidateByIdRef.current(ids);
      },
      replayable: true,
      resultSummary: (result) =>
        `mutateById revalidated ${result.length} target id(s).`,
    });
  }

  async function revalidateByGroup(groupsOverride?: string[]) {
    const groups = groupsOverride ?? parseCommaSeparatedList(targetGroupsInput);
    if (groups.length === 0) {
      setStatusMessage("Provide at least one group (comma-separated).");
      return;
    }

    await runTrackedUtility({
      action: "mutateByGroup revalidate",
      execute: async () => {
        await mutateByGroup(groups, undefined, undefined, mutate);
        return groups;
      },
      payloadSummary: groups.join(", "),
      replayAction: async () => {
        await revalidateByGroupRef.current(groups);
      },
      replayable: true,
      resultSummary: (result) =>
        `mutateByGroup revalidated ${result.length} group(s).`,
    });
  }

  async function updateByIdWithoutRevalidate() {
    const currentTodos = readTodosFromCache();
    if (currentTodos.length === 0) {
      setStatusMessage("No cached todos to update. Load todos first.");
      return;
    }

    const nextTodos = currentTodos.map((todo) => ({
      ...todo,
      completed: true,
    }));

    await runTrackedUtility({
      action: "mutateById update without revalidate",
      execute: async () => {
        await mutateById("todos", nextTodos, { revalidate: false }, mutate);
        readAndDisplayCache();
        return nextTodos;
      },
      payloadSummary: `todos count=${currentTodos.length}`,
      replayAction: async () => {
        await updateByIdWithoutRevalidateRef.current();
      },
      replayable: true,
      resultSummary: (result) =>
        `mutateById wrote ${result.length} todos (all completed=true) without revalidation.`,
    });
  }

  async function writeWithSWRMutate(titleOverride?: string) {
    const currentTodos = readTodosFromCache();
    const resolvedTitle =
      (titleOverride ?? injectedTitle).trim() || "Injected via swrMutate()";
    injectedIdRef.current -= 1;

    const optimisticTodo: Todo = {
      completed: false,
      id: injectedIdRef.current,
      optimistic: true,
      title: resolvedTitle,
    };

    await runTrackedUtility({
      action: "swrMutate write",
      execute: async () => {
        await swrMutate(
          mutate,
          todosKey,
          [...currentTodos, optimisticTodo],
          false
        );
        readAndDisplayCache();
        return optimisticTodo;
      },
      payloadSummary: JSON.stringify(optimisticTodo),
      replayAction: async () => {
        await writeWithSWRMutateRef.current(resolvedTitle);
      },
      replayable: true,
      resultSummary: (result) =>
        `swrMutate wrote optimistic todo #${result.id}.`,
    });
  }

  async function preserveConfigAndResetCache() {
    await runTrackedUtility({
      action: "resetCache preserve app-config",
      execute: async () => {
        await resetCache(["app-config"], mutate);
        await Promise.all([mutate(todosKey), mutate(todosSummaryKey)]);
        readAndDisplayCache();
        return true;
      },
      payloadSummary: "preserve=app-config",
      resultSummary: () =>
        "resetCache cleared entries except app-config and refetched todo caches.",
    });
  }

  async function runBatchScenario(
    idsOverride?: string[],
    groupsOverride?: string[]
  ) {
    const ids = idsOverride ?? parseCommaSeparatedList(targetIdsInput);
    const groups = groupsOverride ?? parseCommaSeparatedList(targetGroupsInput);

    if (ids.length === 0 && groups.length === 0) {
      setStatusMessage("Provide at least one id or group for batch scenario.");
      return;
    }

    await runTrackedUtility({
      action: "Run utilities batch scenario",
      execute: async () => {
        if (ids.length > 0) {
          await mutateById(ids, undefined, undefined, mutate);
        }

        if (groups.length > 0) {
          await mutateByGroup(groups, undefined, undefined, mutate);
        }

        readAndDisplayCache();

        return {
          groups,
          ids,
        };
      },
      payloadSummary: `ids=[${ids.join(", ")}], groups=[${groups.join(", ")}]`,
      replayAction: async () => {
        await runBatchScenarioRef.current(ids, groups);
      },
      replayable: true,
      resultSummary: (result) =>
        `Batch scenario finished for ${result.ids.length} id(s) and ${result.groups.length} group(s).`,
    });
  }

  const revalidateByIdRef = useRef(revalidateById);
  const revalidateByGroupRef = useRef(revalidateByGroup);
  const updateByIdWithoutRevalidateRef = useRef(updateByIdWithoutRevalidate);
  const writeWithSWRMutateRef = useRef(writeWithSWRMutate);
  const runBatchScenarioRef = useRef(runBatchScenario);

  useEffect(() => {
    revalidateByIdRef.current = revalidateById;
    revalidateByGroupRef.current = revalidateByGroup;
    updateByIdWithoutRevalidateRef.current = updateByIdWithoutRevalidate;
    writeWithSWRMutateRef.current = writeWithSWRMutate;
    runBatchScenarioRef.current = runBatchScenario;
  });

  function parseSerializedKey() {
    const serialized = unstable_serialize(todosSummaryKey as Key);
    const extracted = extractSWRKey(serialized);

    setSerializedKey(serialized);
    setExtractedKey(JSON.stringify(extracted, null, 2));

    onActionEvent({
      action: "extractSWRKey parse",
      category: "utilities",
      payloadSummary: "todos-summary",
      resultSummary: "Serialized key parsed with extractSWRKey.",
      status: "info",
    });

    setStatusMessage("Serialized key parsed with extractSWRKey.");
  }

  function inspectConfigCache() {
    const configEntry = swrGetCache(cache, appConfigKey);
    const message = `Config cache entry: ${JSON.stringify(configEntry ?? null, null, 2)}`;

    setStatusMessage(message);

    onActionEvent({
      action: "Inspect app-config cache",
      category: "utilities",
      resultSummary: "Read app-config cache entry.",
      status: "info",
    });
  }

  return (
    <section className="panel">
      <h2>Utilities Demo</h2>
      <p className="muted">
        In-screen guide: set target ids/groups, run utilities top-to-bottom,
        then inspect timeline and cache diff to understand each effect.
      </p>
      <ul className="commentList">
        <li>
          <code>mutateById</code> can revalidate one id or multiple ids.
        </li>
        <li>
          <code>mutateByGroup</code> can target one group or multiple groups.
        </li>
        <li>
          Batch scenario combines id/group revalidation in one tracked run.
        </li>
        <li>
          <code>swrGetCache</code>, <code>swrMutate</code>, and{" "}
          <code>extractSWRKey</code> expose low-level cache behavior.
        </li>
      </ul>

      <div className="utilitiesActions">
        <div className="controls">
          <label>
            Target key ids
            <input
              onChange={(event) => setTargetIdsInput(event.target.value)}
              placeholder="todos,todos-summary"
              value={targetIdsInput}
            />
          </label>
          <label>
            Target groups
            <input
              onChange={(event) => setTargetGroupsInput(event.target.value)}
              placeholder="tasks"
              value={targetGroupsInput}
            />
          </label>
          <label>
            Injected todo title
            <input
              onChange={(event) => setInjectedTitle(event.target.value)}
              placeholder="Injected via swrMutate()"
              value={injectedTitle}
            />
          </label>
        </div>

        <div className="controls">
          <button
            onClick={async () => {
              await revalidateById();
            }}
            type="button"
          >
            mutateById revalidate
          </button>
          <button
            onClick={async () => {
              await revalidateByGroup();
            }}
            type="button"
          >
            mutateByGroup revalidate
          </button>
          <button
            onClick={async () => {
              await updateByIdWithoutRevalidate();
            }}
            type="button"
          >
            mutateById update
          </button>
          <button
            onClick={async () => {
              await writeWithSWRMutate();
            }}
            type="button"
          >
            swrMutate write
          </button>
          <button
            onClick={async () => {
              await preserveConfigAndResetCache();
            }}
            type="button"
          >
            resetCache preserve app-config
          </button>
          <button
            onClick={async () => {
              await runBatchScenario();
            }}
            type="button"
          >
            run batch scenario
          </button>
          <button onClick={readAndDisplayCache} type="button">
            swrGetCache read
          </button>
          <button onClick={parseSerializedKey} type="button">
            extractSWRKey parse
          </button>
          <button onClick={inspectConfigCache} type="button">
            inspect app-config cache
          </button>
        </div>
      </div>

      <p className="muted">{statusMessage}</p>

      <h3>todos cache (swrGetCache)</h3>
      <pre>{cacheValue}</pre>

      <h3>Serialized todos-summary key</h3>
      <pre>{serializedKey || "(click extractSWRKey parse)"}</pre>

      <h3>extractSWRKey output</h3>
      <pre>{extractedKey}</pre>
    </section>
  );
}
