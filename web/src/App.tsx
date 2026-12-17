import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "@/components/layout/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { useStudyData } from "@/hooks/useStudyData";
import DashboardPage from "@/pages/DashboardPage";
import SessionsPage from "@/pages/SessionsPage";
import SubjectsPage from "@/pages/SubjectsPage";
import { applyTheme, getTheme, useThemeStore } from "@/stores/themeStore";

export default function App() {
  const study = useStudyData();
  const { data, actions } = study;
  const theme = useThemeStore((state) => state.theme);
  const themeMode = getTheme(theme).mode;

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  return (
    <AppShell live={study.live}>
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage
              data={data}
              now={study.now}
              fetchedAt={study.fetchedAt}
              filters={study.dashboardFilters}
              onFiltersChange={study.setDashboardFilters}
              onAction={actions.handleAction}
            />
          }
        />
        <Route
          path="/sessions"
          element={
            <SessionsPage
              sessions={data.sessions}
              details={data.details}
              subjects={data.subjectOptions}
              filters={study.sessionFilters}
              onFiltersChange={study.setSessionFilters}
              onAction={actions.handleAction}
              onCreate={actions.createSession}
            />
          }
        />
        <Route
          path="/subjects"
          element={
            <SubjectsPage
              subjects={data.subjectOptions}
              onCreate={actions.createSubject}
              onUpdate={actions.updateSubject}
              onDelete={actions.deleteSubject}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <Toaster theme={themeMode} position="bottom-right" richColors />
    </AppShell>
  );
}
