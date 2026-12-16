import { useState } from "react";

import "./styles.css";

/** Says "Copied" for a moment, so the click is not silent. */
export function CopyButton({ text }: { text: string | null }) {
  const [copied, setCopied] = useState(false);
  const onClick = () =>
    text &&
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => undefined
    );
  return (
    <button
      className="btn small copy"
      disabled={!text}
      onClick={onClick}
      type="button"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
