import { Children, isValidElement } from "react";
import type { ReactNode } from "react";

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly description?: ReactNode | undefined;
  readonly disabled?: boolean | undefined;
  readonly hidden?: boolean | undefined;
  readonly icon?: ReactNode | undefined;
  readonly meta?: ReactNode | undefined;
}

interface LegacyOptionProps {
  readonly children?: ReactNode;
  readonly label?: string;
  readonly value?: string | number;
  readonly disabled?: boolean;
  readonly hidden?: boolean;
}

function optionText(nodes: ReactNode): string {
  return Children.toArray(nodes).map((node) => {
    if (isValidElement<LegacyOptionProps>(node)) return optionText(node.props.children);
    return typeof node === "string" || typeof node === "number" ? String(node) : "";
  }).join("");
}

export function optionsFromChildren(children: ReactNode, disabled = false): SelectOption[] {
  return Children.toArray(children).flatMap((node) => {
    if (!isValidElement<LegacyOptionProps>(node) || node.props.hidden) return [];
    const props = node.props;
    if (node.type !== "option") return optionsFromChildren(props.children, disabled || props.disabled);
    const text = optionText(props.children);
    return [{ value: String(props.value ?? text), label: props.label ?? text, disabled: disabled || props.disabled }];
  });
}

export function selectOptions(
  options: readonly SelectOption[],
  suggestions: readonly (SelectOption | string)[] | undefined
): SelectOption[] {
  const byValue = new Map(options.map((option) => [option.value, option]));
  for (const suggestion of suggestions ?? []) {
    const option = typeof suggestion === "string" ? { value: suggestion, label: suggestion } : suggestion;
    if (!byValue.has(option.value)) byValue.set(option.value, option);
  }
  return [...byValue.values()].filter((option) => !option.hidden);
}

export function revealSelectOption(listbox: HTMLElement, option: HTMLElement): void {
  const bounds = listbox.getBoundingClientRect();
  const rect = option.getBoundingClientRect();
  if (rect.top < bounds.top) listbox.scrollTop += rect.top - bounds.top;
  else if (rect.bottom > bounds.bottom) listbox.scrollTop += rect.bottom - bounds.bottom;
}
