import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { HTMLAttributes, KeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../utils/cx.js";
import { useMergedRef } from "../utils/merge-refs.js";
import { sanitizeSelectStyle } from "../utils/sanitize-select-style.js";
import type { SelectOwnedStyle } from "../utils/sanitize-select-style.js";
import { useAnchoredOverlay } from "../utils/use-anchored-overlay.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";
import { useOverlayDismissal } from "../utils/use-overlay-dismissal.js";
import { FieldErrorLine } from "./field-message.js";
import { mergeDescribedBy, useFieldIds } from "./form-field.js";
import { SelectListbox } from "./select-listbox.js";
import { optionsFromChildren, revealSelectOption, selectOptions } from "./select-options.js";
import type { SelectOption } from "./select-options.js";
import { useSelectFormReset } from "./use-select-form-reset.js";

export type { SelectOption, SelectOwnedStyle };
export type SelectControl = HTMLButtonElement | HTMLInputElement;

interface SelectChangeTarget {
  readonly value: string;
  readonly name: string;
}

export interface SelectChangeEvent {
  readonly target: SelectChangeTarget;
  readonly currentTarget: SelectChangeTarget;
}

export interface SelectProps extends Omit<HTMLAttributes<SelectControl>, "style" | "onChange"> {
  readonly allowCustomValue?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly containerClassName?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly description?: ReactNode | undefined;
  readonly disabled?: boolean | undefined;
  readonly error?: ReactNode | undefined;
  readonly form?: string | undefined;
  readonly label?: ReactNode | undefined;
  readonly name?: string | undefined;
  readonly onChange?: ((event: SelectChangeEvent) => void) | undefined;
  readonly onValueChange?: ((value: string) => void) | undefined;
  readonly options?: readonly SelectOption[] | undefined;
  readonly placeholder?: string | undefined;
  readonly portalContainer?: HTMLElement | null | undefined;
  readonly required?: boolean | undefined;
  readonly reserveMessage?: boolean | undefined;
  readonly searchable?: boolean | undefined;
  readonly style?: SelectOwnedStyle | undefined;
  readonly suggestions?: readonly (SelectOption | string)[] | undefined;
  readonly value?: string | undefined;
}

export const Select = forwardRef<SelectControl, SelectProps>(function Select({
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  "aria-labelledby": ariaLabelledBy,
  allowCustomValue = false,
  autoFocus,
  children,
  className,
  containerClassName,
  defaultValue,
  description,
  disabled = false,
  error,
  form,
  id,
  label,
  name,
  onBlur,
  onChange,
  onClick,
  onFocus,
  onKeyDown,
  onValueChange,
  options,
  placeholder,
  portalContainer,
  required,
  reserveMessage = false,
  searchable = false,
  style,
  suggestions,
  value,
  ...props
}, ref) {
  const fieldRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<SelectControl>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLDivElement>(null);
  const control = useMergedRef(controlRef, ref);
  const hostSurface = useAutoHostSurface(fieldRef);
  const ids = useFieldIds("select", id);
  const listId = `${ids.controlId}-listbox`;
  const labelId = label ? `${ids.controlId}-label` : undefined;
  const editable = searchable || allowCustomValue || suggestions !== undefined;
  const allOptions = useMemo(() => selectOptions(options ?? optionsFromChildren(children), suggestions), [children, options, suggestions]);
  const initialValue = defaultValue ?? (editable || placeholder !== undefined ? "" : allOptions.find((option) => !option.disabled)?.value ?? "");
  const [localValue, setLocalValue] = useState<string>();
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState<string>();
  const typeahead = useRef({ text: "", time: 0 });
  const selectedValue = value ?? localValue ?? initialValue;
  const selected = allOptions.find((option) => option.value === selectedValue);
  const search = query?.trim().toLocaleLowerCase();
  const visibleOptions = search
    ? allOptions.filter((option) => [option.label, option.value].some((text) => text.toLocaleLowerCase().includes(search)))
    : allOptions;
  const enabled = visibleOptions.filter((option) => !option.disabled);
  const activeIndex = visibleOptions.findIndex((option) => !option.disabled && option.value === activeValue);
  const expanded = open && !disabled && visibleOptions.length > 0;
  const overlay = useAnchoredOverlay({ open: expanded, align: "start", anchorRef: controlRef, popupRef,
    matchAnchorWidth: true, maxHeight: 280, portalContainer });

  function close(): void {
    setOpen(false);
    setQuery(null);
    setActiveValue(undefined);
    typeahead.current = { text: "", time: 0 };
  }

  useOverlayDismissal({
    document: open && !disabled ? controlRef.current?.ownerDocument ?? null : null,
    contains: (target) => Boolean(fieldRef.current?.contains(target) || popupRef.current?.contains(target)),
    onDismiss(reason) {
      close();
      if (reason === "escape") controlRef.current?.focus({ preventScroll: true });
    }
  });
  useLayoutEffect(() => {
    if (popupRef.current && activeRef.current) revealSelectOption(popupRef.current, activeRef.current);
  }, [activeIndex, overlay.container]);
  useEffect(() => {
    if (disabled) close();
  }, [disabled]);
  useSelectFormReset(controlRef, () => {
    setLocalValue(undefined);
    close();
    notifyChange(initialValue);
  });

  function notifyChange(next: string): void {
    if (next === selectedValue) return;
    const target = { value: next, name: name ?? "" };
    onValueChange?.(next);
    onChange?.({ target, currentTarget: target });
  }

  function update(next: string): void {
    if (value === undefined) setLocalValue(next);
    notifyChange(next);
  }

  function choose(option: SelectOption): void {
    update(option.value);
    close();
  }

  function openList(edge: "first" | "last" = "first"): void {
    setOpen(true);
    if (allowCustomValue) setQuery(selectedValue);
    setActiveValue(editable ? undefined : (enabled.find((option) => option.value === selectedValue) ??
      (edge === "first" ? enabled[0] : enabled.at(-1)))?.value);
  }

  function moveActive(key: string): void {
    const index = enabled.findIndex((option) => option.value === activeValue);
    if (key === "Home") setActiveValue(enabled[0]?.value);
    else if (key === "End") setActiveValue(enabled.at(-1)?.value);
    else if (key === "ArrowDown") setActiveValue(enabled[(index + 1) % enabled.length]?.value);
    else setActiveValue((index <= 0 ? enabled.at(-1) : enabled[index - 1])?.value);
  }

  function handleKeyDown(event: KeyboardEvent<SelectControl>): void {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    const key = event.key;
    if (key === "Tab") close();
    else if (key === "Escape" && open) {
      event.preventDefault();
      close();
    }
    else if (key === "ArrowDown" || key === "ArrowUp" || (expanded && (key === "Home" || key === "End"))) {
      event.preventDefault();
      if (!expanded) {
        openList(key === "ArrowUp" ? "last" : "first");
        if (editable) moveActive(key);
      } else {
        moveActive(key);
      }
    } else if (key === "Enter" || (!editable && key === " ")) {
      const active = visibleOptions[activeIndex];
      if (expanded && active) {
        event.preventDefault();
        choose(active);
      } else if (!editable) {
        event.preventDefault();
        if (expanded) close();
        else openList();
      } else if (open && !allowCustomValue) {
        event.preventDefault();
        close();
      }
    } else if (!editable && key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const now = event.timeStamp;
      const letter = key.toLocaleLowerCase();
      const previous = now - typeahead.current.time < 700 ? typeahead.current.text : "";
      const repeated = previous === letter;
      const prefix = repeated ? letter : previous + letter;
      typeahead.current = { text: prefix, time: now };
      const index = enabled.findIndex((option) => option.value === (activeValue ?? selectedValue));
      const start = index < 0 ? 0 : index + (prefix.length === 1 ? 1 : 0);
      const ordered = [...enabled.slice(start), ...enabled.slice(0, start)];
      const match = ordered.find((option) => option.label.toLocaleLowerCase().startsWith(prefix));
      if (match) {
        event.preventDefault();
        if (expanded) setActiveValue(match.value);
        else update(match.value);
      }
    }
  }

  const sharedControlProps = {
    ...props,
    "aria-activedescendant": expanded && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined,
    "aria-controls": expanded ? listId : undefined,
    "aria-describedby": mergeDescribedBy(ariaDescribedBy, description ? ids.descriptionId : undefined, error ? ids.errorId : undefined),
    "aria-expanded": expanded,
    "aria-haspopup": "listbox" as const,
    "aria-invalid": error ? true : ariaInvalid,
    "aria-labelledby": ariaLabelledBy ?? labelId,
    "aria-required": required,
    autoFocus,
    className: cx("helpra-select__control", Boolean(error) && "is-invalid", className),
    disabled,
    form,
    id: ids.controlId,
    onKeyDown: handleKeyDown,
    role: "combobox",
    style: sanitizeSelectStyle(style)
  };

  return (
    <div className={cx("helpra-field", containerClassName)} data-helpra-host-surface={hostSurface ?? undefined} ref={fieldRef}>
      {label ? <label className="helpra-field__label" htmlFor={ids.controlId} id={labelId}>{label}</label> : null}
      <span className="helpra-select">
        {editable ? (
          <input
            {...sharedControlProps}
            aria-autocomplete="list"
            autoComplete="off"
            onBlur={(event) => { onBlur?.(event); close(); }}
            onChange={(event) => {
              const next = event.currentTarget.value;
              setQuery(next);
              setOpen(true);
              setActiveValue(undefined);
              if (allowCustomValue) update(next);
            }}
            onClick={(event) => { onClick?.(event); if (!event.defaultPrevented && !open) openList(); }}
            onFocus={(event) => { onFocus?.(event); if (!event.defaultPrevented) openList(); }}
            placeholder={placeholder ?? "Выбрать…"}
            ref={control}
            type="text"
            value={query ?? selected?.label ?? selectedValue}
          />
        ) : (
          <button
            {...sharedControlProps}
            onBlur={(event) => { onBlur?.(event); close(); }}
            onClick={(event) => { onClick?.(event); if (!event.defaultPrevented) open ? close() : openList(); }}
            onFocus={onFocus}
            ref={control}
            type="button"
          >
            <span className="helpra-select__value">{selected?.label ?? (selectedValue || placeholder || "Выбрать…")}</span>
          </button>
        )}
        <span aria-hidden="true" className="helpra-select__icon">⌄</span>
        {name || required ? <input
          aria-hidden="true"
          className="helpra-select__form-value"
          disabled={disabled}
          form={form}
          name={name}
          onChange={() => {}}
          onInvalid={(event) => { event.preventDefault(); controlRef.current?.focus(); }}
          required={required}
          tabIndex={-1}
          type={required ? "text" : "hidden"}
          value={selectedValue}
        /> : null}
      </span>
      {description ? <span className="helpra-field__description" id={ids.descriptionId}>{description}</span> : null}
      <FieldErrorLine error={error} id={ids.errorId} reserve={reserveMessage} />
      {overlay.container ? createPortal(
        <SelectListbox
          activeIndex={activeIndex}
          activeRef={activeRef}
          ariaLabel={props["aria-label"]}
          ariaLabelledBy={ariaLabelledBy ?? labelId}
          id={listId}
          modalOwner={overlay.modalOwner}
          onActivate={setActiveValue}
          onChoose={choose}
          options={visibleOptions}
          popupRef={popupRef}
          selectedValue={selectedValue}
        />,
        overlay.container
      ) : null}
    </div>
  );
});
