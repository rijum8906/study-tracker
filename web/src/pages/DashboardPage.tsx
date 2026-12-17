import CurrentSession from "@/components/dashboard/CurrentSession";
import DailyChart from "@/components/dashboard/DailyChart";
import DashboardFilters from "@/components/dashboard/DashboardFilters";
import StatsCards from "@/components/dashboard/StatsCards";
import SubjectChart from "@/components/dashboard/SubjectChart";
import type { SessionAction } from "@/types/api";
import type { DashboardFilters as DashboardFilterValues, StudyData } from "@/types/study";

interface DashboardPageProps {
  data: StudyData;
  now: number;
  fetchedAt: number;
  filters: DashboardFilterValues;
  onFiltersChange: (filters: DashboardFilterValues) => void;
  onAction: (id: number, action: SessionAction) => void | Promise<void>;
}

export default function DashboardPage({
  data,
  now,
  fetchedAt,
  filters,
  onFiltersChange,
  onAction,
}: DashboardPageProps) {
  let focusedSeconds = 0;
  if (data.current) {
    focusedSeconds = data.currentDetail ? data.currentDetail.focused_seconds || 0 : 0;
    if (data.current.status === "running") {
      focusedSeconds += Math.floor((now - fetchedAt) / 1000);
    }
  }

  const days = Number(filters.days);

  return (
    <>
      <CurrentSession
        session={data.current}
        focusedSeconds={focusedSeconds}
        onAction={onAction}
      />

      <DashboardFilters
        filters={filters}
        subjects={data.subjectOptions}
        onChange={onFiltersChange}
      />

      <StatsCards summary={data.summary} />

      <section
        className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"
        aria-label="Charts"
      >
        <DailyChart data={data.daily} days={days} subject={filters.subject} />
        <SubjectChart data={data.subjects} days={days} />
      </section>
    </>
  );
}
