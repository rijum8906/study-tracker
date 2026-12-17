import type {
  DailyStat,
  SessionDetail,
  SessionDto,
  SessionSort,
  SessionStatus,
  SubjectDto,
  SubjectStat,
  SummaryStat,
} from "@/types/api";

// ---------- UI state types ----------

export interface DashboardFilters {
  days: number;
  subject: string;
}

export interface SessionFilters {
  q: string;
  status: SessionStatus | "";
  subject: string;
  range: string;
  sort: SessionSort;
}

export interface DashboardData {
  current: SessionDto | null;
  currentDetail: SessionDetail | null;
  daily: DailyStat[];
  subjects: SubjectStat[];
  summary: SummaryStat | null;
  subjectOptions: SubjectDto[];
}

export interface SessionsData {
  sessions: SessionDto[];
  details: Map<number, SessionDetail | null>;
}

export type StudyData = DashboardData & SessionsData;

export type SessionActionFn = (
  id: number,
  action: "start" | "pause" | "resume" | "end" | "delete"
) => Promise<void>;
