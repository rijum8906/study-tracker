import { CalendarDays, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEFAULT_DASHBOARD_FILTERS } from "@/hooks/useStudyData";
import type { SubjectDto } from "@/types/api";
import type { DashboardFilters as DashboardFilterValues } from "@/types/study";

const ALL = "__all__";

const DAY_OPTIONS = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "365", label: "Last year" },
];

interface DashboardFiltersProps {
  filters: DashboardFilterValues;
  subjects: SubjectDto[];
  onChange: (filters: DashboardFilterValues) => void;
}

export default function DashboardFilters({ filters, subjects, onChange }: DashboardFiltersProps) {
  const dirty =
    filters.days !== DEFAULT_DASHBOARD_FILTERS.days || filters.subject !== "";

  return (
    <Card className="mb-5 gap-0 py-0 shadow-sm shadow-foreground/5" aria-label="Dashboard filters">
      <CardContent className="flex flex-wrap items-center gap-2.5 px-4 py-3">
        <div className="mr-1 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Filters</span>
        </div>

        <Select
          value={String(filters.days)}
          onValueChange={(value) => onChange({ ...filters, days: Number(value) })}
        >
          <SelectTrigger className="w-[150px] bg-card" aria-label="Time period">
            <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {DAY_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.subject || ALL}
          onValueChange={(value) =>
            onChange({ ...filters, subject: value === ALL ? "" : value })
          }
        >
          <SelectTrigger className="w-[180px] bg-card" aria-label="Filter dashboard by subject">
            <SelectValue placeholder="All subjects" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={ALL}>All subjects</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s.id} value={s.name}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {dirty && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto text-muted-foreground"
            onClick={() => onChange({ ...DEFAULT_DASHBOARD_FILTERS })}
          >
            <RotateCcw /> Reset
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
