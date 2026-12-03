export interface FieldValidationMessages {
  readonly valueMissing?: string | undefined;
  readonly typeMismatch?: string | undefined;
  readonly patternMismatch?: string | undefined;
  readonly tooShort?: string | undefined;
  readonly tooLong?: string | undefined;
  readonly rangeUnderflow?: string | undefined;
  readonly rangeOverflow?: string | undefined;
  readonly badInput?: string | undefined;
  readonly fallback?: string | undefined;
}

const defaultMessages = {
  valueMissing: "Заполните это поле",
  typeMismatch: "Проверьте формат значения",
  patternMismatch: "Значение не соответствует формату",
  tooShort: "Слишком короткое значение",
  tooLong: "Слишком длинное значение",
  rangeUnderflow: "Значение меньше допустимого",
  rangeOverflow: "Значение больше допустимого",
  badInput: "Введите корректное значение",
  fallback: "Проверьте значение поля"
} as const;

export function fieldValidationMessageFor(
  field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  messages: FieldValidationMessages = {}
): string {
  const validity = field.validity;
  if (validity.customError && field.validationMessage) return field.validationMessage;
  if (validity.valueMissing) return messages.valueMissing ?? defaultMessages.valueMissing;
  if (validity.typeMismatch) return messages.typeMismatch ?? defaultMessages.typeMismatch;
  if (validity.patternMismatch) return messages.patternMismatch ?? defaultMessages.patternMismatch;
  if (validity.tooShort) return messages.tooShort ?? defaultMessages.tooShort;
  if (validity.tooLong) return messages.tooLong ?? defaultMessages.tooLong;
  if (validity.rangeUnderflow) return messages.rangeUnderflow ?? defaultMessages.rangeUnderflow;
  if (validity.rangeOverflow) return messages.rangeOverflow ?? defaultMessages.rangeOverflow;
  if (validity.badInput) return messages.badInput ?? defaultMessages.badInput;
  return field.validationMessage || (messages.fallback ?? defaultMessages.fallback);
}

export function installHelpraFieldValidation(
  doc: Document = document,
  messages: FieldValidationMessages = {}
): () => void {
  const onInvalid = (event: Event) => {
    const target = event.target;
    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLSelectElement)
    ) {
      return;
    }
    event.preventDefault();
    target.setAttribute("aria-invalid", "true");
    target.dataset["helpraValidationMessage"] = fieldValidationMessageFor(target, messages);
  };

  const onInput = (event: Event) => {
    const target = event.target;
    if (
      !(target instanceof HTMLInputElement) &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLSelectElement)
    ) {
      return;
    }
    if (target.dataset["helpraValidationMessage"] && target.validity.valid) {
      target.removeAttribute("aria-invalid");
      delete target.dataset["helpraValidationMessage"];
    }
  };

  doc.addEventListener("invalid", onInvalid, true);
  doc.addEventListener("input", onInput, true);
  doc.addEventListener("change", onInput, true);

  return () => {
    doc.removeEventListener("invalid", onInvalid, true);
    doc.removeEventListener("input", onInput, true);
    doc.removeEventListener("change", onInput, true);
  };
}
