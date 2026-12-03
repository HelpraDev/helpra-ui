import { useCallback, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { cx } from "../../primitives/utils/cx.js";

export const panelResizeTrackSize = 14;

export interface PanelResizeHandlers {
  readonly onDoubleClick: () => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  readonly onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
}

export interface UsePanelResizerOptions {
  readonly defaultValue: number;
  readonly disabled?: boolean | undefined;
  readonly direction?: 1 | -1 | undefined;
  readonly max: number;
  readonly min: number;
  readonly onChange: (value: number) => void;
  readonly onCommit?: ((value: number) => void) | undefined;
  readonly step?: number | undefined;
  readonly value: number;
}

export interface UsePanelResizerResult {
  readonly isResizing: boolean;
  readonly resizeProps: PanelResizeHandlers;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function usePanelResizer({
  defaultValue,
  disabled = false,
  direction = 1,
  max,
  min,
  onChange,
  onCommit,
  step = 16,
  value
}: UsePanelResizerOptions): UsePanelResizerResult {
  const [isResizing, setIsResizing] = useState(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (disabled || event.button !== 0) return;
      event.preventDefault();
      const target = event.currentTarget;
      const startX = event.clientX;
      const startValue = valueRef.current;
      let latest = startValue;
      setIsResizing(true);

      const onMove = (moveEvent: globalThis.PointerEvent) => {
        latest = clamp(startValue + (moveEvent.clientX - startX) * direction, min, max);
        onChange(latest);
      };

      const onEnd = () => {
        setIsResizing(false);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
        onCommit?.(latest);
      };

      target.setPointerCapture?.(event.pointerId);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
    },
    [direction, disabled, max, min, onChange, onCommit]
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return;
      let next: number | null = null;
      if (event.key === "ArrowRight") next = clamp(valueRef.current + step * direction, min, max);
      else if (event.key === "ArrowLeft") next = clamp(valueRef.current - step * direction, min, max);
      else if (event.key === "Home") next = min;
      else if (event.key === "End") next = max;
      if (next === null) return;
      event.preventDefault();
      onChange(next);
      onCommit?.(next);
    },
    [direction, disabled, max, min, onChange, onCommit, step]
  );

  const onDoubleClick = useCallback(() => {
    if (disabled) return;
    const reset = clamp(defaultValue, min, max);
    onChange(reset);
    onCommit?.(reset);
  }, [defaultValue, disabled, max, min, onChange, onCommit]);

  return {
    isResizing,
    resizeProps: { onDoubleClick, onKeyDown, onPointerDown }
  };
}

export const useHorizontalResizer = usePanelResizer;

export interface UseShellSidebarResizeOptions {
  readonly defaultWidth?: number | undefined;
  readonly disabled?: boolean | undefined;
  readonly maxWidth?: number | undefined;
  readonly minWidth?: number | undefined;
  readonly onChange: (width: number) => void;
  readonly onCommit?: ((width: number) => void) | undefined;
  readonly width: number;
}

export function useShellSidebarResize({
  defaultWidth = 240,
  disabled = false,
  maxWidth = 360,
  minWidth = 200,
  onChange,
  onCommit,
  width
}: UseShellSidebarResizeOptions): UsePanelResizerResult {
  return usePanelResizer({
    defaultValue: defaultWidth,
    disabled,
    direction: 1,
    max: maxWidth,
    min: minWidth,
    onChange,
    onCommit,
    value: width
  });
}

export interface PanelResizeHandleProps {
  readonly className?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly isResizing?: boolean | undefined;
  readonly label: string;
  readonly max: number;
  readonly min: number;
  readonly orientation?: "horizontal" | "vertical" | undefined;
  readonly resizeProps: PanelResizeHandlers;
  readonly value: number;
}

export function PanelResizeHandle({
  className,
  disabled = false,
  isResizing = false,
  label,
  max,
  min,
  orientation = "vertical",
  resizeProps,
  value
}: PanelResizeHandleProps) {
  return (
    <div
      aria-disabled={disabled || undefined}
      aria-label={label}
      aria-orientation={orientation}
      aria-valuemax={max}
      aria-valuemin={min}
      aria-valuenow={Math.round(value)}
      className={cx(
        "helpra-panel-resizer",
        `helpra-panel-resizer--${orientation}`,
        isResizing && "is-resizing",
        disabled && "is-disabled",
        className
      )}
      onDoubleClick={resizeProps.onDoubleClick}
      onKeyDown={resizeProps.onKeyDown}
      onPointerDown={resizeProps.onPointerDown}
      role="separator"
      tabIndex={disabled ? -1 : 0}
    />
  );
}
