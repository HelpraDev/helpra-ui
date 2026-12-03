import { Check, Minus } from "lucide-react";
import { forwardRef, useCallback, useEffect, useId, useLayoutEffect, useRef } from "react";
import type { CSSProperties, InputHTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type CheckboxOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "style" | "type"> {
  readonly description?: ReactNode | undefined;
  readonly indeterminate?: boolean | undefined;
  readonly label?: ReactNode | undefined;
  readonly style?: CheckboxOwnedStyle | undefined;
}

/**
 * Accessible native `<input type="checkbox">` with canonical Helpra DS visual box,
 * zero selection border, indeterminate ("—") state, focus ring, and high-contrast support.
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  {
    "aria-checked": ariaChecked,
    "aria-describedby": ariaDescribedBy,
    "aria-labelledby": ariaLabelledBy,
    checked,
    className,
    defaultChecked,
    description,
    disabled = false,
    id,
    indeterminate,
    label,
    onChange,
    style,
    ...props
  },
  forwardedRef
) {
  const generatedId = useId();
  const checkboxId = id ?? `helpra-checkbox-${generatedId}`;
  const labelId = `${checkboxId}-label`;
  const descriptionId = `${checkboxId}-description`;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const hasIndeterminateProp = indeterminate !== undefined;
  const isIndeterminate = Boolean(indeterminate);
  const indeterminateRef = useRef<{ readonly controlled: boolean; readonly value: boolean }>({
    controlled: hasIndeterminateProp,
    value: isIndeterminate
  });

  const setRefs = useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node;
      if (node !== null) {
        node.indeterminate = indeterminateRef.current.value;
      }
      if (typeof forwardedRef === "function") {
        const cleanup: unknown = forwardedRef(node);
        if (typeof cleanup === "function") {
          return () => {
            inputRef.current = null;
            (cleanup as () => void)();
          };
        }
        return undefined;
      }
      if (forwardedRef !== null && forwardedRef !== undefined) {
        forwardedRef.current = node;
      }
      return undefined;
    },
    [forwardedRef]
  );

  useIsomorphicLayoutEffect(() => {
    indeterminateRef.current = {
      controlled: hasIndeterminateProp,
      value: isIndeterminate
    };
    if (inputRef.current !== null) {
      inputRef.current.indeterminate = isIndeterminate;
    }
  });

  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });
  const hasLabel = label !== undefined && label !== null;
  const hasDescription = description !== undefined && description !== null;
  const rootRef = useRef<HTMLElement | null>(null);
  const setRootRef = useCallback((node: HTMLElement | null) => {
    rootRef.current = node;
  }, []);
  const hostSurface = useAutoHostSurface(rootRef, { resetKey: hasLabel || hasDescription });
  const mergedDescribedBy =
    [ariaDescribedBy, hasDescription ? descriptionId : undefined]
      .filter((part): part is string => Boolean(part))
      .join(" ") || undefined;

  const control = (
    <span className="helpra-checkbox__control">
      <input
        {...props}
        aria-checked={isIndeterminate ? "mixed" : ariaChecked}
        aria-describedby={mergedDescribedBy}
        aria-labelledby={hasLabel ? labelId : ariaLabelledBy}
        checked={checked}
        className="helpra-checkbox__input"
        defaultChecked={defaultChecked}
        disabled={disabled}
        id={checkboxId}
        onChange={(event) => {
          onChange?.(event);
          if (inputRef.current !== null && indeterminateRef.current.controlled) {
            inputRef.current.indeterminate = indeterminateRef.current.value;
          }
        }}
        ref={setRefs}
        type="checkbox"
      />
      <span aria-hidden="true" className="helpra-checkbox__box">
        <Check aria-hidden="true" className="helpra-checkbox__check" size={12} strokeWidth={2.6} />
        <Minus aria-hidden="true" className="helpra-checkbox__minus" size={12} strokeWidth={2.6} />
      </span>
    </span>
  );

  if (!hasLabel && !hasDescription) {
    return (
      <span
        className={cx("helpra-checkbox", "helpra-checkbox--standalone", disabled && "is-disabled", className)}
        data-helpra-host-surface={hostSurface ?? undefined}
        data-indeterminate={isIndeterminate ? "true" : undefined}
        ref={setRootRef}
        style={safeStyle}
      >
        {control}
      </span>
    );
  }

  return (
    <div
      className={cx("helpra-checkbox", disabled && "is-disabled", className)}
      data-helpra-host-surface={hostSurface ?? undefined}
      data-indeterminate={isIndeterminate ? "true" : undefined}
      ref={setRootRef}
      style={safeStyle}
    >
      {control}
      <div className="helpra-checkbox__copy">
        {hasLabel ? (
          <label className="helpra-checkbox__label" htmlFor={checkboxId} id={labelId}>
            {label}
          </label>
        ) : null}
        {hasDescription ? (
          <span className="helpra-checkbox__description" id={descriptionId}>
            {description}
          </span>
        ) : null}
      </div>
    </div>
  );
});
