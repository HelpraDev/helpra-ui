import { Minus, Square, X } from "lucide-react";
import { useId } from "react";
import type { ReactNode } from "react";
import { Card } from "../../primitives/card/index.js";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";
import { HelpraLogo } from "../../workspace/brand/logo.js";

export const setupWindowControls = ["macos", "desktop", "none"] as const;
export type SetupWindowControls = (typeof setupWindowControls)[number];

export const setupWindowSurfaces = ["panel", "panel-strong"] as const;
export type SetupWindowSurface = (typeof setupWindowSurfaces)[number];

const validControls = new Set<string>(setupWindowControls);
const validSurfaces = new Set<string>(setupWindowSurfaces);

export interface SetupWindowCardProps {
  readonly title: string;
  readonly description?: ReactNode | undefined;
  readonly brand?: ReactNode | undefined;
  readonly trafficLights?: boolean | undefined;
  readonly windowControls?: SetupWindowControls | undefined;
  readonly surface?: SetupWindowSurface | undefined;
  readonly onMinimize?: (() => void) | undefined;
  readonly onMaximize?: (() => void) | undefined;
  readonly onClose?: (() => void) | undefined;
  readonly minimizeLabel?: string | undefined;
  readonly maximizeLabel?: string | undefined;
  readonly closeLabel?: string | undefined;
  readonly children?: ReactNode | undefined;
  readonly items?: readonly { readonly id: string; readonly icon: ReactNode; readonly label: ReactNode }[] | undefined;
  readonly note?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
}

interface DesktopControlSpec {
  readonly glyph: ReactNode;
  readonly handler: (() => void) | undefined;
  readonly key: "minimize" | "maximize" | "close";
  readonly label: string;
}

export function SetupWindowCard({
  title,
  description,
  brand = <HelpraLogo compact />,
  trafficLights,
  windowControls,
  surface,
  onMinimize,
  onMaximize,
  onClose,
  minimizeLabel,
  maximizeLabel,
  closeLabel,
  children,
  items,
  note,
  actions
}: SetupWindowCardProps) {
  const id = useId();
  const labels = useHelpraLabels();

  const resolvedControls: SetupWindowControls =
    windowControls !== undefined && validControls.has(windowControls)
      ? windowControls
      : trafficLights
        ? "macos"
        : "none";
  const explicitSurface: SetupWindowSurface | undefined =
    surface !== undefined && validSurfaces.has(surface) ? surface : undefined;

  const hasDesktopHandlers =
    onMinimize !== undefined || onMaximize !== undefined || onClose !== undefined;

  const desktopControlSpecs: readonly DesktopControlSpec[] = [
    {
      glyph: <Minus aria-hidden="true" size={12} strokeWidth={1.9} />,
      handler: onMinimize,
      key: "minimize",
      label: minimizeLabel ?? labels.collapse
    },
    {
      glyph: <Square aria-hidden="true" size={10} strokeWidth={1.9} />,
      handler: onMaximize,
      key: "maximize",
      label: maximizeLabel ?? labels.expand
    },
    {
      glyph: <X aria-hidden="true" size={13} strokeWidth={1.9} />,
      handler: onClose,
      key: "close",
      label: closeLabel ?? labels.closeDialog
    }
  ];

  return (
    <div className="helpra-setup">
      <Card
        aria-labelledby={id}
        className={cx(
          "helpra-setup__window",
          explicitSurface !== undefined && `helpra-setup__window--${explicitSurface}`
        )}
        data-surface={explicitSurface}
        data-window-controls={resolvedControls}
      >
        <div
          className={cx(
            "helpra-setup__bar",
            resolvedControls === "desktop" && "helpra-setup__bar--desktop"
          )}
        >
          {resolvedControls === "macos" ? (
            <span aria-hidden="true" className="helpra-setup__lights">
              <i />
              <i />
              <i />
            </span>
          ) : null}
          {brand}
          {resolvedControls === "desktop" ? (
            <span
              aria-hidden={hasDesktopHandlers ? undefined : "true"}
              className="helpra-setup__desktop-controls"
            >
              {desktopControlSpecs.map((control) => {
                if (control.handler !== undefined) {
                  return (
                    <button
                      aria-label={control.label}
                      className={cx("helpra-setup__control", `helpra-setup__control--${control.key}`)}
                      key={control.key}
                      onClick={control.handler}
                      title={control.label}
                      type="button"
                    >
                      {control.glyph}
                    </button>
                  );
                }
                return (
                  <span
                    aria-hidden="true"
                    className={cx(
                      "helpra-setup__control",
                      "helpra-setup__control--static",
                      `helpra-setup__control--${control.key}`
                    )}
                    key={control.key}
                  >
                    {control.glyph}
                  </span>
                );
              })}
            </span>
          ) : null}
        </div>
        <header>
          <h2 id={id}>{title}</h2>
          {description && <div>{description}</div>}
        </header>
        {children}
        {items?.length ? (
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <span aria-hidden="true">{item.icon}</span>
                {item.label}
              </li>
            ))}
          </ul>
        ) : null}
        {note && <div className="helpra-setup__note">{note}</div>}
        {actions && <footer className="helpra-pattern-actions">{actions}</footer>}
      </Card>
    </div>
  );
}
