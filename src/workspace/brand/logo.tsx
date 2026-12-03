import { cx } from "../../primitives/utils/cx.js";
import { helpraMarkPath } from "./helpra-mark-path.js";

export interface HelpraLogoProps {
  readonly className?: string | undefined;
  readonly compact?: boolean | undefined;
}

export interface HelpraLogoMarkProps {
  readonly className?: string | undefined;
}

export function HelpraLogo({ className, compact = false }: HelpraLogoProps) {
  return (
    <span className={cx("helpra-logo", compact && "helpra-logo--compact", className)}>
      <HelpraLogoMark />
      <span className="helpra-logo__word">Helpra</span>
    </span>
  );
}

export function HelpraLogoMark({ className = "helpra-logo__mark" }: HelpraLogoMarkProps) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 544 430">
      <path d={helpraMarkPath} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}
