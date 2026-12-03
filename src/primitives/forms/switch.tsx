import { forwardRef, useId } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role"> {
  readonly checked: boolean;
  readonly description?: ReactNode | undefined;
  readonly label?: ReactNode | undefined;
  readonly onCheckedChange: (checked: boolean) => void;
}

/**
 * Accessible toggle switch (`role="switch"`).
 */
export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(function Switch(
  {
    "aria-label": ariaLabel,
    checked,
    className,
    description,
    disabled = false,
    id,
    label,
    onCheckedChange,
    onClick,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const switchId = id ?? `helpra-switch-${generatedId}`;
  const labelId = `${switchId}-label`;
  const descriptionId = `${switchId}-description`;

  const toggleButton = (
    <button
      {...props}
      aria-checked={checked}
      aria-describedby={description !== undefined ? descriptionId : props["aria-describedby"]}
      aria-label={label === undefined ? ariaLabel : undefined}
      aria-labelledby={label !== undefined ? labelId : props["aria-labelledby"]}
      className={cx("helpra-switch", checked && "is-checked", className)}
      disabled={disabled}
      id={switchId}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !disabled) {
          onCheckedChange(!checked);
        }
      }}
      ref={ref}
      role="switch"
      type="button"
    />
  );

  if (label === undefined && description === undefined) {
    return toggleButton;
  }

  return (
    <div className={cx("helpra-switch-field", disabled && "is-disabled")}>
      <div className="helpra-switch-field__copy">
        {label !== undefined ? (
          <label className="helpra-switch-field__label" htmlFor={switchId} id={labelId}>
            {label}
          </label>
        ) : null}
        {description !== undefined ? (
          <span className="helpra-switch-field__description" id={descriptionId}>
            {description}
          </span>
        ) : null}
      </div>
      {toggleButton}
    </div>
  );
});
