import { ArrowDown } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";

export interface JumpToLatestButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly count?: number | undefined;
  readonly label?: string | undefined;
  readonly visible?: boolean | undefined;
}

export function JumpToLatestButton({
  className,
  count = 0,
  label,
  type = "button",
  visible = true,
  ...props
}: JumpToLatestButtonProps) {
  const labels = useHelpraLabels();
  if (!visible) return null;
  const effectiveLabel = label ?? labels.jumpToLatest;
  return (
    <button
      {...props}
      aria-label={count > 0 ? `${effectiveLabel}: ${count}` : effectiveLabel}
      className={cx("helpra-jump-to-latest", className)}
      type={type}
    >
      <ArrowDown aria-hidden="true" size={14} strokeWidth={2.1} />
      <span>{effectiveLabel}</span>
      {count > 0 ? <span className="helpra-jump-to-latest__count">{count}</span> : null}
    </button>
  );
}
