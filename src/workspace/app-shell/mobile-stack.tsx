import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";

export interface MobileStackProps {
  readonly backLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly detail: ReactNode;
  readonly list: ReactNode;
  readonly onBack?: (() => void) | undefined;
  readonly showDetail: boolean;
}

export function MobileStack({
  backLabel,
  className,
  detail,
  list,
  onBack,
  showDetail
}: MobileStackProps) {
  const labels = useHelpraLabels();
  return (
    <div className={cx("helpra-mobile-stack", showDetail && "is-detail", className)} data-view={showDetail ? "detail" : "list"}>
      <div className="helpra-mobile-stack__list" hidden={showDetail}>
        {list}
      </div>
      <div className="helpra-mobile-stack__detail" hidden={!showDetail}>
        {onBack !== undefined ? (
          <div className="helpra-mobile-stack__bar">
            <button className="helpra-mobile-stack__back" onClick={onBack} type="button">
              <ChevronLeft aria-hidden="true" size={16} strokeWidth={2} />
              <span>{backLabel ?? labels.menuBack}</span>
            </button>
          </div>
        ) : null}
        {detail}
      </div>
    </div>
  );
}
