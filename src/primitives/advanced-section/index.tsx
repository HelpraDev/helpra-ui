import { ChevronRight } from "lucide-react";
import { forwardRef, useId, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { useMergedRef } from "../utils/merge-refs.js";
import type { HostSurface } from "../utils/resolve-host-surface.js";
import { sanitizeLayoutStyle } from "../utils/sanitize-owned-style.js";
import type { SanitizedLayoutStyle } from "../utils/sanitize-owned-style.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";

export type { SanitizedLayoutStyle } from "../utils/sanitize-owned-style.js";

const DEFAULT_LABEL = "Расширенное";
const MAX_VISIBLE_SUMMARIES = 2;

export interface AdvancedSectionProps {
  readonly label?: string | undefined;
  readonly headerAction?: ReactNode | undefined;
  readonly activeSummaries?: readonly string[] | undefined;
  readonly maxVisibleSummaries?: number | undefined;
  readonly helperNote?: ReactNode | undefined;
  readonly open?: boolean | undefined;
  readonly defaultOpen?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly divider?: boolean | undefined;
  readonly compact?: boolean | undefined;
  readonly "data-surface"?: HostSurface | undefined;
  readonly id?: string | undefined;
  readonly className?: string | undefined;
  readonly style?: SanitizedLayoutStyle | undefined;
  readonly children: ReactNode;
}

interface SummaryDisplay {
  readonly fullText: string;
  readonly overflowCount: number;
  readonly visibleText: string;
}

function formatActiveSummaries(
  activeSummaries: readonly string[] | undefined,
  maxVisibleSummaries: number | undefined
): SummaryDisplay | null {
  if (!activeSummaries || activeSummaries.length === 0) {
    return null;
  }

  const normalized = activeSummaries
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  if (normalized.length === 0) {
    return null;
  }

  const limit =
    typeof maxVisibleSummaries === "number" && Number.isFinite(maxVisibleSummaries)
      ? Math.min(Math.max(1, Math.floor(maxVisibleSummaries)), MAX_VISIBLE_SUMMARIES)
      : MAX_VISIBLE_SUMMARIES;
  const visible = normalized.slice(0, limit);
  const overflowCount = normalized.length - visible.length;

  return {
    fullText: normalized.join(", "),
    overflowCount,
    visibleText: visible.join(", ")
  };
}

/**
 * Canonical Progressive Disclosure section for settings, cards, and modals.
 * Collapsed by default (`defaultOpen = false`) with a single-line active-summary preview
 * (clamped to at most 2 visible items plus a non-shrinking `+N` counter), plain-text `label`,
 * optional sibling `headerAction`, and an optional calm wrapping `helperNote` when expanded.
 */
export const AdvancedSection = forwardRef<HTMLDivElement, AdvancedSectionProps>(function AdvancedSection(
  {
    activeSummaries,
    children,
    className,
    compact = false,
    "data-surface": explicitSurface,
    defaultOpen = false,
    divider = true,
    headerAction,
    helperNote,
    id,
    label = DEFAULT_LABEL,
    maxVisibleSummaries = MAX_VISIBLE_SUMMARIES,
    onOpenChange,
    open,
    style
  },
  ref
) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const triggerId = `${baseId}-trigger`;
  const panelId = `${baseId}-panel`;

  const sectionRef = useRef<HTMLDivElement | null>(null);
  const setMergedRef = useMergedRef(sectionRef, ref);

  const isControlled = open !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(defaultOpen);
  const isOpen = isControlled ? open : uncontrolledOpen;
  const autoSurface = useAutoHostSurface(sectionRef, { enabled: explicitSurface === undefined });

  const resolvedSurface = explicitSurface ?? autoSurface ?? undefined;
  const resolvedLabel = typeof label === "string" && label.trim().length > 0 ? label : DEFAULT_LABEL;
  const summaryDisplay = formatActiveSummaries(activeSummaries, maxVisibleSummaries);
  const safeStyle = sanitizeLayoutStyle(style as CSSProperties | undefined);

  function handleToggle(): void {
    const nextOpen = !isOpen;
    if (!isControlled) {
      setUncontrolledOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  }

  return (
    <div
      className={cx(
        "helpra-advanced-section",
        divider && "helpra-advanced-section--divider",
        compact && "helpra-advanced-section--compact",
        isOpen && "is-open",
        className
      )}
      data-compact={compact ? "true" : undefined}
      data-divider={divider ? "true" : "false"}
      data-helpra-auto-surface={explicitSurface === undefined && autoSurface !== null ? "true" : undefined}
      data-open={isOpen ? "true" : "false"}
      data-surface={resolvedSurface}
      id={id}
      ref={setMergedRef}
      style={safeStyle}
    >
      <div className="helpra-advanced-section__header">
        <button
          aria-controls={panelId}
          aria-expanded={isOpen}
          className="helpra-advanced-section__trigger"
          id={triggerId}
          onClick={handleToggle}
          type="button"
        >
          <span aria-hidden="true" className="helpra-advanced-section__chevron">
            <ChevronRight size={14} strokeWidth={2} />
          </span>
          <span className="helpra-advanced-section__label">{resolvedLabel}</span>
          {!isOpen && summaryDisplay !== null ? (
            <>
              <span className="helpra-advanced-section__summary" title={summaryDisplay.fullText}>
                <span aria-hidden="true" className="helpra-advanced-section__dot">
                  ·{" "}
                </span>
                <span className="helpra-advanced-section__summary-values">
                  {summaryDisplay.visibleText}
                </span>
              </span>
              {summaryDisplay.overflowCount > 0 ? (
                <span
                  className="helpra-advanced-section__summary-count helpra-advanced-section__summary-overflow"
                  title={summaryDisplay.fullText}
                >
                  +{summaryDisplay.overflowCount}
                </span>
              ) : null}
            </>
          ) : null}
        </button>
        {headerAction !== undefined && headerAction !== null ? (
          <div className="helpra-advanced-section__action">{headerAction}</div>
        ) : null}
      </div>
      <div
        aria-labelledby={triggerId}
        className="helpra-advanced-section__panel"
        hidden={!isOpen}
        id={panelId}
        role="region"
      >
        {helperNote !== undefined && helperNote !== null ? (
          <div className="helpra-advanced-section__note">{helperNote}</div>
        ) : null}
        <div className="helpra-advanced-section__body">{children}</div>
      </div>
    </div>
  );
});
