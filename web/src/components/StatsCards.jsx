import { formatDuration } from "../utils.js";

export default function StatsCards({ daily, sessions }) {
  const today = new Date().toISOString().slice(0, 10);
  const todayEntry = daily.find((d) => d.date === today);
  const todaySeconds = todayEntry ? todayEntry.focused_seconds : 0;
  const totalSeconds = daily.reduce((sum, d) => sum + d.focused_seconds, 0);
  const activeCount = sessions.filter(
    (s) => s.status === "running" || s.status === "paused"
  ).length;

  const cards = [
    {
      label: "Today",
      value: formatDuration(todaySeconds),
      note: "Focused time today (UTC)",
      tint: "tint-indigo",
      icon: (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      ),
    },
    {
      label: "Last 30 days",
      value: formatDuration(totalSeconds),
      note: "Total focused time",
      tint: "tint-violet",
      icon: (
        <>
          <path d="M4 19V5" />
          <path d="M4 19h16" />
          <path d="M7 15l3-4 3 2 4-6" />
        </>
      ),
    },
    {
      label: "Sessions",
      value: String(sessions.length),
      note: "Total tracked sessions",
      tint: "tint-teal",
      icon: (
        <>
          <rect x="4" y="5" width="16" height="14" rx="3" />
          <path d="M8 10h8M8 14h5" />
        </>
      ),
    },
    {
      label: "Active",
      value: String(activeCount),
      note: "Running or paused",
      tint: "tint-amber",
      icon: <path d="M13 3L4 14h6l-1 7 9-11h-6l1-7z" />,
    },
  ];

  return (
    <section className="stats-grid" aria-label="Summary">
      {cards.map((c) => (
        <article className="stat-card" key={c.label}>
          <div className={`stat-icon ${c.tint}`} aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {c.icon}
            </svg>
          </div>
          <div className="stat-label">{c.label}</div>
          <div className="stat-value">{c.value}</div>
          <div className="stat-note">{c.note}</div>
        </article>
      ))}
    </section>
  );
}
