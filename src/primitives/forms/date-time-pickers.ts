export interface HelpraDateTimePickerOptions {
  readonly locale?: string | undefined;
  readonly todayLabel?: string | undefined;
  readonly clearLabel?: string | undefined;
}

/**
 * Installs lightweight keyboard/pointer enhancement hooks for native date/time inputs.
 * Returns a cleanup callback that detaches all listeners.
 */
export function installHelpraDateTimePickers(
  doc: Document = document,
  _options: HelpraDateTimePickerOptions = {}
): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.type !== "date" && target.type !== "time") return;
    if (event.key === "Escape") {
      target.blur();
    }
  };

  doc.addEventListener("keydown", onKeyDown);
  return () => {
    doc.removeEventListener("keydown", onKeyDown);
  };
}
