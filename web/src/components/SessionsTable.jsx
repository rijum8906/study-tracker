import { formatDateTime, formatDuration } from "../utils.js";

const DEFAULT_FILTERS = {
  q: "",
  status: "",
  subject: "",
  range: "all",
  sort: "newest",
};

function hasActiveFilters(filters) {
  return (
    filters.q.trim() !== "" ||
    filters.status !== "" ||
    filters.subject !== "" ||
    filters.range !== "all" ||
    filters.sort !== "newest"
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5-11-6.5z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <rect x="7" y="5" width="3.5" height="14" rx="1" />
      <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12" />
    </svg>
  );
}

export default function SessionsTable({
  sessions,
  details,
  subjects = [],
  filters = DEFAULT_FILTERS,
  onFiltersChange,
  onAction,
  onNewSession,
}) {
  function update(key, value) {
    onFiltersChange({ ...filters, [key]: value });
  }

  function clearFilters() {
    onFiltersChange({ ...DEFAULT_FILTERS });
  }

  const active = hasActiveFilters(filters);

  return (
    <section className="card table-card" aria-label="Sessions">
      <div className="card-header table-header">
        <div>
          <h2>Study sessions</h2>
          <p>
            {sessions.length} {sessions.length === 1 ? "session" : "sessions"}
            {active ? " match your filters" : ""}
          </p>
        </div>
        <div className="table-tools">
          <button className="btn primary" type="button" onClick={onNewSession}>
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            New session
          </button>
        </div>
      </div>

      <div className="filter-bar" role="group" aria-label="Session filters">
        <input
          className="filter-search"
          type="search"
          placeholder="Search name, topic, or subject"
          aria-label="Search sessions"
          maxLength={120}
          autoComplete="off"
          value={filters.q}
          onChange={(e) => update("q", e.target.value)}
        />
        <label className="select-wrap">
          <span className="sr-only">Filter by status</span>
          <select value={filters.status} onChange={(e) => update("status", e.target.value)}>
            <option value="">All statuses</option>
            <option value="created">Created</option>
            <option value="running">Running</option>
            <option value="paused">Paused</option>
            <option value="ended">Ended</option>
          </select>
        </label>
        <label className="select-wrap">
          <span className="sr-only">Filter by subject</span>
          <select value={filters.subject} onChange={(e) => update("subject", e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="select-wrap">
          <span className="sr-only">Filter by date</span>
          <select value={filters.range} onChange={(e) => update("range", e.target.value)}>
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        </label>
        <label className="select-wrap">
          <span className="sr-only">Sort sessions</span>
          <select value={filters.sort} onChange={(e) => update("sort", e.target.value)}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name A–Z</option>
          </select>
        </label>
        {active && (
          <button className="btn ghost" type="button" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Session</th>
              <th>Subject</th>
              <th>Status</th>
              <th>Started</th>
              <th>Focused</th>
              <th className="align-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => {
              const detail = details.get(s.id);
              const focused = detail ? detail.focused_seconds : null;
              return (
                <tr key={s.id}>
                  <td>
                    <span className="session-name">{s.name}</span>
                    {s.topic && <span className="session-topic">{s.topic}</span>}
                  </td>
                  <td>
                    <span className="subject-chip">{s.subject}</span>
                  </td>
                  <td>
                    <span className={`badge ${s.status}`}>{s.status}</span>
                  </td>
                  <td className="time-cell">{formatDateTime(s.started_at || s.created_at)}</td>
                  <td className="focus-cell">
                    {focused === null ? "—" : formatDuration(focused)}
                  </td>
                  <td className="align-right">
                    <div className="row-actions">
                      {s.status === "created" && (
                        <button
                          className="btn subtle good"
                          type="button"
                          onClick={() => onAction(s.id, "start")}
                        >
                          <PlayIcon /> Start
                        </button>
                      )}
                      {s.status === "running" && (
                        <button
                          className="btn subtle warn"
                          type="button"
                          onClick={() => onAction(s.id, "pause")}
                        >
                          <PauseIcon /> Pause
                        </button>
                      )}
                      {s.status === "paused" && (
                        <button
                          className="btn subtle good"
                          type="button"
                          onClick={() => onAction(s.id, "resume")}
                        >
                          <PlayIcon /> Resume
                        </button>
                      )}
                      {(s.status === "running" || s.status === "paused") && (
                        <button
                          className="btn subtle"
                          type="button"
                          onClick={() => onAction(s.id, "end")}
                        >
                          <StopIcon /> End
                        </button>
                      )}
                      <button
                        className="btn subtle danger"
                        type="button"
                        onClick={() => onAction(s.id, "delete")}
                        aria-label={`Delete ${s.name}`}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {sessions.length === 0 && (
          <div className="empty">
            <div className="empty-icon" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="28"
                height="28"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="5" width="18" height="16" rx="3" />
                <path d="M8 3v4M16 3v4M3 10h18" />
              </svg>
            </div>
            <h3>{active ? "No sessions match these filters" : "No sessions found"}</h3>
            <p>
              {active
                ? "Try a different search, subject, or date range."
                : "Create a session to start tracking your focus."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
