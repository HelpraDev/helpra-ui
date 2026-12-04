import { Check } from "lucide-react";
import type { RefObject } from "react";
import type { SelectOption } from "./select-options.js";

interface SelectListboxProps {
  readonly activeIndex: number;
  readonly activeRef: RefObject<HTMLDivElement | null>;
  readonly ariaLabel: string | undefined;
  readonly ariaLabelledBy: string | undefined;
  readonly id: string;
  readonly modalOwner: string | undefined;
  readonly onActivate: (value: string) => void;
  readonly onChoose: (option: SelectOption) => void;
  readonly options: readonly SelectOption[];
  readonly popupRef: RefObject<HTMLDivElement | null>;
  readonly selectedValue: string;
}

export function SelectListbox({
  activeIndex, activeRef, ariaLabel, ariaLabelledBy, id, modalOwner, onActivate, onChoose, options, popupRef, selectedValue
}: SelectListboxProps) {
  return (
    <div
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className="helpra-select__listbox helpra-anchored-overlay helpra-floating-surface"
      data-modal-portal={modalOwner}
      id={id}
      ref={popupRef}
      role="listbox"
    >
      {options.map((option, index) => (
        <div
          aria-disabled={option.disabled || undefined}
          aria-selected={option.value === selectedValue}
          className="helpra-select__option"
          data-active={index === activeIndex ? "" : undefined}
          id={`${id}-${index}`}
          key={option.value}
          onClick={() => { if (!option.disabled) onChoose(option); }}
          onMouseDown={(event) => event.preventDefault()}
          onPointerMove={(event) => {
            if (event.pointerType !== "touch" && !option.disabled) onActivate(option.value);
          }}
          ref={index === activeIndex ? activeRef : undefined}
          role="option"
        >
          {option.icon ? <span aria-hidden="true">{option.icon}</span> : null}
          <span className="helpra-select__option-copy">
            <span>{option.label}</span>
            {option.description ? <span className="helpra-select__option-description">{option.description}</span> : null}
          </span>
          {option.meta}
          {option.value === selectedValue ? <Check aria-hidden="true" size={14} /> : null}
        </div>
      ))}
    </div>
  );
}
