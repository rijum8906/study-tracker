import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  createSubject,
  deleteSubject,
  loadDashboard,
  loadSessions,
  SESSION_EVENTS,
  updateSubject,
} from "./api.js";
import CurrentSession from "./components/CurrentSession.jsx";
import DailyChart from "./components/DailyChart.jsx";
import NewSessionDialog from "./components/NewSessionDialog.jsx";
import SessionsTable from "./components/SessionsTable.jsx";
import StatsCards from "./components/StatsCards.jsx";
import SubjectChart from "./components/SubjectChart.jsx";
import SubjectsPage from "./components/SubjectsPage.jsx";

const EMPTY_DATA = {
  sessions: [],
  current: null,
  currentDetail: null,
  daily: [],
  subjects: [],
  summary: null,
  subjectOptions: [],
  details: new Map(),
};

const PAGES = [
  { path: "/", label: "Dashboard" },
  { path: "/sessions", label: "Sessions" },
  { path: "/subjects", label: "Subjects" },
];

const VALID_PATHS = new Set(PAGES.map((p) => p.path));

function normalizePath(pathname) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  return VALID_PATHS.has(clean) ? clean : "/";
}

export default function App() {
  const [page, setPage] = useState(() => normalizePath(window.location.pathname));
  const [data, setData] = useState(EMPTY_DATA);
  const [dashboardFilters, setDashboardFilters] = useState({ days: 30, subject: "" });
  const [sessionFilters, setSessionFilters] = useState({
    q: "",
    status: "",
    subject: "",
    range: "all",
    sort: "newest",
  });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [live, setLive] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [fetchedAt, setFetchedAt] = useState(Date.now());
  const [toast, setToast] = useState(null);

  const refreshTimer = useRef(null);
  const toastTimer = useRef(null);
  const filtersRef = useRef({ dashboardFilters, sessionFilters });

  const showToast = useCallback((message, isError = false) => {
    setToast({ message, isError });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const refresh = useCallback(async () => {
    const filters = filtersRef.current;
    try {
      const [dash, sess] = await Promise.all([
        loadDashboard(filters.dashboardFilters),
        loadSessions(filters.sessionFilters),
      ]);
      setData({ ...dash, ...sess });
      setFetchedAt(Date.now());
    } catch (err) {
      console.error(err);
    }
  }, []);

  const scheduleRefresh = useCallback(() => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(refresh, 160);
  }, [refresh]);

  const navigate = useCallback((path) => {
    const target = normalizePath(path);
    if (window.location.pathname !== target) {
      window.history.pushState({}, "", target);
    }
    setPage(target);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPopState = () => setPage(normalizePath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Reload when filters change (debounced for typing in the search box).
  useEffect(() => {
    filtersRef.current = { dashboardFilters, sessionFilters };
    const id = setTimeout(refresh, 200);
    return () => clearTimeout(id);
  }, [dashboardFilters, sessionFilters, refresh]);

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

  async function handleAction(id, action, knownSession) {
    const session =
      knownSession ||
      data.sessions.find((s) => Number(s.id) === Number(id)) ||
      (data.current && Number(data.current.id) === Number(id) ? data.current : null);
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

  async function handleCreateSubject(name) {
    try {
      await createSubject(name);
      showToast("Subject added");
      await refresh();
    } catch (err) {
      showToast(err.message, true);
      throw err;
    }
  }

  async function handleUpdateSubject(id, name) {
    try {
      await updateSubject(id, name);
      showToast("Subject updated");
      await refresh();
    } catch (err) {
      showToast(err.message, true);
      throw err;
    }
  }

  async function handleDeleteSubject(id) {
    try {
      await deleteSubject(id);
      showToast("Subject deleted");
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

  const dashboardDays = Number(dashboardFilters.days);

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

          <nav className="nav" aria-label="Pages">
            {PAGES.map((p) => (
              <a
                key={p.path}
                href={p.path}
                className={page === p.path ? "active" : ""}
                aria-current={page === p.path ? "page" : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  navigate(p.path);
                }}
              >
                {p.label}
              </a>
            ))}
          </nav>

          <div className={`live-pill${live ? "" : " offline"}`}>
            <span className="live-dot" />
            <span>{live ? "Live" : "Reconnecting"}</span>
          </div>
        </header>

        {page === "/" && (
          <>
            <CurrentSession
              session={data.current}
              focusedSeconds={focusedSeconds}
              onAction={handleAction}
            />

            <div className="filter-bar" role="group" aria-label="Dashboard filters">
              <label className="select-wrap">
                <span className="sr-only">Time period</span>
                <select
                  value={dashboardFilters.days}
                  onChange={(e) =>
                    setDashboardFilters({ ...dashboardFilters, days: Number(e.target.value) })
                  }
                >
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={90}>Last 90 days</option>
                  <option value={365}>Last year</option>
                </select>
              </label>
              <label className="select-wrap">
                <span className="sr-only">Filter dashboard by subject</span>
                <select
                  value={dashboardFilters.subject}
                  onChange={(e) =>
                    setDashboardFilters({ ...dashboardFilters, subject: e.target.value })
                  }
                >
                  <option value="">All subjects</option>
                  {data.subjectOptions.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              {(dashboardFilters.days !== 30 || dashboardFilters.subject) && (
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() => setDashboardFilters({ days: 30, subject: "" })}
                >
                  Reset
                </button>
              )}
            </div>

            <StatsCards summary={data.summary} />

            <section className="charts-grid" aria-label="Charts">
              <DailyChart data={data.daily} days={dashboardDays} subject={dashboardFilters.subject} />
              <SubjectChart data={data.subjects} days={dashboardDays} />
            </section>
          </>
        )}

        {page === "/sessions" && (
          <SessionsTable
            sessions={data.sessions}
            details={data.details}
            subjects={data.subjectOptions}
            filters={sessionFilters}
            onFiltersChange={setSessionFilters}
            onAction={handleAction}
            onNewSession={() => setDialogOpen(true)}
          />
        )}

        {page === "/subjects" && (
          <SubjectsPage
            subjects={data.subjectOptions}
            onCreate={handleCreateSubject}
            onUpdate={handleUpdateSubject}
            onDelete={handleDeleteSubject}
          />
        )}
      </main>

      <NewSessionDialog
        open={dialogOpen}
        subjects={data.subjectOptions}
        onClose={() => setDialogOpen(false)}
        onCreate={handleCreate}
      />

      <div className={`toast${toast ? " show" : ""}${toast?.isError ? " error" : ""}`} role="status">
        {toast?.message || ""}
      </div>
    </>
  );
}
