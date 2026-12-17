import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  api,
  createSubject as apiCreateSubject,
  deleteSubject as apiDeleteSubject,
  loadDashboard,
  loadSessions,
  SESSION_EVENTS,
  updateSubject as apiUpdateSubject,
} from "@/lib/api";
import type { CreateSessionRequest } from "@/types/api";
import type {
  DashboardData,
  DashboardFilters,
  SessionFilters,
  SessionsData,
  StudyData,
} from "@/types/study";

const EMPTY_DATA: StudyData = {
  sessions: [],
  current: null,
  currentDetail: null,
  daily: [],
  subjects: [],
  summary: null,
  subjectOptions: [],
  details: new Map(),
};

export const DEFAULT_DASHBOARD_FILTERS: DashboardFilters = { days: 30, subject: "" };
export const DEFAULT_SESSION_FILTERS: SessionFilters = {
  q: "",
  status: "",
  subject: "",
  range: "all",
  sort: "newest",
};

/**
 * Shared study data: dashboard stats, filtered sessions, filters, live
 * refresh over SSE, and actions that change sessions or subjects.
 */
export function useStudyData() {
  const [data, setData] = useState<StudyData>(EMPTY_DATA);
  const [dashboardFilters, setDashboardFilters] = useState<DashboardFilters>(DEFAULT_DASHBOARD_FILTERS);
  const [sessionFilters, setSessionFilters] = useState<SessionFilters>(DEFAULT_SESSION_FILTERS);
  const [live, setLive] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [fetchedAt, setFetchedAt] = useState(Date.now());

  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filtersRef = useRef({ dashboardFilters, sessionFilters });

  const refresh = useCallback(async () => {
    const filters = filtersRef.current;
    try {
      const [dash, sess]: [DashboardData, SessionsData] = await Promise.all([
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
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(refresh, 160);
  }, [refresh]);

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
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [scheduleRefresh]);

  const handleAction = useCallback(
    async (id: number, action: string, knownSession?: import("@/types/api").SessionDto) => {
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
          toast.success("Session deleted");
          await refresh();
        } catch (err) {
          toast.error((err as Error).message);
        }
        return;
      }

      if (!["start", "pause", "resume", "end"].includes(action)) return;
      try {
        await api(`/api/sessions/${id}/${action}`, { method: "POST" });
        await refresh();
      } catch (err) {
        toast.error((err as Error).message);
        await refresh();
      }
    },
    [data, refresh]
  );

  const createSession = useCallback(
    async (body: CreateSessionRequest) => {
      try {
        await api("/api/sessions", { method: "POST", body: JSON.stringify(body) });
        toast.success("Session created");
        await refresh();
      } catch (err) {
        toast.error((err as Error).message);
        throw err;
      }
    },
    [refresh]
  );

  const createSubject = useCallback(
    async (name: string) => {
      try {
        await apiCreateSubject(name);
        toast.success("Subject added");
        await refresh();
      } catch (err) {
        toast.error((err as Error).message);
        throw err;
      }
    },
    [refresh]
  );

  const updateSubject = useCallback(
    async (id: number, name: string) => {
      try {
        await apiUpdateSubject(id, name);
        toast.success("Subject updated");
        await refresh();
      } catch (err) {
        toast.error((err as Error).message);
        throw err;
      }
    },
    [refresh]
  );

  const deleteSubject = useCallback(
    async (id: number) => {
      try {
        await apiDeleteSubject(id);
        toast.success("Subject deleted");
        await refresh();
      } catch (err) {
        toast.error((err as Error).message);
        throw err;
      }
    },
    [refresh]
  );

  return {
    data,
    live,
    now,
    fetchedAt,
    dashboardFilters,
    setDashboardFilters,
    sessionFilters,
    setSessionFilters,
    refresh,
    actions: {
      handleAction,
      createSession,
      createSubject,
      updateSubject,
      deleteSubject,
    },
  };
}
