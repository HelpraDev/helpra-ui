import { forwardRef } from "react";
import type { ReactNode, TextareaHTMLAttributes } from "react";
import { cx } from "../utils/cx.js";
import { FieldErrorLine } from "./field-message.js";
import { mergeDescribedBy, useFieldIds } from "./form-field.js";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  readonly containerClassName?: string | undefined;
  readonly description?: ReactNode | undefined;
  readonly error?: ReactNode | undefined;
  readonly label?: ReactNode | undefined;
  readonly reserveMessage?: boolean | undefined;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  {
    "aria-describedby": ariaDescribedBy,
    "aria-invalid": ariaInvalid,
    className,
    containerClassName,
    description,
    error,
    id,
    label,
    reserveMessage = false,
    ...props
  },
  ref
) {
  const ids = useFieldIds("textarea", id);
  const describedBy = mergeDescribedBy(
    ariaDescribedBy,
    description ? ids.descriptionId : undefined,
    error ? ids.errorId : undefined
  );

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
        id={ids.controlId}
        ref={ref}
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
