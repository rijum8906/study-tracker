import { formatTimer } from "../utils.js";

function Icon({ name }) {
  if (name === "play") {
    return (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
        <path d="M8 5.5v13l11-6.5-11-6.5z" />
      </svg>
    );
  }
  if (name === "pause") {
    return (
      <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
        <rect x="7" y="5" width="3.5" height="14" rx="1" />
        <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}

export default function CurrentSession({ session, focusedSeconds, onAction }) {
  const running = session && session.status === "running";

  return (
    <section className="current-card" aria-label="Current session">
      <div className="current-info">
        <div className="eyebrow">Current session</div>
        {session ? (
          <div>
            <h2 className="current-title">{session.name}</h2>
            <div className="current-meta">
              <span>{session.subject}</span>
              {session.topic && (
                <>
                  <span className="dot">•</span>
                  <span>{session.topic}</span>
                </>
              )}
              <span className="dot">•</span>
              <span>{running ? "Focusing now" : "Paused"}</span>
            </div>
          </div>
        ) : (
          <div className="current-empty">
            <h2>No active session</h2>
            <p>Start a session from the table, or create a new one to begin studying.</p>
          </div>
        )}
      </div>

      <div className="current-timer">
        <div className="timer">{formatTimer(session ? focusedSeconds : 0)}</div>
        {session && (
          <div className="current-actions">
            {running ? (
              <button className="btn" type="button" onClick={() => onAction(session.id, "pause")}>
                <Icon name="pause" /> Pause
              </button>
            ) : (
              <button className="btn light" type="button" onClick={() => onAction(session.id, "resume")}>
                <Icon name="play" /> Resume
              </button>
            )}
            <button className="btn" type="button" onClick={() => onAction(session.id, "end")}>
              <Icon name="stop" /> End
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
