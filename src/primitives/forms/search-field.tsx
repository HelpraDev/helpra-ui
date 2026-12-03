import { Search, X } from "lucide-react";
import { forwardRef, useLayoutEffect, useRef } from "react";
import type { InputHTMLAttributes, RefObject } from "react";
import { cx } from "../utils/cx.js";

export function useBarSearchEntrance(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>
): void {
  const wasOpenRef = useRef(open);
  useLayoutEffect(() => {
    const container = containerRef.current;
    const entering = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!entering || container === null || typeof container.animate !== "function") {
      return;
    }
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const animation = container.animate(
      [
        { opacity: 0, transform: "translateX(8px)" },
        { opacity: 1, transform: "translateX(0)" }
      ],
      { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }
    );
    return () => animation.cancel();
  }, [containerRef, open]);
}

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "type"> {
  readonly clearLabel?: string | undefined;
  readonly containerClassName?: string | undefined;
  readonly onClear?: (() => void) | undefined;
  readonly onValueChange?: ((value: string) => void) | undefined;
  readonly onChange?: InputHTMLAttributes<HTMLInputElement>["onChange"] | undefined;
}

export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  {
    className,
    clearLabel = "Очистить поиск",
    containerClassName,
    onChange,
    onClear,
    onValueChange,
    placeholder = "Поиск",
    value,
    ...props
  },
  ref
) {
  const hasValue = typeof value === "string" && value.length > 0;

  return (
    <span className={cx("helpra-search-field", containerClassName)}>
      <Search aria-hidden="true" className="helpra-search-field__icon" size={15} strokeWidth={1.9} />
      <input
        {...props}
        className={cx("helpra-input", "helpra-search-field__input", className)}
        onChange={(event) => {
          onChange?.(event);
          onValueChange?.(event.target.value);
        }}
        placeholder={placeholder}
        ref={ref}
        type="search"
        value={value}
      />
      {hasValue && onClear !== undefined ? (
        <button
          aria-label={clearLabel}
          className="helpra-search-field__clear"
          onClick={onClear}
          title={clearLabel}
          type="button"
        >
          <X aria-hidden="true" size={14} strokeWidth={2} />
        </button>
      ) : null}
    </span>
  );
});
