import { formatDateLabel, formatMinutes } from "../utils.js";

export default function DailyChart({ data, days = 30, subject = "" }) {
  const scope = subject ? ` · ${subject}` : "";
  return (
    <article className="card chart-card">
      <div className="card-header">
        <div>
          <h2>Daily focus</h2>
          <p>
            Focused minutes per day, last {days} days{scope}
          </p>
        </div>
        <span className="legend">
          <span className="legend-dot" />
          Minutes
        </span>
      </div>

      {!data.length ? (
        <div className="empty-mini">
          <strong>No data yet</strong>
          Start a session to see your daily focus.
        </div>
      ) : (
        <DailyChartSvg data={data} />
      )}
    </article>
  );
}

function DailyChartSvg({ data }) {
  const W = 720;
  const H = 260;
  const padL = 46;
  const padR = 14;
  const padT = 18;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxSeconds = Math.max(...data.map((d) => d.focused_seconds), 0);
  const rawMaxMin = maxSeconds / 60;
  const step = rawMaxMin <= 30 ? 10 : rawMaxMin <= 90 ? 20 : rawMaxMin <= 240 ? 60 : 120;
  const maxMinutes = Math.max(step, Math.ceil(rawMaxMin / step) * step);

  const yOf = (minutes) => padT + innerH - (minutes / maxMinutes) * innerH;
  const ticks = 4;
  const n = data.length;
  const slot = innerW / n;
  const barW = Math.max(3, Math.min(20, slot * 0.62));

  const grid = [];
  for (let i = 0; i <= ticks; i++) {
    const value = (maxMinutes / ticks) * i;
    const y = yOf(value);
    const label = value >= 60 && value % 60 === 0 ? `${value / 60}h` : `${Math.round(value)}m`;
    grid.push(
      <g key={`grid-${i}`}>
        <line className="chart-grid-line" x1={padL} y1={y} x2={W - padR} y2={y} />
        <text className="chart-axis-text" x={padL - 8} y={y + 4} textAnchor="end">
          {label}
        </text>
      </g>
    );
  }

  const bars = data.map((d, i) => {
    const mins = d.focused_seconds / 60;
    const x = padL + i * slot + (slot - barW) / 2;
    const y = yOf(mins);
    const h = Math.max(0, padT + innerH - y);
    const tip = `${d.date}: ${formatMinutes(d.focused_seconds)}`;
    const isZero = h <= 0;
    return (
      <rect
        key={d.date}
        className={`chart-bar${isZero ? " zero" : ""}`}
        x={x}
        y={isZero ? padT + innerH - 2 : y}
        width={barW}
        height={isZero ? 2 : Math.max(2, h)}
        rx={Math.min(5, barW / 2)}
      >
        <title>{tip}</title>
      </rect>
    );
  });

  const labels = data.map((d, i) => {
    if (i % 5 !== 0 && i !== n - 1) return null;
    const cx = padL + i * slot + slot / 2;
    return (
      <text key={`label-${d.date}`} className="chart-axis-text" x={cx} y={H - 10} textAnchor="middle">
        {formatDateLabel(d.date)}
      </text>
    );
  });

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily focused minutes bar chart">
        <defs>
          <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7c6bf2" />
            <stop offset="100%" stopColor="#4f4fd0" />
          </linearGradient>
        </defs>
        {grid}
        {bars}
        {labels}
        {maxSeconds === 0 && (
          <text
            className="chart-empty-text"
            x={padL + innerW / 2}
            y={padT + innerH / 2 - 8}
            textAnchor="middle"
          >
            No focus time in the selected range yet
          </text>
        )}
      </svg>
    </div>
  );
}
