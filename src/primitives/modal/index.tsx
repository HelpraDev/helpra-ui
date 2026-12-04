import { X } from "lucide-react";
import { useId, useInsertionEffect, useLayoutEffect, useRef } from "react";
import type { HTMLAttributes, PointerEvent, ReactNode, RefObject } from "react";
import { Button } from "../button/index.js";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";
import {
  acquireModalScrollLock,
  isEscapeHandled,
  releaseModalScrollLock
} from "../utils/overlay-escape.js";
import { showOverlayPopover } from "../utils/overlay-portal.js";
import { isOverlayPressHandled } from "../utils/use-overlay-dismissal.js";
import { activateModalDialog, activeNativeModal, isMountingModalTarget } from "./modal-activation.js";
import { leaveClosingCopyOnDetach } from "./modal-closing.js";
import {
  focusFirstDialogTarget,
  isInsideModalScope,
  isTopmostModalDialog,
  recordModalRadioFocus,
  trapModalFocus
} from "./modal-focus.js";

export { leaveClosingCopyOnDetach, useClosingCopyRef } from "./modal-closing.js";
export {
  focusFirstDialogTarget,
  isInsideModalScope,
  isOwnedModalPortal,
  isTopmostModalDialog,
  recordModalRadioFocus,
  trapModalFocus
} from "./modal-focus.js";

export interface ModalProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  readonly children: ReactNode;
  readonly closeLabel?: string | undefined;
  readonly description?: ReactNode | undefined;
  readonly dismissible?: boolean | undefined;
  readonly footer?: ReactNode | undefined;
  readonly heading: ReactNode;
  readonly initialFocus?: RefObject<HTMLElement | null> | string | undefined;
  readonly onClose: () => void;
  readonly open: boolean;
}

export function Modal({
  children,
  className,
  closeLabel,
  description,
  dismissible = true,
  footer,
  heading,
  initialFocus,
  onClose,
  open,
  ...props
}: ModalProps) {
  const labels = useHelpraLabels();
  const modalId = useId();
  const headingId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef({ dismissible, initialFocus, onClose });
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    optionsRef.current = { dismissible, initialFocus, onClose };
  });

  // Capture the opener before React applies a child's autoFocus in the layout phase.
  useInsertionEffect(() => {
    if (!open) return;
    const activeElement = document.activeElement;
    previouslyFocusedElementRef.current = activeElement instanceof HTMLElement ? activeElement : null;
  }, [open]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const backdrop = backdropRef.current;
    if (!open || !dialog || !backdrop) return;
    const doc = dialog.ownerDocument;
    const view = doc.defaultView;
    const autofocus = dialog.contains(doc.activeElement) ? doc.activeElement : null;
    const deactivate = activateModalDialog(dialog, backdrop);
    const hidePopover = showOverlayPopover(backdrop);
    acquireModalScrollLock(doc);
    const focusFrame = view?.requestAnimationFrame(() => {
      if (!isTopmostModalDialog(dialog, doc)) return;
      const initial = optionsRef.current.initialFocus;
      const target = typeof initial === "string" ? dialog.querySelector<HTMLElement>(initial) : initial?.current;
      if (target && dialog.contains(target)) target.focus({ preventScroll: true });
      else {
        const autoTarget = dialog.querySelector<HTMLElement>("[autofocus]") ??
          (autofocus instanceof HTMLElement ? autofocus : null);
        autoTarget?.focus({ preventScroll: true });
      }
      if (!isInsideModalScope(dialog, doc.activeElement, modalId)) focusFirstDialogTarget(dialog);
    });

    function containKeyboardFocus(event: KeyboardEvent): void {
      if (!isTopmostModalDialog(dialogElement, doc)) return;
      if (event.key === "Escape" && optionsRef.current.dismissible && !isEscapeHandled(event)) {
        event.preventDefault();
        optionsRef.current.onClose();
        return;
      }

      if (event.key === "Tab") {
        trapModalFocus(event, dialogElement, modalId, doc);
      }
    }

    function handleFocusIn(event: FocusEvent): void {
      // React focuses a new modal's autoFocus control before the modal registers in its layout effect.
      if (isMountingModalTarget(event.target, doc)) return;
      if (!isTopmostModalDialog(dialogElement, doc)) {
        return;
      }
      const target = event.target as Node | null;
      if (isInsideModalScope(dialogElement, target, modalId)) {
        recordModalRadioFocus(dialogElement, target);
        return;
      }
      if (target !== null) {
        focusFirstDialogTarget(dialogElement);
      }
    }

    const dialogElement = dialog;
    doc.addEventListener("keydown", containKeyboardFocus);
    doc.addEventListener("focusin", handleFocusIn);

    return () => {
      if (focusFrame !== undefined) view?.cancelAnimationFrame(focusFrame);
      releaseModalScrollLock(doc);
      doc.removeEventListener("keydown", containKeyboardFocus);
      doc.removeEventListener("focusin", handleFocusIn);
      const wasTopmost = deactivate();
      hidePopover();
      if (!wasTopmost) return;
      const native = activeNativeModal(doc);
      const previous = previouslyFocusedElementRef.current;
      if (previous?.isConnected && (!native || native.contains(previous))) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [modalId, open]);

  if (!open) {
    return null;
  }

  function closeOnBackdrop(event: PointerEvent<HTMLDivElement>): void {
    const dialog = dialogRef.current;
    if (dismissible && event.target === event.currentTarget && dialog &&
        isTopmostModalDialog(dialog, dialog.ownerDocument) && !isOverlayPressHandled(event.nativeEvent)) {
      event.preventDefault();
      onClose();
    }
  }

  const effectiveCloseLabel = closeLabel ?? labels.closeDialog;

  return (
    <div className="helpra-modal-backdrop" onPointerDown={closeOnBackdrop} ref={(node) => {
      backdropRef.current = node;
      leaveClosingCopyOnDetach(node);
    }}>
      <div
        {...props}
        aria-describedby={description ? descriptionId : undefined}
        aria-labelledby={headingId}
        aria-modal="true"
        className={cx("helpra-modal", className)}
        data-modal-id={modalId}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <div className="helpra-modal__header">
          <div className="helpra-modal__titles">
            <h2 id={headingId}>{heading}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          {dismissible ? (
            <Button
              aria-label={effectiveCloseLabel}
              className="helpra-modal__close"
              onClick={onClose}
              size="sm"
              variant="ghost"
            >
              <X aria-hidden="true" size={16} strokeWidth={2} />
            </Button>
          ) : null}
        </div>
        <div className="helpra-modal__body">{children}</div>
        {footer ? <div className="helpra-modal__footer">{footer}</div> : null}
      </div>
    </div>
  );
}
