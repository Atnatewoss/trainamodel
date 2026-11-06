import Link from "next/link";
import styles from "../information.module.css";

export const metadata = { title: "Terms" };

export default function TermsPage() {
  return <main className={styles.page}><header className={styles.nav}><div className={styles.navInner}><Link href="/" className={styles.brand}>tam</Link><nav className={styles.links}><Link href="/docs">docs</Link><Link href="/privacy">privacy</Link></nav></div></header><article className={styles.content}><p className={styles.eyebrow}>Terms</p><h1>Use tam responsibly.</h1><p className={styles.lede}>tam is open-source software provided under the repository license.</p><h2>Your responsibility</h2><p>You are responsible for the data, models, providers, and environments you use with tam. Validate model output before using it in a production decision.</p><h2>Third-party services</h2><p>Optional integrations, including the Studio assistant, are subject to the terms and policies of their providers.</p><h2>Availability</h2><p>Features documented as planned or experimental are not commitments. Check the status page before relying on a workflow.</p></article></main>;
}
