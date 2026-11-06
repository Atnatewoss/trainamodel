import Link from "next/link";
import styles from "../information.module.css";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return <main className={styles.page}><header className={styles.nav}><div className={styles.navInner}><Link href="/" className={styles.brand}>tam</Link><nav className={styles.links}><Link href="/docs">docs</Link><Link href="/security">security</Link></nav></div></header><article className={styles.content}><p className={styles.eyebrow}>Privacy</p><h1>tam is local-first.</h1><p className={styles.lede}>The tam CLI, API, models, and datasets run on your machine by default.</p><h2>Data</h2><p>tam stores its local model and dataset metadata under your local tam directory. It does not include a hosted account system or telemetry service.</p><h2>Studio assistant</h2><p>If you add an OpenAI API key, Studio retains it in browser session storage. The key is sent only with chat requests. Dataset rows are not attached automatically.</p><h2>Contact</h2><p>For a privacy question, open a GitHub issue with the environment and tam version involved.</p></article></main>;
}
