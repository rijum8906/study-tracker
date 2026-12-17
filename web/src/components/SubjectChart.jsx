import { formatDuration } from "../utils.js";

export default function SubjectChart({ data, days = 30 }) {
  const total = data.reduce((sum, s) => sum + s.focused_seconds, 0) || 1;

  return (
    <article className="card chart-card">
      <div className="card-header">
        <div>
          <h2>By subject</h2>
          <p>Where your focus went, last {days} days</p>
        </div>
      </div>

      {!data.length ? (
        <div className="empty-mini">
          <strong>No subject data</strong>
          Your subject breakdown will appear here.
        </div>
      ) : (
        <div className="subjects">
          {data.map((s) => {
            const percent = Math.round((s.focused_seconds / total) * 100);
            const width = Math.max(2, percent);
            return (
              <div className="subject-row" key={s.subject}>
                <div className="subject-row-head">
                  <span className="subject-name" title={s.subject}>
                    {s.subject}
                  </span>
                  <span className="subject-val">
                    {formatDuration(s.focused_seconds)} · {percent}%
                  </span>
                </div>
                <div className="subject-track">
                  <div className="subject-fill" style={{ width: `${width}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
