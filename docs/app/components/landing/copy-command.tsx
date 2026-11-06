"use client";

import { useState } from "react";
import styles from "./landing.module.css";

export function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className={styles.commandRow}>
      <span className={styles.commandPrompt} aria-hidden="true">
        $
      </span>
      <code className={styles.commandText}>{command}</code>
      <button
        type="button"
        className={styles.copyButton}
        onClick={copy}
        aria-label={copied ? "Command copied" : "Copy command"}
      >
        {copied ? "copied" : "copy"}
      </button>
    </div>
  );
}
