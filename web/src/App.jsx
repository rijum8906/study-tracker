import { useCallback, useEffect, useRef, useState } from "react";
import { api, loadDashboard, SESSION_EVENTS } from "./api.js";
import CurrentSession from "./components/CurrentSession.jsx";
import DailyChart from "./components/DailyChart.jsx";
import NewSessionDialog from "./components/NewSessionDialog.jsx";
import SessionsTable from "./components/SessionsTable.jsx";
import StatsCards from "./components/StatsCards.jsx";
import SubjectChart from "./components/SubjectChart.jsx";

const EMPTY_DATA = {
  sessions: [],
  current: null,
  currentDetail: null,
  daily: [],
  subjects: [],
  details: new Map(),
};

export default function App() {
  const [data, setData] = useState(EMPTY_DATA);
  const [filter, setFilter] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [live, setLive] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [toast, setToast] = useState(null);

  const refreshTimer = useRef(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((message, isError = false) => {
    setToast({ message, isError });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const payload = await loadDashboard();
      setData(payload);
      setFetchedAt(Date.now());
    } catch (err) {
      console.error(err);
    }
  }, []);

  const scheduleRefresh = useCallback(() => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(refresh, 160);
  }, [refresh]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof EventSource === "undefined") return undefined;
    const source = new EventSource("/api/events");

    source.onopen = () => {
      setLive(true);
      scheduleRefresh();
    };
    source.onerror = () => setLive(false);

    for (const name of SESSION_EVENTS) {
      source.addEventListener(name, scheduleRefresh);
    }

    return () => {
      source.close();
      clearTimeout(refreshTimer.current);
    };
  }, [scheduleRefresh]);

  useEffect(
    () => () => {
      clearTimeout(refreshTimer.current);
      clearTimeout(toastTimer.current);
    },
    []
  );

  async function handleAction(id, action) {
    const session = data.sessions.find((s) => Number(s.id) === Number(id));
    if (!session) return;

    if (action === "delete") {
      const running = session.status === "running";
      const ok = window.confirm(
        running
          ? `Delete running session "${session.name}"? It will be stopped and removed.`
          : `Delete session "${session.name}"?`
      );
      if (!ok) return;
      try {
        await api(`/api/sessions/${id}${running ? "?force=true" : ""}`, { method: "DELETE" });
        showToast("Session deleted");
        await refresh();
      } catch (err) {
        showToast(err.message, true);
      }
      return;
    }

    if (!["start", "pause", "resume", "end"].includes(action)) return;
    try {
      await api(`/api/sessions/${id}/${action}`, { method: "POST" });
      await refresh();
    } catch (err) {
      showToast(err.message, true);
      await refresh();
    }
  }

  async function handleCreate(body) {
    try {
      await api("/api/sessions", { method: "POST", body: JSON.stringify(body) });
      showToast("Session created");
      await refresh();
    } catch (err) {
      showToast(err.message, true);
      throw err;
    }
  }

  let focusedSeconds = 0;
  if (data.current) {
    focusedSeconds = data.currentDetail ? data.currentDetail.focused_seconds || 0 : 0;
    if (data.current.status === "running") {
      focusedSeconds += Math.floor((now - fetchedAt) / 1000);
    }
  }

  return (
    <>
      <div className="bg-glow" aria-hidden="true" />

      <main className="shell">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="26" height="26" fill="none">
                <circle cx="16" cy="16" r="10" stroke="currentColor" strokeWidth="3" />
                <path
                  d="M16 9v7l4.5 3"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div>
              <h1>Study Tracker</h1>
              <p className="subtitle">Focus, track, and understand your study time.</p>
            </div>
          </div>
          <div className={`live-pill${live ? "" : " offline"}`}>
            <span className="live-dot" />
            <span>{live ? "Live" : "Reconnecting"}</span>
          </div>
        </header>

        <CurrentSession
          session={data.current}
          focusedSeconds={focusedSeconds}
          onAction={handleAction}
        />

        <StatsCards daily={data.daily} sessions={data.sessions} />

        <section className="charts-grid" aria-label="Charts">
          <DailyChart data={data.daily} />
          <SubjectChart data={data.subjects} />
        </section>

        <SessionsTable
          sessions={data.sessions}
          details={data.details}
          filter={filter}
          onFilterChange={setFilter}
          onAction={handleAction}
          onNewSession={() => setDialogOpen(true)}
        />
      </main>

      <NewSessionDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onCreate={handleCreate}
      />

      <div className={`toast${toast ? " show" : ""}${toast?.isError ? " error" : ""}`} role="status">
        {toast?.message || ""}
      </div>
    </>
  );
}
