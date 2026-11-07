import Link from "next/link";
import { CopyCommand } from "./components/landing/copy-command";
import { HeroDemo } from "./components/landing/hero-demo";
import { IsometricStack } from "./components/landing/isometric-stack";
import { ThemeToggle } from "./components/landing/theme-toggle";
import styles from "./components/landing/landing.module.css";

export const revalidate = 3600;

const docsHref = "/docs";
const repoHref = "https://github.com/Atnatewoss/trainamodel";
const installCommand = "uvx tam train --data ./churn.csv";

type GitHubRepo = { stargazers_count?: unknown };

async function getStars(): Promise<number | null> {
  try {
    const response = await fetch("https://api.github.com/repos/Atnatewoss/trainamodel", {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 3600 },
    });
    if (!response.ok) return null;
    const repo = (await response.json()) as GitHubRepo;
    return typeof repo.stargazers_count === "number" ? repo.stargazers_count : null;
  } catch {
    return null;
  }
}

function formatStars(count: number) {
  if (count < 1000) return String(count);
  const value = count / 1000;
  return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, "")}k`;
}

function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 60" className={className} aria-hidden="true" focusable="false">
      <path
        d="M4 4C12 4 16 40 30 47C38 51 46 52 56 52"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="56" cy="52" r="6" fill="#b9ff3d" />
    </svg>
  );
}

function StarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true" focusable="false">
      <path
        d="M8 1.2l1.9 4.1 4.5.5-3.4 3 1 4.4L8 11 4 13.2l1-4.4-3.4-3 4.5-.5z"
        fill="currentColor"
      />
    </svg>
  );
}

export default async function Home() {
  const stars = await getStars();

  return (
    <div className={styles.page}>
      <header className={styles.nav}>
        <div className={styles.navInner}>
          <Link href="/" className={styles.brand} aria-label="tam home">
            <Mark className={styles.brandMark} />
            <span>tam</span>
          </Link>

          <nav className={styles.navRight} aria-label="Primary">
            <Link href={docsHref} className={styles.navLink}>
              docs
            </Link>
            <Link href="/blog" className={styles.navLink}>
              blog
            </Link>
            <a
              href={repoHref}
              className={styles.navLink}
              target="_blank"
              rel="noreferrer"
              aria-label={stars === null ? "tam on GitHub" : `tam on GitHub, ${stars} stars`}
            >
              <StarIcon className={styles.starIcon} />
              <span>github</span>
              {stars !== null ? <span className={styles.starCount}>{formatStars(stars)}</span> : null}
            </a>
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <main>
        <section className={styles.heroSection}>
          <div className={styles.hero}>
            <div className={styles.heroCopy}>
              <p className={styles.eyebrow}>
                <span className={styles.eyebrowDot} aria-hidden="true" />
                LOCAL MODEL INFRASTRUCTURE
              </p>
              <h1 className={styles.headline}>
                Train a model.
                <br />
                <span className={styles.signalText}>Get a typed client.</span>
              </h1>
              <p className={styles.subhead}>
                Point tam at a dataset. It trains the model and hands your frontend team a typed
                Python and TypeScript client. No ML handoff doc.
              </p>
              <CopyCommand command={installCommand} />
              <div className={styles.heroLinks}>
                <Link href={docsHref} className={styles.textLink}>
                  read the docs <span className={styles.linkArrow} aria-hidden="true">-&gt;</span>
                </Link>
                <a href={repoHref} className={styles.textLink} target="_blank" rel="noreferrer">
                  source on github <span className={styles.linkArrow} aria-hidden="true">-&gt;</span>
                </a>
              </div>
            </div>

            <div className={styles.isoWrap}>
              <IsometricStack />
            </div>
          </div>

          <div className={styles.heroRail} aria-label="Workflow">
            <span><i aria-hidden="true" /> dataset in</span>
            <span><i aria-hidden="true" /> model out</span>
            <span><i aria-hidden="true" /> client typed</span>
            <span className={styles.heroRailNote}>every layer runs on your machine</span>
          </div>
        </section>

        <section className={styles.demoSection}>
          <div className={styles.demoHead}>
            <span>PRODUCT SURFACE / PREVIEW</span>
            <span>churn.csv · typed client</span>
          </div>
          <HeroDemo />
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div className={styles.titleRow}>
              <h2 className={styles.h2}>Dataset in, client out.</h2>
              <span className={styles.tag}>preview</span>
            </div>
          </div>

          <div className={styles.split}>
            <div className={styles.panel}>
              <div className={styles.panelHead}>
                <span>churn.csv</span>
                <span>5,000 rows</span>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.csv}>
                  <caption className={styles.srOnly}>The first rows of churn.csv</caption>
                  <thead>
                    <tr>
                      <th scope="col">tenure</th>
                      <th scope="col">plan</th>
                      <th scope="col">seats</th>
                      <th scope="col">churn</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>14</td>
                      <td>pro</td>
                      <td>5</td>
                      <td>stay</td>
                    </tr>
                    <tr>
                      <td>3</td>
                      <td>starter</td>
                      <td>1</td>
                      <td>leave</td>
                    </tr>
                    <tr>
                      <td>27</td>
                      <td>pro</td>
                      <td>12</td>
                      <td>stay</td>
                    </tr>
                    <tr>
                      <td>8</td>
                      <td>starter</td>
                      <td>2</td>
                      <td>leave</td>
                    </tr>
                    <tr>
                      <td>22</td>
                      <td>enterprise</td>
                      <td>9</td>
                      <td>stay</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className={styles.panel}>
              <div className={styles.panelHead}>
                <span>generated</span>
                <span>churn.ts</span>
              </div>
              <pre className={styles.codePre}>
                <code>{`import { churn } from "@acme/models";

