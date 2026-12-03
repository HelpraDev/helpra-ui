import { forwardRef, useId, useRef } from "react";
import type { CSSProperties, HTMLAttributes, KeyboardEvent, ReactNode } from "react";
import { Switch } from "../forms/switch.js";
import { cx } from "../utils/cx.js";
import { useMergedRef } from "../utils/merge-refs.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";

export const choiceListModes = ["single", "multiple"] as const;
export type ChoiceListMode = (typeof choiceListModes)[number];

export const choiceListAppearances = ["hairline", "cards"] as const;
export type ChoiceListAppearance = (typeof choiceListAppearances)[number];

export type ChoiceListOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;

const validAppearances = new Set<string>(choiceListAppearances);

export interface ChoiceItem {
  readonly description?: ReactNode | undefined;
  readonly disabled?: boolean | undefined;
  readonly id: string;
  readonly title: ReactNode;
}

interface ChoiceListBaseProps extends Omit<HTMLAttributes<HTMLDivElement>, "onChange" | "role" | "style"> {
  readonly appearance?: ChoiceListAppearance | undefined;
  readonly items: readonly ChoiceItem[];
  readonly style?: ChoiceListOwnedStyle | undefined;
}

export interface SingleChoiceListProps extends ChoiceListBaseProps {
  readonly mode: "single";
  readonly onChange: (value: string) => void;
  readonly value: string;
}

export interface MultipleChoiceListProps extends ChoiceListBaseProps {
  readonly mode: "multiple";
  readonly onChange: (value: readonly string[]) => void;
  readonly value: readonly string[];
}

export type ChoiceListProps = SingleChoiceListProps | MultipleChoiceListProps;

/**
 * Accessible single-choice (`radiogroup` with trailing radio dot) or multi-choice (`group` with trailing `Switch`)
 * list supporting clean `hairline` rows or lifted `cards` with nearest-surface contrast and zero selection borders.
 */
