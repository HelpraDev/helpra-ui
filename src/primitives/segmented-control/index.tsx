import { forwardRef, useId, useRef } from "react";
import type { CSSProperties, HTMLAttributes, KeyboardEvent, ReactNode, Ref } from "react";
import { cx } from "../utils/cx.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";

export const segmentedControlSizes = ["sm", "md"] as const;
export type SegmentedControlSize = (typeof segmentedControlSizes)[number];

export type SegmentedControlOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;

const validSegmentedControlSizes = new Set<string>(segmentedControlSizes);

export interface SegmentedControlOption<TValue extends string = string> {
  readonly count?: number | undefined;
  readonly disabled?: boolean | undefined;
  readonly icon?: ReactNode | undefined;
  readonly label: ReactNode;
  readonly value: TValue;
}

export interface SegmentedControlProps<TValue extends string = string>
  extends Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "role" | "style"> {
  readonly disabled?: boolean | undefined;
  readonly onChange: (value: TValue) => void;
  readonly options: readonly SegmentedControlOption<TValue>[];
  readonly size?: SegmentedControlSize | undefined;
  readonly style?: SegmentedControlOwnedStyle | undefined;
  readonly value: TValue;
}

function SegmentedControlInner<TValue extends string = string>(
  {
    className,
    disabled = false,
    onChange,
    options,
    size = "md",
    style,
    value,
    ...props
  }: SegmentedControlProps<TValue>,
  ref: Ref<HTMLDivElement>
) {
  const baseId = useId();
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const resolvedSize: SegmentedControlSize = validSegmentedControlSizes.has(size) ? size : "md";
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });

  const enabledIndices = options
    .map((option, index) => (disabled || option.disabled ? -1 : index))
    .filter((index) => index >= 0);

  const activeEnabledOption = options.find((option) => option.value === value && !disabled && !option.disabled);
  const tabbableValue =
    activeEnabledOption?.value ?? (enabledIndices[0] !== undefined ? options[enabledIndices[0]]?.value : undefined);

  function selectAndFocus(nextOption: SegmentedControlOption<TValue>): void {
    onChange(nextOption.value);
    buttonRefs.current.get(nextOption.value)?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number): void {
    if (
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowRight" &&
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }

    if (enabledIndices.length === 0) return;
    event.preventDefault();

    const currentPos = enabledIndices.indexOf(currentIndex);
    let nextIndex = enabledIndices[0] ?? 0;

    if (event.key === "Home") {
      nextIndex = enabledIndices[0] ?? 0;
    } else if (event.key === "End") {
      nextIndex = enabledIndices[enabledIndices.length - 1] ?? 0;
    } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = enabledIndices[(currentPos + 1) % enabledIndices.length] ?? 0;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = enabledIndices[(currentPos - 1 + enabledIndices.length) % enabledIndices.length] ?? 0;
    }

    const nextOption = options[nextIndex];
    if (nextOption !== undefined) {
      selectAndFocus(nextOption);
    }
  }

  return (
    <div
      {...props}
      className={cx("helpra-segmented", `helpra-segmented--${resolvedSize}`, className)}
      data-size={resolvedSize}
      ref={ref}
      role="radiogroup"
      style={safeStyle}
    >
      {options.map((option, index) => {
        const optionDisabled = disabled || Boolean(option.disabled);
        const isChecked = option.value === value;
        const isTabbable = !optionDisabled && option.value === tabbableValue;

        return (
          <button
            aria-checked={isChecked}
            className={cx("helpra-segmented__item", isChecked && "is-active")}
            disabled={optionDisabled}
            id={`${baseId}-seg-${index}`}
            key={option.value}
            onClick={() => {
              if (!optionDisabled && option.value !== value) {
                onChange(option.value);
              }
            }}
            onKeyDown={(event) => handleKeyDown(event, index)}
            ref={(node) => {
              if (node !== null) {
                buttonRefs.current.set(option.value, node);
              } else {
                buttonRefs.current.delete(option.value);
              }
            }}
            role="radio"
            tabIndex={isTabbable ? 0 : -1}
            type="button"
          >
            {option.icon !== undefined && option.icon !== null ? (
              <span aria-hidden="true" className="helpra-segmented__icon">
                {option.icon}
              </span>
            ) : null}
            <span className="helpra-segmented__label">{option.label}</span>
            {option.count !== undefined ? (
              <span className="helpra-segmented__count">{option.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Accessible radiogroup segmented control with roving tabindex, full arrow/Home/End navigation
 * skipping disabled items, lifted active surface (`--shadow-lift`), and zero selection borders.
 */
export const SegmentedControl = forwardRef(SegmentedControlInner) as <TValue extends string = string>(
  props: SegmentedControlProps<TValue> & { readonly ref?: Ref<HTMLDivElement> | undefined }
) => ReactNode;
