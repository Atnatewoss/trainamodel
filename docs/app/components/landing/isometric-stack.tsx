import styles from "./landing.module.css";

const layers = [
  { index: "01", title: "DATASET", detail: "churn.csv", cy: 150, delay: "0s" },
  { index: "02", title: "TRAIN", detail: "model.pt", cy: 270, delay: "-1.4s" },
  { index: "03", title: "CLIENT", detail: "churn.ts", cy: 390, delay: "-2.8s" },
];

function plane(cy: number) {
  return `${80},${cy + 40} ${430},${cy - 70} ${620},${cy + 20} ${270},${cy + 130}`;
}

function leftEdge(cy: number) {
  return `${80},${cy + 40} ${270},${cy + 130} ${270},${cy + 144} ${80},${cy + 54}`;
}

function rightEdge(cy: number) {
  return `${270},${cy + 130} ${620},${cy + 20} ${620},${cy + 34} ${270},${cy + 144}`;
}

export function IsometricStack() {
  return (
    <svg
      className={styles.isoSvg}
      viewBox="0 0 700 620"
      role="img"
      aria-labelledby="iso-title iso-desc"
    >
      <title id="iso-title">An isometric stack of dataset, model, and client layers</title>
      <desc id="iso-desc">
        Three hairline isometric planes connected by neon signal lines: dataset in, train locally,
        generate a typed client.
      </desc>

      <defs>
        <radialGradient id="isoGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#b9ff3d" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#b9ff3d" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g className={styles.isoGrid} aria-hidden="true">
        {Array.from({ length: 13 }).map((_, index) => (
          <line
            key={`iso-grid-a-${index}`}
            x1={-260 + index * 92}
            y1={620}
            x2={100 + index * 92}
            y2={-20}
          />
        ))}
        {Array.from({ length: 13 }).map((_, index) => (
          <line
            key={`iso-grid-b-${index}`}
            x1={-260 + index * 92}
            y1={-20}
            x2={100 + index * 92}
            y2={620}
          />
        ))}
      </g>

      <ellipse cx="350" cy="548" rx="250" ry="38" fill="url(#isoGlow)" aria-hidden="true" />

      {layers.map((layer) => {
        const active = layer.index === "02";
        const topClass = active
          ? `${styles.isoPlane} ${styles.isoPlaneSignal}`
          : styles.isoPlane;

        return (
          <g
            key={layer.index}
            className={styles.isoLayer}
            style={{ animationDelay: layer.delay }}
          >
            <polygon points={leftEdge(layer.cy)} className={styles.isoEdge} />
            <polygon points={rightEdge(layer.cy)} className={styles.isoEdge} />
            <polygon points={plane(layer.cy)} className={topClass} />

            <text x="220" y={layer.cy + 78} className={styles.isoIndex}>
              {layer.index}
            </text>
            <text x="252" y={layer.cy + 78} className={styles.isoTitle}>
              {layer.title}
            </text>

            <rect
              x="456"
              y={layer.cy + 2}
              width="94"
              height="23"
              rx="4"
              className={styles.isoChip}
            />
            <text x="466" y={layer.cy + 17} className={styles.isoChipText}>
              {layer.detail}
            </text>

            <line
              x1="236"
              y1={layer.cy + 96}
              x2="406"
              y2={layer.cy + 17}
              className={styles.isoScan}
            />
            <circle cx="590" cy={layer.cy + 19} r="3" className={styles.isoNode} />

            {layer.index === "01" ? (
              <g className={styles.isoDataBars} aria-hidden="true">
                <line x1="284" y1={layer.cy + 84} x2="284" y2={layer.cy + 108} />
                <line x1="300" y1={layer.cy + 78} x2="300" y2={layer.cy + 108} />
                <line x1="316" y1={layer.cy + 71} x2="316" y2={layer.cy + 108} />
                <line x1="332" y1={layer.cy + 64} x2="332" y2={layer.cy + 108} />
              </g>
            ) : null}

            {layer.index === "02" ? (
              <g className={styles.isoNodes} aria-hidden="true">
                <line x1="300" y1={layer.cy + 94} x2="344" y2={layer.cy + 72} />
                <line x1="344" y1={layer.cy + 72} x2="390" y2={layer.cy + 79} />
                <line x1="344" y1={layer.cy + 72} x2="370" y2={layer.cy + 49} />
                <circle cx="300" cy={layer.cy + 94} r="2.5" />
                <circle cx="344" cy={layer.cy + 72} r="3" />
                <circle cx="390" cy={layer.cy + 79} r="2.5" />
                <circle cx="370" cy={layer.cy + 49} r="2.5" />
              </g>
            ) : null}

            {layer.index === "03" ? (
              <g className={styles.isoCodeLines} aria-hidden="true">
                <line x1="292" y1={layer.cy + 80} x2="360" y2={layer.cy + 80} />
                <line x1="304" y1={layer.cy + 90} x2="382" y2={layer.cy + 90} />
                <line x1="292" y1={layer.cy + 100} x2="344" y2={layer.cy + 100} />
              </g>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
