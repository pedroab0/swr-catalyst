import { getDemoErrorMessage } from "@demo/utils/formatError";
import { isMutationError } from "swr-catalyst";

type ErrorInspectorProps = {
  error: unknown | null;
  onClear: () => void;
};

function getMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function serializeError(error: unknown): string {
  if (isMutationError(error)) {
    return JSON.stringify(error.toJSON(), null, 2);
  }

  if (error instanceof Error) {
    return JSON.stringify(
      {
        message: error.message,
        name: error.name,
        stack: error.stack,
      },
      null,
      2
    );
  }

  try {
    return JSON.stringify(error, null, 2);
  } catch {
    return String(error);
  }
}

export function ErrorInspector({ error, onClear }: ErrorInspectorProps) {
  if (!error) {
    return (
      <section className="panel">
        <h2>MutationError Inspector</h2>
        <p className="muted">
          In-screen guide: switch failure mode to <code>validation</code> or{" "}
          <code>network</code>, then run a mutation to populate this panel.
        </p>
        <p className="muted">No captured mutation error yet.</p>
      </section>
    );
  }

  const errorName = error instanceof Error ? error.name : "UnknownError";
  const isNetwork = isMutationError(error) ? error.isNetworkError() : false;
  const isValidation = isMutationError(error)
    ? error.isValidationError()
    : false;

  return (
    <section className="panel">
      <div className="panelHeader">
        <h2>MutationError Inspector</h2>
        <button onClick={onClear} type="button">
          Clear
        </button>
      </div>
      <p className="muted">
        This panel inspects MutationError instances and falls back cleanly for
        generic errors.
      </p>

      <dl className="detailsList">
        <div>
          <dt>Name</dt>
          <dd>{errorName}</dd>
        </div>
        <div>
          <dt>Message</dt>
          <dd>{getMessage(error)}</dd>
        </div>
        <div>
          <dt>User message</dt>
          <dd>{getDemoErrorMessage(error)}</dd>
        </div>
        <div>
          <dt>Network error?</dt>
          <dd>{isNetwork ? "yes" : "no"}</dd>
        </div>
        <div>
          <dt>Validation error?</dt>
          <dd>{isValidation ? "yes" : "no"}</dd>
        </div>
      </dl>

      <h3>Serialized error payload</h3>
      <pre>{serializeError(error)}</pre>
    </section>
  );
}
