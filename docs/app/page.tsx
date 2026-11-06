import Link from "next/link";
import { CopyCommand } from "./components/landing/copy-command";
import { HeroDemo } from "./components/landing/hero-demo";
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
      <circle cx="56" cy="52" r="6" fill="#FF5A1F" />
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
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <h1 className={styles.headline}>
              Train a model.
              <br />
              Get a typed client.
            </h1>
            <p className={styles.subhead}>
              Point tam at a dataset. It trains the model and hands your frontend team a typed
              Python and TypeScript client. No ML handoff doc.
            </p>
            <CopyCommand command={installCommand} />
          </div>

          <div className={styles.demoWrap}>
            <HeroDemo />
          </div>

          <div className={styles.heroLinks}>
            <Link href={docsHref} className={styles.textLink}>
              read the docs <span className={styles.linkArrow} aria-hidden="true">-&gt;</span>
            </Link>
          </div>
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
            <h2 className={styles.h2}>For teams.</h2>
          </div>

          <div className={styles.blocks}>
            <article className={styles.block}>
              <div className={styles.blockHeader}>
                <h3 className={styles.blockTitle}>the run is in the repo</h3>
                <span className={styles.tag}>soon</span>
              </div>
              <pre className={styles.snip}>
                <code>{`[run]
dataset = "./churn.csv"
task = "classification"
optimizer = "adamw"
seed = 42`}</code>
              </pre>
              <p className={styles.blockCaption}>Clone, run, get the same model.</p>
            </article>

            <article className={styles.block}>
              <div className={styles.blockHeader}>
                <h3 className={styles.blockTitle}>retrain on every PR</h3>
                <span className={styles.tag}>soon</span>
              </div>
              <div className={styles.pr}>
                <div className={styles.prHead}>
                  <span className={styles.prAvatar} aria-hidden="true" />
                  <span>tam commented on #42</span>
                </div>
                <table className={styles.prTable}>
                  <thead>
                    <tr>
                      <th scope="col">metric</th>
                      <th scope="col">main</th>
                      <th scope="col">this PR</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>accuracy</td>
                      <td>0.871</td>
                      <td>0.884</td>
                    </tr>
                    <tr>
                      <td>loss</td>
                      <td>0.302</td>
                      <td>0.287</td>
                    </tr>
                    <tr>
                      <td>train time</td>
                      <td>41s</td>
                      <td>44s</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className={styles.blockCaption}>Retrain on every PR that touches the data.</p>
            </article>

            <article className={styles.block}>
              <div className={styles.blockHeader}>
                <h3 className={styles.blockTitle}>the client is a dependency</h3>
                <span className={styles.tag}>soon</span>
              </div>
              <div className={styles.install}>
                <span className={styles.installPrompt} aria-hidden="true">
                  $
                </span>
                <code>npm i @acme/models</code>
              </div>
              <p className={styles.blockCaption}>
                Your frontend team installs the model like any dependency.
              </p>
            </article>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <div className={styles.titleRow}>
              <h2 className={styles.h2}>A card for every run.</h2>
              <span className={styles.tag}>soon</span>
            </div>
          </div>

          <div className={styles.runWrap}>
            <div className={styles.runCard}>
              <div className={styles.runTop}>
                <div className={styles.runBrand}>
                  <Mark className={styles.runBrandMark} />
                  <span>tam</span>
                </div>
                <div className={styles.runMeta}>
                  <span>churn.csv</span>
                  <span>8 epochs, 44s</span>
                </div>
              </div>

              <div className={styles.runMetrics}>
                <div className={styles.metric}>
                  <span className={styles.metricLabel}>accuracy</span>
                  <span className={styles.metricValue}>0.884</span>
                </div>
                <div className={styles.metric}>
                  <span className={styles.metricLabel}>loss</span>
                  <span className={styles.metricValue}>0.287</span>
                </div>
                <div className={styles.metric}>
                  <span className={styles.metricLabel}>epochs</span>
                  <span className={styles.metricValue}>8</span>
                </div>
                <div className={styles.metric}>
                  <span className={styles.metricLabel}>train time</span>
                  <span className={styles.metricValue}>44s</span>
                </div>
              </div>

              <div className={styles.runCurveWrap}>
                <svg className={styles.runCurve} viewBox="0 0 640 118" preserveAspectRatio="none">
                  <line className={styles.runCurveRule} x1="0" y1="116" x2="640" y2="116" />
                  <path
                    className={styles.runCurveLine}
                    d="M8 20C46 26 68 28 104 34C146 42 170 40 210 50C254 62 278 58 320 68C366 80 392 76 432 86C478 97 510 92 550 100C580 106 602 102 620 104"
                  />
                </svg>
                <span className={styles.runCurveDot} />
              </div>

              <div className={styles.runCommand}>
                <span className={styles.runCommandPrompt} aria-hidden="true">
                  $
                </span>
                <code>tam train --data ./churn.csv</code>
              </div>
            </div>
            <p className={styles.caption}>every run makes a card you can post.</p>
          </div>
        </section>

        <section className={styles.closing}>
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
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>Anything marked soon is not in the repo yet.</span>
          <div className={styles.footerLinks}>
            <Link href={docsHref} className={styles.footerLink}>
              docs
            </Link>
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
