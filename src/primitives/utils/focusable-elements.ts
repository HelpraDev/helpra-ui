const focusableSelector = [
  "button",
  "select",
  "textarea",
  "input",
  "a[href]",
  "details > summary:first-of-type",
  "[tabindex]:not([tabindex='-1'])"
].join(",");

export function focusableElementsFor(container: HTMLElement): readonly HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector)).filter(isFocusableElement);
}

export function trapTabKeyInContainer(
  event: { readonly preventDefault: () => void; readonly shiftKey: boolean },
  container: HTMLElement
): void {
  const focusables = focusableElementsFor(container);
  const first = focusables[0];
  const last = focusables.at(-1);
  if (first === undefined || last === undefined) {
    event.preventDefault();
    container.focus({ preventScroll: true });
    return;
  }
  const active = document.activeElement;
  if (event.shiftKey) {
    if (active === first || active === container || !container.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (active === last || !container.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

function isFocusableElement(element: HTMLElement): boolean {
  return !element.hasAttribute("disabled") && element.tabIndex >= 0 && isVisibleElement(element);
}

function isVisibleElement(element: HTMLElement): boolean {
  return element.offsetParent !== null || element === document.activeElement;
}