const p = await churn.predict({
  tenure: 14,
  plan: "pro",
  seats: 5,
});

`}<span className={styles.codeComment}>{`// p.label: "stay" | "leave"
// p.confidence: number`}</span></code>
              </pre>
            </div>
          </div>

          <p className={styles.caption}>
            The types come from your data. Rename a column and the build breaks, not production.
          </p>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className={styles.h2}>A local workflow you can inspect.</h2>
            <p className={styles.lead}>Use the CLI or Studio for the same local data, model files, and API.</p>
          </div>
          <div className={styles.blocks}>
            <article className={styles.block}><h3 className={styles.blockTitle}>Bring local data</h3><p className={styles.blockCaption}>CSV, TSV, JSON, JSONL, Parquet, XLSX, and labelled image folders are supported.</p></article>
            <article className={styles.block}><h3 className={styles.blockTitle}>Train on your machine</h3><p className={styles.blockCaption}>Run local tabular or image classification with visible outputs and saved model metadata.</p></article>
            <article className={styles.block}><h3 className={styles.blockTitle}>Use the result</h3><p className={styles.blockCaption}>Generate Python or TypeScript clients, or use the local FastAPI server directly.</p></article>
          </div>
        </section>

        <section className={styles.closingSection}>
          <div className={styles.closing}>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              READY WHEN YOU ARE
            </p>
            <h2 className={styles.closingTitle}>Point it at your data.</h2>
            <CopyCommand command={installCommand} />
            <div className={styles.closingActions}>
              <a href={repoHref} className={styles.primaryButton} target="_blank" rel="noreferrer">
                <StarIcon className={styles.starIcon} />
                <span>star on github</span>
              </a>
              <Link href={docsHref} className={styles.textLink}>
                read the docs <span className={styles.linkArrow} aria-hidden="true">-&gt;</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>Local-first model training for developers.</span>
          <div className={styles.footerLinks}>
            <Link href={docsHref} className={styles.footerLink}>
              docs
            </Link>
            <Link href="/blog" className={styles.footerLink}>blog</Link>
            <Link href="/security" className={styles.footerLink}>security</Link>
            <Link href="/privacy" className={styles.footerLink}>privacy</Link>
            <Link href="/terms" className={styles.footerLink}>terms</Link>
            <a href={repoHref} className={styles.footerLink} target="_blank" rel="noreferrer">
              github
            </a>
            <a
              href="https://opensource.org/license/mit"
              className={styles.footerLink}
              target="_blank"
              rel="noreferrer"
            >
              MIT
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
