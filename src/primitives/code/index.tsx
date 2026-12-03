import { Check, ChevronDown, Code2, Copy } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { Disclosure } from "../disclosure/index.js";
import { copyText } from "../utils/copy-text.js";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";

export interface CollapsibleCodeProps extends Omit<HTMLAttributes<HTMLDivElement>, "onCopy" | "title"> {
  readonly code: string;
  readonly copyLabel?: string | undefined;
  readonly copiedLabel?: string | undefined;
  readonly defaultOpen?: boolean | undefined;
  readonly language?: string | undefined;
  readonly meta?: ReactNode | undefined;
  readonly onCopy?: ((code: string) => void | Promise<void>) | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly open?: boolean | undefined;
  readonly title: ReactNode;
}

export function CollapsibleCode({
  className,
  code,
  copiedLabel,
  copyLabel,
  defaultOpen = false,
  language,
  meta,
  onCopy,
  onOpenChange,
  open: controlledOpen,
  title,
  ...props
}: CollapsibleCodeProps) {
  const labels = useHelpraLabels();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);
  const panelId = useId();
  const isOpen = controlledOpen ?? uncontrolledOpen;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  function toggle(): void {
    const next = !isOpen;
    if (controlledOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onOpenChange?.(next);
  }

  async function handleCopy(): Promise<void> {
    if (onCopy !== undefined) {
      await onCopy(code);
      setCopied(true);
      return;
    }
    const ok = await copyText(code);
    if (ok) {
      setCopied(true);
    }
  }

  const effectiveCopyLabel = copied ? (copiedLabel ?? labels.copied) : (copyLabel ?? labels.copy);

  return (
    <div {...props} className={cx("helpra-collapsible-code", isOpen && "is-open", className)}>
      <div className="helpra-collapsible-code__bar">
        <button
          aria-controls={panelId}
          aria-expanded={isOpen}
          className="helpra-collapsible-code__toggle"
          onClick={toggle}
          type="button"
        >
          <span className="helpra-collapsible-code__lead">
            <span aria-hidden="true" className="helpra-collapsible-code__ico">
              <Code2 size={15} strokeWidth={1.9} />
            </span>
            <span className="helpra-collapsible-code__title">{title}</span>
            {meta !== undefined && meta !== null ? (
              <span className="helpra-collapsible-code__meta">{meta}</span>
            ) : null}
          </span>
          <span className="helpra-collapsible-code__action">
            <span>{isOpen ? labels.collapse : labels.expand}</span>
            <ChevronDown
              aria-hidden="true"
              className="helpra-collapsible-code__chevron"
              size={14}
              strokeWidth={2}
            />
          </span>
        </button>
        <button
          aria-label={effectiveCopyLabel}
          className="helpra-collapsible-code__copy"
          onClick={() => void handleCopy()}
          title={effectiveCopyLabel}
          type="button"
        >
          {copied ? <Check aria-hidden="true" size={14} strokeWidth={2.2} /> : <Copy aria-hidden="true" size={14} strokeWidth={1.9} />}
          <span>{effectiveCopyLabel}</span>
        </button>
      </div>
      <Disclosure id={panelId} open={isOpen}>
        <pre className="helpra-collapsible-code__pre" data-language={language}>
          <code>{code}</code>
        </pre>
      </Disclosure>
    </div>
  );
}
