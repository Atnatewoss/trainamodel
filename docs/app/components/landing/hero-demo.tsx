"use client";

import { useEffect, useState, type ReactNode } from "react";
import styles from "./hero-demo.module.css";

const epochs = [
  ["01/06", "0.681"],
  ["02/06", "0.502"],
  ["03/06", "0.389"],
  ["04/06", "0.301"],
  ["05/06", "0.247"],
  ["06/06", "0.214"],
];

const terminalSteps: { delay: number; content: ReactNode }[] = [
  {
    delay: 0.2,
    content: (
      <>
        <span className={styles.prompt}>$</span> tam train --data ./churn.csv
      </>
    ),
  },
  {
    delay: 0.8,
    content: (
      <>
        <span className={styles.dim}>dataset</span> churn.csv <span className={styles.dim}>5,000 rows</span>
      </>
    ),
  },
  {
    delay: 1.3,
    content: (
      <>
        <span className={styles.dim}>task</span> classification
      </>
    ),
  },
  ...epochs.map(([epoch, loss], index) => ({
    delay: 2 + index * 0.55,
    content: (
      <>
        <span className={styles.dim}>epoch</span> {epoch} <span className={styles.dim}>loss</span> {loss}
      </>
    ),
  })),
  {
    delay: 7.2,
    content: (
      <>
        <span className={styles.dim}>saved</span> ~/.tam/models/churn
      </>
    ),
  },
];

const editorLines: { delay: number; code: string; tone?: "comment" }[] = [
  { delay: 2.4, code: 'import { churn } from "@acme/models";' },
  { delay: 2.4, code: "" },
  { delay: 2.7, code: "const p = await churn.predict({" },
  { delay: 3.0, code: "  tenure: 14," },
  { delay: 3.3, code: '  plan: "pro",' },
  { delay: 3.6, code: "  seats: 5," },
  { delay: 3.9, code: "});" },
  { delay: 3.9, code: "" },
  { delay: 9.0, code: '// p.label: "stay" | "leave"', tone: "comment" },
  { delay: 9.4, code: "// p.confidence: number", tone: "comment" },
];

export function HeroDemo() {
  const [cycle, setCycle] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (paused || reduced) return;
    const timer = window.setTimeout(() => setCycle((value) => value + 1), 12_000);
    return () => window.clearTimeout(timer);
  }, [cycle, paused, reduced]);

  return (
    <figure
      className={styles.figure}
      aria-label="Preview of tam training a churn model and generating a typed TypeScript client"
      data-paused={paused ? "true" : undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={styles.stage} key={cycle} aria-hidden="true">
        <div className={styles.frame}>
          <section className={styles.pane}>
            <header className={styles.paneHead}>
              <span>terminal</span>
              <span>churn.csv</span>
            </header>
            <div className={styles.terminalBody}>
              <div className={styles.terminalLines}>
                {terminalSteps.map((step, index) => (
                  <div
                    key={index}
                    className={styles.terminalLine}
                    style={{ animationDelay: `${step.delay}s` }}
                  >
                    {step.content}
                  </div>
                ))}
              </div>
              <div className={styles.curveWrap}>
                <div className={styles.curveLabels}>
                  <span>loss</span>
                  <span>0.214</span>
                </div>
                <svg className={styles.curve} viewBox="0 0 320 92" preserveAspectRatio="none">
                  <line className={styles.curveRule} x1="0" y1="91" x2="320" y2="91" />
                  <path
                    className={styles.curvePath}
                    pathLength="1"
                    d="M6 14C20 18 32 20 46 24C64 30 76 28 92 35C110 43 122 42 140 50C160 59 174 56 192 64C212 73 230 70 248 77C270 85 288 80 304 82"
                  />
                </svg>
                <span className={styles.curveDot} />
              </div>
            </div>
          </section>

          <section className={styles.pane}>
            <header className={styles.paneHead}>
              <span>editor</span>
              <span>churn.ts</span>
            </header>
            <div className={styles.editorBody}>
              <div className={styles.editorCode}>
                {editorLines.map((line, index) => (
                  <div
                    key={index}
                    className={styles.codeLine}
                    style={{ animationDelay: `${line.delay}s` }}
                  >
                    <span className={styles.gutter}>{index + 1}</span>
                    <span className={line.tone === "comment" ? styles.comment : undefined}>
                      {line.code}
                      {index === 4 ? <span className={styles.caret} /> : null}
                    </span>
                  </div>
                ))}
              </div>
              <div className={styles.autocomplete}>
                <div className={styles.autoTitle}>plan</div>
                <div className={`${styles.autoItem} ${styles.autoActive}`}>
                  <span>&quot;pro&quot;</span>
                  <span className={styles.autoType}>string</span>
                </div>
                <div className={styles.autoItem}>
                  <span>&quot;starter&quot;</span>
                  <span className={styles.autoType}>string</span>
                </div>
                <div className={styles.autoItem}>
                  <span>&quot;enterprise&quot;</span>
                  <span className={styles.autoType}>string</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
      <figcaption className={styles.caption}>
        A 12 second loop. Hover to pause. <span className={styles.demoTag}>preview</span>
      </figcaption>
    </figure>
  );
}
