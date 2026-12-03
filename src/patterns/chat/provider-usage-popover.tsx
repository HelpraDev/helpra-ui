import { Gauge } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { WindowBarTool } from "../../workspace/window/index.js";
import { markEscapeHandled } from "../../primitives/utils/overlay-escape.js";
import { useAnchoredOverlay } from "../../primitives/utils/use-anchored-overlay.js";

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

  useEffect(() => {
    const anchor = button.current;
    const popup = panel.current;
    const viewport = anchor?.ownerDocument.defaultView;
    if (!open || !anchor || !popup || !viewport) return;
    const doc = anchor.ownerDocument;

    function outside(event: Event) {
      if (event.target instanceof Node && !anchor?.contains(event.target) && !popup?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      markEscapeHandled(event);
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(false);
      anchor?.focus({ preventScroll: true });
    }
    doc.addEventListener("pointerdown", outside);
    doc.addEventListener("focusin", outside);
    viewport.addEventListener("keydown", escape, true);
    return () => {
      doc.removeEventListener("pointerdown", outside);
      doc.removeEventListener("focusin", outside);
      viewport.removeEventListener("keydown", escape, true);
    };
  }, [container, open]);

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
