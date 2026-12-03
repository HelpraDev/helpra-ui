import { forwardRef, useRef } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";
import { FieldErrorLine } from "./field-message.js";
import { mergeDescribedBy, useFieldIds } from "./form-field.js";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly containerClassName?: string | undefined;
  readonly description?: ReactNode | undefined;
  readonly end?: ReactNode | undefined;
  readonly error?: ReactNode | undefined;
  readonly label?: ReactNode | undefined;
  readonly reserveMessage?: boolean | undefined;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalid,
    className,
    containerClassName,
    description,
    end,
    error,
    id,
    label,
    reserveMessage = false,
    ...props
  },
  ref
) {
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const hostSurface = useAutoHostSurface(fieldRef);
  const ids = useFieldIds("input", id);
  const describedBy = mergeDescribedBy(
    ariaDescribedBy,
    description ? ids.descriptionId : undefined,
    error ? ids.errorId : undefined
  );

  const control = (
    <input
      {...props}
      aria-describedby={describedBy}
      aria-invalid={error ? true : ariaInvalid}
      className={cx("helpra-input", Boolean(error) && "is-invalid", className)}
      id={ids.controlId}
      ref={ref}
    />
  );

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
      {end === undefined ? (
        control
      ) : (
        <span className="helpra-input-group">
          {control}
          {end}
        </span>
      )}
      {description ? (
        <span className="helpra-field__description" id={ids.descriptionId}>
          {description}
        </span>
      ) : null}
      <FieldErrorLine error={error} id={ids.errorId} reserve={reserveMessage} />
    </div>
  );
});
