import Link from "next/link";
import styles from "../information.module.css";

export const metadata = { title: "Security" };

export default function SecurityPage() {
  return <main className={styles.page}><header className={styles.nav}><div className={styles.navInner}><Link href="/" className={styles.brand}>tam</Link><nav className={styles.links}><Link href="/docs">docs</Link><Link href="/privacy">privacy</Link></nav></div></header><article className={styles.content}><p className={styles.eyebrow}>Security</p><h1>Report vulnerabilities privately.</h1><p className={styles.lede}>Do not file public issues for suspected vulnerabilities that could expose users or local data.</p><h2>What to include</h2><ul><li>tam version and operating system</li><li>the affected command or route</li><li>reproduction steps and impact</li><li>any suggested mitigation</li></ul><h2>Scope</h2><p>Focus reports on tam source code, the local API, Studio, generated clients, and documentation infrastructure.</p><h2>Response</h2><p>Maintainers will acknowledge a report, assess the impact, and coordinate a fix before public disclosure when appropriate.</p></article></main>;
}
