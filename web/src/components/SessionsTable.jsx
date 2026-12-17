import { formatDateTime, formatDuration } from "../utils.js";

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
  filter,
  onFilterChange,
  onAction,
  onNewSession,
}) {
  const filtered = filter ? sessions.filter((s) => s.status === filter) : sessions;

  return (
    <section className="card table-card" aria-label="Sessions">
      <div className="card-header table-header">
        <div>
          <h2>Study sessions</h2>
          <p>
            {filtered.length} {filtered.length === 1 ? "session" : "sessions"}
          </p>
        </div>
        <div className="table-tools">
          <label className="select-wrap">
            <span className="sr-only">Filter by status</span>
            <select value={filter} onChange={(e) => onFilterChange(e.target.value)}>
              <option value="">All statuses</option>
              <option value="created">Created</option>
              <option value="running">Running</option>
              <option value="paused">Paused</option>
              <option value="ended">Ended</option>
            </select>
          </label>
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
            {filtered.map((s) => {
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

        {filtered.length === 0 && (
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
            <h3>No sessions found</h3>
            <p>Create a session to start tracking your focus.</p>
          </div>
        )}
      </div>
    </section>
  );
}
