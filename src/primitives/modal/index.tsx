import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import type { HTMLAttributes, MouseEvent, ReactNode } from "react";
import { Button } from "../button/index.js";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";
import {
  acquireModalScrollLock,
  isEscapeHandled,
  releaseModalScrollLock
} from "../utils/overlay-escape.js";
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
  onClose,
  open,
  ...props
}: ModalProps) {
  const labels = useHelpraLabels();
  const modalId = useId();
  const headingId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const activeElement = document.activeElement;
    const focusFrame = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (
        dialog === null ||
        !isTopmostModalDialog(dialog) ||
        isInsideModalScope(dialog, document.activeElement, modalId)
      ) {
        return;
      }
      focusFirstDialogTarget(dialog);
    });

    previouslyFocusedElementRef.current = activeElement instanceof HTMLElement ? activeElement : null;
    acquireModalScrollLock(document);

    function containKeyboardFocus(event: KeyboardEvent): void {
      const dialog = dialogRef.current;
      if (dialog === null || !isTopmostModalDialog(dialog)) {
        return;
      }

      if (event.key === "Escape" && dismissible) {
        if (isEscapeHandled(event)) {
          return;
        }
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === "Tab") {
        trapModalFocus(event, dialog, modalId);
      }
    }

    function handleFocusIn(event: FocusEvent): void {
      const dialog = dialogRef.current;
      if (dialog === null || !isTopmostModalDialog(dialog)) {
        return;
      }
      const target = event.target as Node | null;
      if (isInsideModalScope(dialog, target, modalId)) {
        recordModalRadioFocus(dialog, target);
        return;
      }
      if (target !== null) {
        focusFirstDialogTarget(dialog);
      }
    }

    document.addEventListener("keydown", containKeyboardFocus);
    document.addEventListener("focusin", handleFocusIn);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      releaseModalScrollLock(document);
      document.removeEventListener("keydown", containKeyboardFocus);
      document.removeEventListener("focusin", handleFocusIn);
      const previous = previouslyFocusedElementRef.current;
      previouslyFocusedElementRef.current = null;
      if (previous !== null && previous.isConnected) {
        previous.focus();
      }
    };
  }, [dismissible, modalId, open]);

  if (!open) {
    return null;
  }

  function closeOnBackdrop(event: MouseEvent<HTMLDivElement>): void {
    if (dismissible && event.target === event.currentTarget) {
      onClose();
    }
  }

  const effectiveCloseLabel = closeLabel ?? labels.closeDialog;

  return (
    <div className="helpra-modal-backdrop" onMouseDown={closeOnBackdrop} ref={leaveClosingCopyOnDetach}>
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