export const ChoiceList = forwardRef<HTMLDivElement, ChoiceListProps>(function ChoiceList(props, ref) {
  const { appearance = "hairline", className, items, mode, onChange: _onChange, style, value: _value, ...divProps } = props;
  const resolvedAppearance: ChoiceListAppearance = validAppearances.has(appearance) ? appearance : "hairline";
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });
  const baseId = useId();
  const listRef = useRef<HTMLDivElement | null>(null);
  const setMergedRef = useMergedRef(listRef, ref);
  const hostSurface = useAutoHostSurface(listRef);
  const radioRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  if (mode === "single") {
    const selectedValue = props.value;
    const onSingleChange = props.onChange;
    const enabledIndices = items
      .map((item, index) => (item.disabled ? -1 : index))
      .filter((index) => index >= 0);

    const activeEnabled = items.find((item) => item.id === selectedValue && !item.disabled);
    const tabbableId =
      activeEnabled?.id ?? (enabledIndices[0] !== undefined ? items[enabledIndices[0]]?.id : undefined);

    function handleRadioKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number): void {
      if (
        event.key !== "ArrowDown" &&
        event.key !== "ArrowRight" &&
        event.key !== "ArrowUp" &&
        event.key !== "ArrowLeft" &&
        event.key !== "Home" &&
        event.key !== "End"
      ) {
        return;
      }
      if (enabledIndices.length === 0) return;
      event.preventDefault();

      const pos = enabledIndices.indexOf(currentIndex);
      let nextIndex = enabledIndices[0] ?? 0;

      if (event.key === "Home") {
        nextIndex = enabledIndices[0] ?? 0;
      } else if (event.key === "End") {
        nextIndex = enabledIndices[enabledIndices.length - 1] ?? 0;
      } else if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        nextIndex = enabledIndices[(pos + 1) % enabledIndices.length] ?? 0;
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        nextIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length] ?? 0;
      }

      const nextItem = items[nextIndex];
      if (nextItem === undefined) return;
      onSingleChange(nextItem.id);
      radioRefs.current.get(nextItem.id)?.focus();
    }

    return (
      <div
        {...divProps}
        className={cx("helpra-choice-list", `helpra-choice-list--${resolvedAppearance}`, className)}
        data-appearance={resolvedAppearance}
        data-helpra-host-surface={hostSurface ?? undefined}
        data-mode="single"
        ref={setMergedRef}
        role="radiogroup"
        style={safeStyle}
      >
        {items.map((item, index) => {
          const isSelected = item.id === selectedValue;
          const isTabbable = !item.disabled && item.id === tabbableId;
          const isCards = resolvedAppearance === "cards";

          return (
            <button
              aria-checked={isSelected}
              className={cx(
                isCards ? "helpra-choice-card" : "helpra-choice-list__row",
                isCards && "helpra-choice-list__card",
                isSelected && "is-selected",
                item.disabled && "is-disabled"
              )}
              data-selected={isSelected ? "true" : undefined}
              disabled={item.disabled}
              key={item.id}
              onClick={() => {
                if (!item.disabled && item.id !== selectedValue) {
                  onSingleChange(item.id);
                }
              }}
              onKeyDown={(event) => handleRadioKeyDown(event, index)}
              ref={(node) => {
                if (node !== null) {
                  radioRefs.current.set(item.id, node);
                } else {
                  radioRefs.current.delete(item.id);
                }
              }}
              role="radio"
              tabIndex={isTabbable ? 0 : -1}
              type="button"
            >
              <span className="helpra-choice-list__copy">
                <span className="helpra-choice-list__title">{item.title}</span>
                {item.description !== undefined && item.description !== null ? (
                  <span className="helpra-choice-list__description">{item.description}</span>
                ) : null}
              </span>
              <span aria-hidden="true" className="helpra-radio-dot" />
            </button>
          );
        })}
      </div>
    );
  }

  const selectedSet = new Set(props.value);
  const onMultiChange = props.onChange;

  function toggleItem(itemId: string, nextChecked: boolean): void {
    const next = new Set(selectedSet);
    if (nextChecked) {
      next.add(itemId);
    } else {
      next.delete(itemId);
    }
    onMultiChange(items.filter((item) => next.has(item.id)).map((item) => item.id));
  }

  return (
    <div
      {...divProps}
      className={cx("helpra-choice-list", `helpra-choice-list--${resolvedAppearance}`, className)}
      data-appearance={resolvedAppearance}
      data-helpra-host-surface={hostSurface ?? undefined}
      data-mode="multiple"
      ref={setMergedRef}
      role="group"
      style={safeStyle}
    >
      {items.map((item, index) => {
        const isSelected = selectedSet.has(item.id);
        const switchId = `${baseId}-choice-${index}`;
        const titleId = `${switchId}-title`;
        const descId = `${switchId}-desc`;
        const isCards = resolvedAppearance === "cards";

        return (
          <div
            className={cx(
              isCards ? "helpra-choice-card" : "helpra-choice-list__row",
              isCards && "helpra-choice-list__card",
              "helpra-choice-list__multi-item",
              isSelected && "is-selected",
              item.disabled && "is-disabled"
            )}
            data-selected={isSelected ? "true" : undefined}
            key={item.id}
          >
            <label className="helpra-choice-list__copy helpra-choice-list__label-hit" htmlFor={switchId}>
              <span className="helpra-choice-list__title" id={titleId}>
                {item.title}
              </span>
              {item.description !== undefined && item.description !== null ? (
                <span className="helpra-choice-list__description" id={descId}>
                  {item.description}
                </span>
              ) : null}
            </label>
            <Switch
              aria-describedby={item.description !== undefined && item.description !== null ? descId : undefined}
              aria-labelledby={titleId}
              checked={isSelected}
              disabled={item.disabled}
              id={switchId}
              onCheckedChange={(nextChecked) => toggleItem(item.id, nextChecked)}
            />
          </div>
        );
      })}
    </div>
  );
});

export interface SettingRowProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  readonly control: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly divider?: boolean | undefined;
  readonly title: ReactNode;
}

/**
 * Clean unboxed setting row with title/description on the left, trailing control on the right,
 * 16px vertical padding, and optional bottom hairline divider.
 */
export const SettingRow = forwardRef<HTMLDivElement, SettingRowProps>(function SettingRow(
  { className, control, description, divider = true, title, ...props },
  ref
) {
  return (
    <div
      {...props}
      className={cx("helpra-setting-row", divider && "helpra-setting-row--divider", className)}
      data-divider={divider ? "true" : undefined}
      ref={ref}
    >
      <div className="helpra-setting-row__copy">
        <span className="helpra-setting-row__title">{title}</span>
        {description !== undefined && description !== null ? (
          <span className="helpra-setting-row__description">{description}</span>
        ) : null}
      </div>
      <div className="helpra-setting-row__control">{control}</div>
    </div>
  );
});
