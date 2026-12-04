import { Gauge } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { WindowBarTool } from "../../workspace/window/index.js";
import { useAnchoredOverlay } from "../../primitives/utils/use-anchored-overlay.js";
import { useOverlayDismissal } from "../../primitives/utils/use-overlay-dismissal.js";

export interface ProviderUsage {
  readonly id: string;
  readonly name: string;
  readonly reset: string;
  readonly icon?: ReactNode;
  readonly plan?: string;
  readonly limits: readonly { readonly id: string; readonly label: string; readonly percent: number }[];
}

export interface ProviderUsagePopoverProps {
  readonly label: string;
  readonly providers: readonly ProviderUsage[];
  readonly trigger?: ReactNode;
  readonly formatPercent?: (percent: number) => string;
  readonly portalContainer?: HTMLElement | null | undefined;
}

export function ProviderUsagePopover({ label, providers, trigger, formatPercent = value => value + "%", portalContainer }: ProviderUsagePopoverProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const id = useId();
  const { container, modalOwner } = useAnchoredOverlay({
    open, anchorRef: button, popupRef: panel, align: "end", gap: 6, preferredSide: "above", portalContainer
  });

  useOverlayDismissal({
    document: container?.ownerDocument ?? null,
    contains: (target) => Boolean(button.current?.contains(target) || panel.current?.contains(target)),
    onDismiss(reason) {
      setOpen(false);
      if (reason === "escape") button.current?.focus({ preventScroll: true });
    }
  });
  useEffect(() => {
    if (!container) return;
    function onFocus(event: FocusEvent) {
      const target = event.target;
      if (target instanceof Node && !button.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
    }
    const doc = container.ownerDocument;
    doc.addEventListener("focusin", onFocus);
    return () => doc.removeEventListener("focusin", onFocus);
  }, [container]);

  return <>
    <WindowBarTool ref={button} label={label} aria-controls={container ? id : undefined} aria-expanded={open} onClick={() => setOpen(!open)}>
      {trigger ?? <Gauge aria-hidden="true" size={16} />}
    </WindowBarTool>
    {container && createPortal(<section ref={panel} id={id} aria-label={label} className="helpra-usage helpra-anchored-overlay" data-modal-portal={modalOwner}>
      {providers.map(provider => <div className="helpra-usage__provider" key={provider.id}>
        {provider.icon && <span aria-hidden="true">{provider.icon}</span>}
        <div className="helpra-usage__body">
          <div className="helpra-usage__heading"><strong>{provider.name}</strong>
            {provider.plan && <small>{provider.plan}</small>}<small>{provider.reset}</small></div>
          <div className="helpra-usage__limits">{provider.limits.map(limit => {
            const percent = Number.isFinite(limit.percent) ? Math.min(100, Math.max(0, limit.percent)) : 0;
            return <span key={limit.id}>{limit.label}
              <progress aria-label={provider.name + " · " + limit.label} max={100} value={percent} />
              <b>{formatPercent(percent)}</b></span>;
          })}</div>
        </div>
      </div>)}
    </section>, container)}
  </>;
}
