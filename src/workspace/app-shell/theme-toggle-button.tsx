import { Moon, Sun } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";
import type { HelpraTheme } from "../../tokens/index.js";

export function themeToggleLabelFor(theme: HelpraTheme): string {
  return theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему";
}

export interface ThemeToggleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly label?: string | undefined;
  readonly theme?: HelpraTheme | undefined;
}

export function ThemeToggleButton({
  className,
  label,
  theme = "light",
  type = "button",
  ...props
}: ThemeToggleButtonProps) {
  const labels = useHelpraLabels();
  const effectiveLabel =
    label ?? (theme === "dark" ? labels.themeSwitchToLight : labels.themeSwitchToDark);

  return (
    <button
      {...props}
      aria-label={effectiveLabel}
      className={cx("helpra-theme-toggle", className)}
      title={effectiveLabel}
      type={type}
    >
      {theme === "dark" ? (
        <Sun aria-hidden="true" size={16} strokeWidth={1.9} />
      ) : (
        <Moon aria-hidden="true" size={16} strokeWidth={1.9} />
      )}
    </button>
  );
}
