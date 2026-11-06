import Link from "next/link";
import styles from "../information.module.css";

export const metadata = { title: "Blog" };

export default function BlogPage() {
  return <main className={styles.page}><header className={styles.nav}><div className={styles.navInner}><Link href="/" className={styles.brand}>tam</Link><nav className={styles.links}><Link href="/docs">docs</Link><Link href="/">home</Link></nav></div></header><article className={styles.content}><p className={styles.eyebrow}>Notes from tam</p><h1>What changed in the local workflow</h1><p className={styles.date}>2026-11-06</p><p className={styles.lede}>tam now has a clearer local path: faster tabular reads, bounded dataset queries, image classification, and an optional BYOK assistant in Studio.</p><h2>Data stays local by default</h2><p>Polars loads common tabular formats. DuckDB provides bounded, read-only previews directly against source files. Studio does not send dataset rows to the assistant automatically.</p><h2>Image classification is available</h2><p>Labelled image folders and manifests now train with the local image classifier. Audio and text training remain planned and are not presented as supported.</p><h2>What comes next</h2><p>We are focusing on reliable workflows, accurate documentation, and a Studio that makes local model work easier to understand.</p></article></main>;
}
