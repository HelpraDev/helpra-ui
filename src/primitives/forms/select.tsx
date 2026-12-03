import { ChevronDown } from "lucide-react";
import { forwardRef, useRef } from "react";
import type { CSSProperties, ReactNode, SelectHTMLAttributes } from "react";
import { cx } from "../utils/cx.js";
import { sanitizeSelectStyle } from "../utils/sanitize-select-style.js";
import type { SelectOwnedStyle } from "../utils/sanitize-select-style.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";
import { FieldErrorLine } from "./field-message.js";
import { mergeDescribedBy, useFieldIds } from "./form-field.js";

export type { SelectOwnedStyle };

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "style"> {
  readonly containerClassName?: string | undefined;
  readonly description?: ReactNode | undefined;
  readonly error?: ReactNode | undefined;
  readonly label?: ReactNode | undefined;
  readonly reserveMessage?: boolean | undefined;
  readonly style?: SelectOwnedStyle | undefined;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalid,
    children,
    className,
    containerClassName,
    description,
    error,
    id,
    label,
    reserveMessage = false,
    style,
    ...props
  },
  ref
) {
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const hostSurface = useAutoHostSurface(fieldRef);
  const ids = useFieldIds("select", id);
  const describedBy = mergeDescribedBy(
    ariaDescribedBy,
    description ? ids.descriptionId : undefined,
    error ? ids.errorId : undefined
  );
  const safeStyle = sanitizeSelectStyle(style as CSSProperties | undefined);

  return (
    <div
      className={cx("helpra-field", containerClassName)}
      data-helpra-host-surface={hostSurface ?? undefined}
      ref={fieldRef}
    >
      {label ? (
        <label className="helpra-field__label" htmlFor={ids.controlId}>
          {label}
        </label>
      ) : null}
      <span className="helpra-select">
        <select
          {...props}
          aria-describedby={describedBy}
          aria-invalid={error ? true : ariaInvalid}
          className={cx("helpra-select__control", Boolean(error) && "is-invalid", className)}
          id={ids.controlId}
          ref={ref}
          style={safeStyle}
        >
          {children}
        </select>
        <ChevronDown aria-hidden="true" className="helpra-select__icon" size={16} strokeWidth={2} />
      </span>
      {description ? (
        <span className="helpra-field__description" id={ids.descriptionId}>
          {description}
        </span>
      ) : null}
      <FieldErrorLine error={error} id={ids.errorId} reserve={reserveMessage} />
    </div>
  );
});
