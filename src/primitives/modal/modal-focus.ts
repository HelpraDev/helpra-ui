const focusableSelector = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "details > summary:first-of-type",
  "[tabindex]:not([tabindex='-1'])"
].join(",");

type CheckedRadiosByForm = Map<HTMLFormElement | null, Set<string>>;
type RadioLastFocusedMap = Map<HTMLFormElement | null, Map<string, HTMLInputElement>>;

const lastFocusedRadioByDialog = new WeakMap<HTMLElement, RadioLastFocusedMap>();

function portalMatchesModal(portal: Element, modalId: string): boolean {
  const attr = portal.getAttribute("data-modal-portal");
  if (attr === modalId) return true;
  return attr === "true" && portal.getAttribute("data-modal-owner") === modalId;
}

export function isOwnedModalPortal(node: Node | null, modalId: string): boolean {
  const element = node === null ? null : isElementLike(node) ? node : node.parentElement;
  if (element === null) {
    return false;
  }
  const portal = element.closest("[data-modal-portal]");
  return portal !== null && portalMatchesModal(portal, modalId);
}

export function isInsideModalScope(dialog: HTMLElement, target: Node | null, modalId: string): boolean {
  return (target !== null && dialog.contains(target)) || isOwnedModalPortal(target, modalId);
}

export function recordModalRadioFocus(dialog: HTMLElement | null, target: Node | null): void {
  if (dialog === null || target === null || !isElementLike(target) || !isNamedRadio(target)) {
    return;
  }
  const byForm =
    lastFocusedRadioByDialog.get(dialog) ?? new Map<HTMLFormElement | null, Map<string, HTMLInputElement>>();
  const form = target.form ?? null;
  const byName = byForm.get(form) ?? new Map<string, HTMLInputElement>();
  byName.set(target.name, target);
  byForm.set(form, byName);
  lastFocusedRadioByDialog.set(dialog, byForm);
}

function focusTarget(target: HTMLElement): void {
  const isNativeSummary =
    target.tagName.toUpperCase() === "SUMMARY" &&
    target.parentElement?.tagName.toUpperCase() === "DETAILS";
  if (isNativeSummary && target.tabIndex < 0 && !target.hasAttribute("tabindex")) {
    target.tabIndex = 0;
  }
  target.focus();
}

export function focusFirstDialogTarget(dialog: HTMLElement | null): void {
  if (!dialog) {
    return;
  }

  const firstTarget = tabbableElements(dialog)[0];
  if (firstTarget) {
    focusTarget(firstTarget);
    recordModalRadioFocus(dialog, firstTarget);
    return;
  }

  dialog.focus();
}

export function trapModalFocus(
  event: Pick<KeyboardEvent, "preventDefault" | "shiftKey">,
  dialog: HTMLElement | null,
  modalId: string,
  doc: Pick<Document, "activeElement" | "querySelectorAll"> = document
): void {
  if (!dialog) {
    return;
  }

  event.preventDefault();

  const tabStops = collectModalTabStops(dialog, modalId, doc);
  if (tabStops.length === 0) {
    dialog.focus();
    return;
  }

  const active = doc.activeElement;
  if (active instanceof HTMLElement) {
    recordModalRadioFocus(dialog, active);
  }

  const activeRadio = active !== null && isNamedRadio(active) ? active : null;
  const currentIndex = active instanceof HTMLElement ? tabStops.indexOf(active) : -1;

  if (currentIndex === -1) {
    const edgeTarget = event.shiftKey ? tabStops[tabStops.length - 1] : tabStops[0];
    if (edgeTarget) {
      focusTarget(edgeTarget);
      recordModalRadioFocus(dialog, edgeTarget);
    } else {
      dialog.focus();
    }
    return;
  }

  const step = event.shiftKey ? -1 : 1;
  const tabStopSet = new Set(tabStops);

  for (let offset = 1; offset <= tabStops.length; offset += 1) {
    const candidateIndex = (currentIndex + offset * step + tabStops.length) % tabStops.length;
    const candidate = tabStops[candidateIndex];
    if (
      candidate !== undefined &&
      isValidRadioAwareStop(candidate, activeRadio, tabStopSet, dialog)
    ) {
      focusTarget(candidate);
      recordModalRadioFocus(dialog, candidate);
      return;
    }
  }

  const fallback = tabStops[currentIndex];
  if (fallback) {
    focusTarget(fallback);
  } else {
    dialog.focus();
  }
}

export function isTopmostModalDialog(
  dialog: HTMLElement,
  doc: Pick<Document, "querySelectorAll"> = document
): boolean {
  const dialogs = doc.querySelectorAll('[role="dialog"][aria-modal="true"]');
  return dialogs[dialogs.length - 1] === dialog;
}

function sortSequentialTabOrder(elements: readonly HTMLElement[]): HTMLElement[] {
  return elements
    .map((element, index) => ({
      element,
      index,
      order: element.tabIndex > 0 ? element.tabIndex : 0
    }))
    .sort((a, b) => {
      if (a.order > 0 && b.order > 0) {
        return a.order !== b.order ? a.order - b.order : a.index - b.index;
      }
      if (a.order > 0) return -1;
      if (b.order > 0) return 1;
      return a.index - b.index;
    })
    .map((entry) => entry.element);
}

