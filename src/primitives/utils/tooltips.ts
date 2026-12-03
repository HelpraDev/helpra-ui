const tooltipDelayMs = 450;
const tooltipGap = 6;
const tooltipViewportMargin = 8;

export function installHelpraTooltips(doc: Document = document): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let activeTarget: HTMLElement | null = null;
  let storedTitle: string | null = null;
  let timer = 0;

  const tip = doc.createElement("div");
  tip.className = "helpra-tooltip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;

  function restoreTitle(): void {
    if (activeTarget !== null && storedTitle !== null) {
      activeTarget.setAttribute("title", storedTitle);
    }
    storedTitle = null;
  }

  function hide(): void {
    window.clearTimeout(timer);
    timer = 0;
    restoreTitle();
    activeTarget = null;
    tip.hidden = true;
  }

  function positionTip(target: HTMLElement): void {
    if (!tip.isConnected) {
      doc.body.appendChild(tip);
    }
    const rect = target.getBoundingClientRect();
    tip.hidden = false;
    const tipRect = tip.getBoundingClientRect();
    let left = rect.left + (rect.width - tipRect.width) / 2;
    left = Math.max(tooltipViewportMargin, Math.min(left, window.innerWidth - tipRect.width - tooltipViewportMargin));
    let top = rect.top - tipRect.height - tooltipGap;
    if (top < tooltipViewportMargin) {
      top = rect.bottom + tooltipGap;
    }
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function scheduleShow(target: HTMLElement): void {
    const title = target.getAttribute("title");
    if (!title) return;
    if (activeTarget === target) return;
    hide();
    activeTarget = target;
    storedTitle = title;
    target.removeAttribute("title");
    tip.textContent = title;
    timer = window.setTimeout(() => {
      if (activeTarget === target && target.isConnected) {
        positionTip(target);
      }
    }, tooltipDelayMs);
  }

  const onPointerOver = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[title]") : null;
    if (target !== null) {
      scheduleShow(target);
    }
  };

  const onPointerOut = (event: PointerEvent) => {
    if (activeTarget === null) return;
    const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (related !== null && activeTarget.contains(related)) return;
    hide();
  };

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>("[title]") : null;
    if (target !== null) {
      scheduleShow(target);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") hide();
  };

  doc.addEventListener("pointerover", onPointerOver);
  doc.addEventListener("pointerout", onPointerOut);
  doc.addEventListener("focusin", onFocusIn);
  doc.addEventListener("focusout", hide);
  doc.addEventListener("pointerdown", hide);
  doc.addEventListener("keydown", onKeyDown);
  window.addEventListener("scroll", hide, true);

  return () => {
    hide();
    tip.remove();
    doc.removeEventListener("pointerover", onPointerOver);
    doc.removeEventListener("pointerout", onPointerOut);
    doc.removeEventListener("focusin", onFocusIn);
    doc.removeEventListener("focusout", hide);
    doc.removeEventListener("pointerdown", hide);
    doc.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("scroll", hide, true);
  };
}
