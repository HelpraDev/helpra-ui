import { ChevronRight } from "lucide-react";
import { forwardRef } from "react";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { cx } from "../../primitives/utils/cx.js";
import { ShellNavIconGraphic } from "../app-shell/shell-navigation.js";
import type { ShellNavIcon } from "../app-shell/shell-navigation.js";

export { WindowBarTitleMenu } from "./window-title-menu.js";
export type { WindowBarTitleMenuProps } from "./window-title-menu.js";

export interface WindowBarProps {
  readonly className?: string | undefined;
  readonly headingLevel?: 1 | 2 | undefined;
  readonly icon?: ShellNavIcon | undefined;
  readonly iconNode?: ReactNode | undefined;
  readonly title: ReactNode;
  readonly titleAddon?: ReactNode | undefined;
  readonly titleControl?: ReactNode | undefined;
  readonly titleId?: string | undefined;
  readonly tools?: ReactNode | undefined;
}

export function WindowBar({
  className,
  headingLevel = 2,
  icon,
  iconNode,
  title,
  titleAddon,
  titleControl,
  titleId,
  tools
}: WindowBarProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <header className={cx("helpra-window-bar", className)}>
      <div className="helpra-window-bar__title">
        {titleControl ?? (
          <>
            {icon ? (
              <span className="helpra-window-bar__icon">
                <ShellNavIconGraphic icon={icon} size={16} />
              </span>
            ) : (
              iconNode
            )}
            <Heading id={titleId}>{title}</Heading>
          </>
        )}
        {titleAddon}
      </div>
      {tools !== undefined && tools !== null ? <div className="helpra-window-bar__tools">{tools}</div> : null}
    </header>
  );
}

export interface WindowBarToolProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly label: string;
  readonly pressed?: boolean | undefined;
}

export const WindowBarTool = forwardRef<HTMLButtonElement, WindowBarToolProps>(function WindowBarTool(
  { className, label, pressed, type = "button", ...props },
  ref
) {
  return (
    <button
      {...props}
      aria-label={label}
      aria-pressed={pressed}
      className={cx("helpra-window-bar__tool", pressed && "is-pressed", className)}
      ref={ref}
      title={label}
      type={type}
    />
  );
});

export interface WindowBarCountProps {
  readonly count: number;
  readonly label: string;
}

export function WindowBarCount({ count, label }: WindowBarCountProps) {
  return (
    <span aria-label={label} className="helpra-window-bar__count" title={label}>
      {count}
    </span>
  );
}

export interface WindowBarCrumbProps {
  readonly children: ReactNode;
}

export function WindowBarCrumb({ children }: WindowBarCrumbProps) {
  return (
    <span className="helpra-window-bar__crumb">
      <ChevronRight aria-hidden="true" size={14} strokeWidth={1.9} />
      <span>{children}</span>
    </span>
  );
}

export const windowEdges = ["none", "left", "right", "both", "detached"] as const;
export type WindowEdges = (typeof windowEdges)[number];

export interface WindowProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  readonly children: ReactNode;
  readonly detached?: boolean | undefined;
  readonly edges?: WindowEdges | undefined;
  readonly headingLevel?: 1 | 2 | undefined;
  readonly icon?: ReactNode | undefined;
  readonly navIcon?: ShellNavIcon | undefined;
  readonly title: ReactNode;
  readonly titleAddon?: ReactNode | undefined;
  readonly tools?: ReactNode | undefined;
}

export function Window({
  children,
  className,
  detached = false,
  edges,
  headingLevel = 1,
  icon,
  navIcon,
  title,
  titleAddon,
  tools,
  ...props
}: WindowProps) {
  const resolvedEdges: WindowEdges = edges ?? (detached ? "detached" : "none");
  const roundedEdgesAttr =
    resolvedEdges === "left" || resolvedEdges === "right"
      ? resolvedEdges
      : resolvedEdges === "both" || resolvedEdges === "detached"
        ? "both"
        : undefined;
  const edgeClass =
    resolvedEdges === "detached"
      ? "helpra-window--detached"
      : resolvedEdges === "none"
        ? undefined
        : `helpra-window--edges-${resolvedEdges}`;

  return (
    <section
      {...props}
      aria-label={typeof title === "string" ? title : undefined}
      className={cx("helpra-window", edgeClass, className)}
      data-rounded-edges={roundedEdgesAttr}
    >
      <WindowBar
        headingLevel={headingLevel}
        icon={navIcon}
        iconNode={icon}
        title={title}
        titleAddon={titleAddon}
        tools={tools}
      />
      <div className="helpra-window__body">{children}</div>
    </section>
  );
}
