import { Check, Moon, Palette, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  DARK_THEMES,
  LIGHT_THEMES,
  getTheme,
  useThemeStore,
  type ThemeOption,
} from "@/stores/themeStore";
import { cn } from "@/lib/utils";

export default function ThemeSwitcher() {
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const active = getTheme(theme);
  const isDark = active.mode === "dark";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-9 gap-2 rounded-full bg-card/80 px-3 text-xs font-semibold text-muted-foreground shadow-sm shadow-foreground/5 backdrop-blur hover:text-foreground"
          aria-label={`Change theme. Current theme: ${active.name} (${active.mode})`}
        >
          {isDark ? (
            <Moon className="size-4" aria-hidden="true" />
          ) : (
            <Sun className="size-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{active.name}</span>
          <Palette className="size-3.5 opacity-60 sm:hidden" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex items-center gap-2 text-xs text-muted-foreground">
          <Sun className="size-3.5" aria-hidden="true" /> Light
        </DropdownMenuLabel>
        {LIGHT_THEMES.map((option) => (
          <ThemeItem key={option.id} option={option} activeId={active.id} onSelect={setTheme} />
        ))}

        <DropdownMenuSeparator />

        <DropdownMenuLabel className="flex items-center gap-2 text-xs text-muted-foreground">
          <Moon className="size-3.5" aria-hidden="true" /> Dark
        </DropdownMenuLabel>
        {DARK_THEMES.map((option) => (
          <ThemeItem key={option.id} option={option} activeId={active.id} onSelect={setTheme} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ThemeItem({
  option,
  activeId,
  onSelect,
}: {
  option: ThemeOption;
  activeId: string;
  onSelect: (id: string) => void;
}) {
  const selected = option.id === activeId;
  return (
    <DropdownMenuItem
      className={cn("cursor-pointer gap-2.5", selected && "bg-accent text-accent-foreground")}
      onSelect={() => onSelect(option.id)}
    >
      <span
        className="size-4 shrink-0 rounded-full ring-1 ring-foreground/15"
        style={{ backgroundColor: option.swatch }}
        aria-hidden="true"
      />
      <span className="flex-1 text-sm font-medium">{option.name}</span>
      {selected && <Check className="size-4 text-primary" aria-hidden="true" />}
    </DropdownMenuItem>
  );
}