function collectModalTabStops(
  dialog: HTMLElement,
  modalId: string,
  doc: Pick<Document, "querySelectorAll">
): HTMLElement[] {
  const containers: HTMLElement[] = [
    dialog,
    ...Array.from(doc.querySelectorAll<HTMLElement>("[data-modal-portal]")).filter(
      (portal) => portalMatchesModal(portal, modalId) && !dialog.contains(portal)
    )
  ];

  const rawAll = containers.flatMap((container) => rawTabbableElements(container));
  const seen = new Set<HTMLElement>();
  const uniqueRaw: HTMLElement[] = [];
  for (const el of rawAll) {
    if (!seen.has(el)) {
      seen.add(el);
      uniqueRaw.push(el);
    }
  }

  const checkedRadiosByForm = collectCheckedRadiosByForm(uniqueRaw);
  return sortSequentialTabOrder(filterUncheckedRadiosInCheckedGroups(uniqueRaw, checkedRadiosByForm));
}

function isValidRadioAwareStop(
  candidate: HTMLElement,
  activeRadio: HTMLInputElement | null,
  allTargets: ReadonlySet<HTMLElement>,
  dialog: HTMLElement
): boolean {
  if (!isNamedRadio(candidate)) {
    return true;
  }
  if (activeRadio !== null && isSameRadioGroup(activeRadio, candidate)) {
    return false;
  }
  if (candidate.checked) {
    return true;
  }
  const lastFocused = lastFocusedRadioByDialog.get(dialog)?.get(candidate.form ?? null)?.get(candidate.name) ?? null;
  if (lastFocused !== null && allTargets.has(lastFocused)) {
    return candidate === lastFocused;
  }
  return true;
}

function isSameRadioGroup(left: HTMLInputElement, right: HTMLInputElement): boolean {
  return left.name === right.name && (left.form ?? null) === (right.form ?? null);
}

function tabbableElements(container: HTMLElement): HTMLElement[] {
  const raw = rawTabbableElements(container);
  return sortSequentialTabOrder(filterUncheckedRadiosInCheckedGroups(raw, collectCheckedRadiosByForm(raw)));
}

function rawTabbableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector)).filter(isTabbable);
}

function collectCheckedRadiosByForm(elements: readonly HTMLElement[]): CheckedRadiosByForm {
  const checkedRadiosByForm: CheckedRadiosByForm = new Map();
  for (const element of elements) {
    if (isNamedRadio(element) && element.checked) {
      const form = element.form ?? null;
      const names = checkedRadiosByForm.get(form) ?? new Set<string>();
      names.add(element.name);
      checkedRadiosByForm.set(form, names);
    }
  }
  return checkedRadiosByForm;
}

function filterUncheckedRadiosInCheckedGroups(
  elements: readonly HTMLElement[],
  checkedRadiosByForm: CheckedRadiosByForm
): HTMLElement[] {
  if (checkedRadiosByForm.size === 0) {
    return [...elements];
  }
  return elements.filter((element) => {
    if (!isNamedRadio(element) || element.checked) {
      return true;
    }
    return !(checkedRadiosByForm.get(element.form ?? null)?.has(element.name) ?? false);
  });
}

function isNamedRadio(element: Element): element is HTMLInputElement {
  return (
    element.tagName?.toUpperCase() === "INPUT" &&
    (element as Partial<HTMLInputElement>).type === "radio" &&
    typeof (element as Partial<HTMLInputElement>).name === "string" &&
    (element as HTMLInputElement).name.length > 0
  );
}

function isTabbable(element: HTMLElement): boolean {
  const isNativeSummary =
    element.tagName.toUpperCase() === "SUMMARY" &&
    element.parentElement?.tagName.toUpperCase() === "DETAILS";
  if (
    (!isNativeSummary && element.tabIndex < 0) ||
    (isNativeSummary && element.getAttribute("tabindex") === "-1") ||
    element.hasAttribute("disabled") ||
    (typeof element.matches === "function" && element.matches(":disabled"))
  ) {
    return false;
  }

  const view = element.ownerDocument?.defaultView ?? (typeof window === "undefined" ? null : window);
  let current: HTMLElement | null = element;
  while (current !== null) {
    if (
      current.hasAttribute("hidden") ||
      current.hasAttribute("inert") ||
      (current as { readonly inert?: boolean }).inert === true ||
      current.getAttribute("aria-hidden") === "true"
    ) {
      return false;
    }

    if (view !== null && typeof view.getComputedStyle === "function") {
      const style = view.getComputedStyle(current);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
        return false;
      }
    }

    const parent: HTMLElement | null = current.parentElement;
    if (parent !== null && parent.tagName.toUpperCase() === "DETAILS" && !(parent as HTMLDetailsElement).open) {
      const directSummary = Array.from(parent.children).find((child) => child.tagName.toUpperCase() === "SUMMARY");
      if (directSummary === undefined || !directSummary.contains(element)) {
        return false;
      }
    }

    current = parent;
  }

  return true;
}

function isElementLike(node: Node): node is Element {
  return typeof (node as Partial<Element>).closest === "function";
}
