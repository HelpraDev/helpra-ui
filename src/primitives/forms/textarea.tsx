import { forwardRef, useLayoutEffect, useRef } from "react";
import type { ReactNode, TextareaHTMLAttributes } from "react";
import { cx } from "../utils/cx.js";
import { useMergedRef } from "../utils/merge-refs.js";
import { FieldErrorLine } from "./field-message.js";
import { mergeDescribedBy, useFieldIds } from "./form-field.js";
import { resizeTextarea } from "./textarea-sizing.js";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  readonly autoGrow?: boolean | undefined;
  readonly containerClassName?: string | undefined;
  readonly description?: ReactNode | undefined;
  readonly error?: ReactNode | undefined;
  readonly label?: ReactNode | undefined;
  readonly maxRows?: number | undefined;
  readonly minRows?: number | undefined;
  readonly reserveMessage?: boolean | undefined;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  {
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalid,
    autoGrow = false,
    className,
    containerClassName,
    description,
    error,
    id,
    label,
    maxRows = Infinity,
    minRows,
    onInput,
    reserveMessage = false,
    rows,
    ...props
  },
  ref
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const textareaControl = useMergedRef(textareaRef, ref);
  const minimum = Math.max(1, minRows ?? rows ?? 2);
  const maximum = Math.max(minimum, maxRows);
  const ids = useFieldIds("textarea", id);
  const describedBy = mergeDescribedBy(
    ariaDescribedBy,
    description ? ids.descriptionId : undefined,
    error ? ids.errorId : undefined
  );

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (autoGrow && textarea) resizeTextarea(textarea, { minRows: minimum, maxRows: maximum });
  });

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!autoGrow || !textarea) return;
    const view = textarea.ownerDocument.defaultView;
    if (!view) return;
    const fit = () => resizeTextarea(textarea, { minRows: minimum, maxRows: maximum });
    let width = textarea.offsetWidth;
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (width === textarea.offsetWidth) return;
      width = textarea.offsetWidth;
      fit();
    });
    observer?.observe(textarea);
    let resetFrame: number | undefined;
    const onReset = () => {
      if (resetFrame !== undefined) view.cancelAnimationFrame(resetFrame);
      resetFrame = view.requestAnimationFrame(fit);
    };
    const form = textarea.form;
    form?.addEventListener("reset", onReset);
    const fonts = textarea.ownerDocument.fonts;
    fonts?.addEventListener("loadingdone", fit);
    return () => {
      if (resetFrame !== undefined) view.cancelAnimationFrame(resetFrame);
      observer?.disconnect();
      form?.removeEventListener("reset", onReset);
      fonts?.removeEventListener("loadingdone", fit);
    };
  }, [autoGrow, minimum, maximum, props.form]);

  return (
    <div className={cx("helpra-field", containerClassName)}>
      {label ? (
        <label className="helpra-field__label" htmlFor={ids.controlId}>
          {label}
        </label>
      ) : null}
      <textarea
        {...props}
        aria-describedby={describedBy}
        aria-invalid={error ? true : ariaInvalid}
        className={cx("helpra-input", "helpra-textarea", Boolean(error) && "is-invalid", className)}
        data-auto-grow={autoGrow ? "" : undefined}
        id={ids.controlId}
        onInput={(event) => {
          onInput?.(event);
          if (autoGrow) resizeTextarea(event.currentTarget, { minRows: minimum, maxRows: maximum });
        }}
        ref={textareaControl}
        rows={autoGrow ? minimum : rows}
        style={autoGrow ? { ...props.style, height: props.style?.height ?? "auto", overflowY: props.style?.overflowY ?? "hidden" } : props.style}
      />
      {description ? (
        <span className="helpra-field__description" id={ids.descriptionId}>
          {description}
        </span>
      ) : null}
      <FieldErrorLine error={error} id={ids.errorId} reserve={reserveMessage} />
    </div>
  );
});
