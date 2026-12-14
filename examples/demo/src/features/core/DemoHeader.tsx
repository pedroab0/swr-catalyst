import type {
  AppConfig,
  DemoDataMode,
  DemoScenario,
  FailureMode,
  TodosSummary,
} from "@demo/types";
import { getDemoErrorMessage } from "@demo/utils/formatError";

const MIN_DELAY_MS = 0;
const MAX_DELAY_MS = 3000;

function clampDelay(value: number): number {
  if (!Number.isFinite(value)) {
    return MIN_DELAY_MS;
  }
  return Math.min(MAX_DELAY_MS, Math.max(MIN_DELAY_MS, value));
}

type DemoHeaderProps = {
  appConfig?: AppConfig;
  configError: unknown;
  dataMode: DemoDataMode;
  keyPreview: string;
  onDataModeSelect: (mode: DemoDataMode) => void;
  onDelayChange: (delay: number) => void;
  onFailureModeChange: (mode: FailureMode) => void;
  onResetClick: () => void;
  scenario: DemoScenario;
  summary?: TodosSummary;
  summaryError: unknown;
  summaryLoading: boolean;
};

export function DemoHeader({
  scenario,
  dataMode,
  summary,
  summaryLoading,
  summaryError,
  appConfig,
  configError,
  keyPreview,
  onFailureModeChange,
  onDelayChange,
  onDataModeSelect,
  onResetClick,
}: DemoHeaderProps) {
  return (
    <header className="hero panel">
      <h1>swr-catalyst demo app</h1>
      <p>
        Single-page showcase for mutation hooks, stable keys, cache utilities,
        and error tooling with in-screen walkthrough text.
      </p>
      <p className="muted">
        Start with <code>Happy path</code>, run Hooks Demo CRUD, then use
        Utilities and inspect timeline/cache diff.
      </p>

      <div className="controls heroControls">
        <label>
          Failure mode
          <select
            onChange={(event) =>
              onFailureModeChange(event.target.value as FailureMode)
            }
            value={scenario.failureMode}
          >
            <option value="none">none</option>
            <option value="validation">validation</option>
            <option value="network">network</option>
          </select>
        </label>

        <label>
          Delay (ms)
          <input
            max={3000}
            min={0}
            onChange={(event) =>
              onDelayChange(clampDelay(Number(event.target.value)))
            }
            step={100}
            type="number"
            value={scenario.delayMs}
          />
        </label>

        <label>
          Data mode
          <select
            onChange={(event) =>
              onDataModeSelect(event.target.value as DemoDataMode)
            }
            value={dataMode}
          >
            <option value="inMemory">inMemory (direct functions)</option>
            <option value="msw">msw (fetch + mock service worker)</option>
          </select>
        </label>

        <button onClick={onResetClick} type="button">
          Reset demo state
        </button>
      </div>

      <dl className="stats">
        <div>
          <dt>Total</dt>
          <dd>{summaryLoading ? "-" : (summary?.total ?? 0)}</dd>
        </div>
        <div>
          <dt>Completed</dt>
          <dd>{summaryLoading ? "-" : (summary?.completed ?? 0)}</dd>
        </div>
        <div>
          <dt>Pending</dt>
          <dd>{summaryLoading ? "-" : (summary?.pending ?? 0)}</dd>
        </div>
        <div>
          <dt>Config env</dt>
          <dd>{appConfig?.environment ?? "-"}</dd>
        </div>
      </dl>

      {summaryError ? (
        <p className="error">
          Summary error: {getDemoErrorMessage(summaryError)}
        </p>
      ) : null}
      {configError ? (
        <p className="error">
          Config error: {getDemoErrorMessage(configError)}
        </p>
      ) : null}

      <h2>Structured keys (SWRKey)</h2>
      <pre>{keyPreview}</pre>
    </header>
  );
}
