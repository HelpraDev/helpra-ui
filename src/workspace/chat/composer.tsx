import { ArrowUp, LoaderCircle } from "lucide-react";
import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import type {
  ButtonHTMLAttributes,
  FormEvent,
  KeyboardEvent,
  ReactNode,
  TextareaHTMLAttributes
} from "react";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";

export interface ComposerShellProps {
  readonly children: ReactNode;
  readonly chips?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly compact?: boolean | undefined;
  readonly toolbarEnd?: ReactNode | undefined;
  readonly toolbarStart?: ReactNode | undefined;
}

export function ComposerShell({
  children,
  chips,
  className,
  compact = false,
  toolbarEnd,
  toolbarStart
}: ComposerShellProps) {
  return (
    <div className={cx("helpra-composer-wrap", className)}>
      {chips !== undefined && chips !== null ? <div className="helpra-composer__chips">{chips}</div> : null}
      <div className={cx("helpra-composer-shell", compact && "is-compact")} data-helpra-launcher-avoid="">
        {children}
        {toolbarStart !== undefined || toolbarEnd !== undefined ? (
          <div className="helpra-composer-shell__toolbar">
            <div className="helpra-composer-shell__toolbar-start">{toolbarStart}</div>
            <div className="helpra-composer-shell__toolbar-end">{toolbarEnd}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export interface ComposerInputProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  readonly maxHeight?: number | undefined;
}

export const ComposerInput = forwardRef<HTMLTextAreaElement, ComposerInputProps>(function ComposerInput(
  { className, maxHeight, onInput, rows = 1, ...textareaProps },
  forwardedRef
) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);

  function setRef(node: HTMLTextAreaElement | null): void {
    innerRef.current = node;
    if (typeof forwardedRef === "function") {
      forwardedRef(node);
    } else if (forwardedRef !== null) {
      forwardedRef.current = node;
    }
  }

  function resizeTextarea(): void {
    const textarea = innerRef.current;
    if (textarea === null) return;
    textarea.style.height = "auto";
    let effectiveLimit: number | null = maxHeight ?? null;
    if (effectiveLimit === null && typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const computedMax = Number.parseFloat(window.getComputedStyle(textarea).maxHeight);
      if (Number.isFinite(computedMax) && computedMax > 0) {
        effectiveLimit = computedMax;
      }
    }
    const scrollHeight = textarea.scrollHeight;
    const nextHeight = effectiveLimit !== null ? Math.min(scrollHeight, effectiveLimit) : scrollHeight;
    if (nextHeight > 0) {
      textarea.style.height = `${nextHeight}px`;
    }
    textarea.style.overflowY = effectiveLimit !== null && scrollHeight > effectiveLimit ? "auto" : "hidden";
  }

  useLayoutEffect(() => {
    resizeTextarea();
  });

  return (
    <textarea
      {...textareaProps}
      className={cx("helpra-composer__input", className)}
      onInput={(event) => {
        resizeTextarea();
        onInput?.(event);
      }}
      ref={setRef}
      rows={rows}
    />
  );
});

export interface ComposerSendButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly label?: string | undefined;
  readonly sending?: boolean | undefined;
}

export function ComposerSendButton({
  className,
  disabled,
  label,
  sending = false,
  type = "submit",
  ...props
}: ComposerSendButtonProps) {
  const labels = useHelpraLabels();
  const effectiveLabel = label ?? labels.composerSend;
  return (
    <button
      {...props}
      aria-label={effectiveLabel}
      className={cx("helpra-composer__send", className)}
      disabled={disabled || sending}
      title={effectiveLabel}
      type={type}
    >
      {sending ? (
        <LoaderCircle aria-hidden="true" className="helpra-composer__spinner" size={18} strokeWidth={2} />
      ) : (
        <ArrowUp aria-hidden="true" size={18} strokeWidth={2.1} />
      )}
    </button>
  );
}

export interface ComposerProps {
  readonly chips?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly compact?: boolean | undefined;
  readonly defaultValue?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly label?: string | undefined;
  readonly onChange?: ((value: string) => void) | undefined;
  readonly onSend?: ((value: string) => void) | undefined;
  readonly placeholder?: string | undefined;
  readonly sendLabel?: string | undefined;
  readonly sending?: boolean | undefined;
  readonly tools?: ReactNode | undefined;
  readonly value?: string | undefined;
}

/**
 * Ready-to-use chat composer with Enter to send, Shift+Enter for newline,
 * and IME composition guard (`isComposing`).
 */
export function Composer({
  chips,
  className,
  compact = false,
  defaultValue = "",
  disabled = false,
  label,
  onChange,
  onSend,
  placeholder,
  sendLabel,
  sending = false,
  tools,
  value: controlledValue
}: ComposerProps) {
  const labels = useHelpraLabels();
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const value = controlledValue ?? uncontrolledValue;
  const isEmpty = value.trim().length === 0;
  const effectivePlaceholder = placeholder ?? labels.composerPlaceholder;

  function updateValue(next: string): void {
    if (controlledValue === undefined) {
      setUncontrolledValue(next);
    }
    onChange?.(next);
  }

  function submitCurrent(): void {
    if (isEmpty || disabled || sending || onSend === undefined) return;
    const text = value;
    onSend(text);
    if (controlledValue === undefined) {
      setUncontrolledValue("");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    submitCurrent();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submitCurrent();
    }
  }

  return (
    <form className={cx("helpra-composer", compact && "helpra-composer--compact", className)} onSubmit={handleSubmit}>
      {chips !== undefined && chips !== null ? <div className="helpra-composer__chips">{chips}</div> : null}
      <div className="helpra-composer__surface" data-helpra-launcher-avoid="">
        <ComposerInput
          aria-label={label ?? effectivePlaceholder}
          disabled={disabled}
          onChange={(event) => updateValue(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={effectivePlaceholder}
          value={value}
        />
        {tools !== undefined && tools !== null ? <div className="helpra-composer__tools">{tools}</div> : null}
        <ComposerSendButton disabled={isEmpty || disabled} label={sendLabel} sending={sending} />
      </div>
    </form>
  );
}
