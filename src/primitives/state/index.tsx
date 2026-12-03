import { AlertCircle, Inbox, LoaderCircle, ShieldAlert } from "lucide-react";
import { createContext, useContext, useMemo } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";

export type AppStateKind = "loading" | "empty" | "error" | "forbidden";
export type AppStateVariant = "screen" | "panel" | "list" | "form";

export interface ErrorActionConfig {
  readonly label?: string | undefined;
  readonly onAction: () => void;
}

const ErrorActionContext = createContext<ErrorActionConfig | null>(null);

export interface ErrorActionProviderProps {
  readonly children: ReactNode;
  readonly label?: string | undefined;
  readonly onAction: () => void;
}

export function ErrorActionProvider({ children, label, onAction }: ErrorActionProviderProps) {
  const value = useMemo<ErrorActionConfig>(() => ({ label, onAction }), [label, onAction]);
  return <ErrorActionContext.Provider value={value}>{children}</ErrorActionContext.Provider>;
}

export interface ProblemReportActionProviderProps {
  readonly children: ReactNode;
  readonly label?: string | undefined;
  readonly onReport: () => void;
}

/**
 * @deprecated Prefer `ErrorActionProvider`. Kept as a compatibility alias.
 */
export function ProblemReportActionProvider({ children, label, onReport }: ProblemReportActionProviderProps) {
  return (
    <ErrorActionProvider label={label} onAction={onReport}>
      {children}
    </ErrorActionProvider>
  );
}

export interface AppStateProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  readonly action?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly headingLevel?: 1 | 2 | 3 | 4 | undefined;
  readonly icon?: ReactNode | undefined;
  readonly kind: AppStateKind;
  readonly title: ReactNode;
  readonly variant?: AppStateVariant | undefined;
}

export function AppState({
  action,
  className,
  description,
  headingLevel = 2,
  icon,
  kind,
  role,
  title,
  variant = "panel",
  ...props
}: AppStateProps) {
  const labels = useHelpraLabels();
  const errorAction = useContext(ErrorActionContext);
  const Heading = `h${headingLevel}` as const;

  const defaultIcon =
    kind === "loading" ? (
      <LoaderCircle aria-hidden="true" className="helpra-state__spinner" size={18} strokeWidth={1.9} />
    ) : kind === "empty" ? (
      <Inbox aria-hidden="true" size={18} strokeWidth={1.9} />
    ) : kind === "forbidden" ? (
      <ShieldAlert aria-hidden="true" size={18} strokeWidth={1.9} />
    ) : (
      <AlertCircle aria-hidden="true" size={18} strokeWidth={1.9} />
    );

  const resolvedRole = role ?? (kind === "error" || kind === "forbidden" ? "alert" : "status");

  return (
    <div
      {...props}
      className={cx("helpra-state", `helpra-state--${kind}`, `helpra-state--${variant}`, className)}
      data-kind={kind}
      data-variant={variant}
      role={resolvedRole}
    >
      <span aria-hidden="true" className="helpra-state__icon">
        {icon ?? defaultIcon}
      </span>
      <div className="helpra-state__body">
        <Heading className="helpra-state__title">{title}</Heading>
        {description !== undefined && description !== null ? (
          <p className="helpra-state__description">{description}</p>
        ) : null}
        {kind === "error" && errorAction !== null ? (
          <button className="helpra-state__report" onClick={errorAction.onAction} type="button">
            {errorAction.label ?? labels.reportError}
          </button>
        ) : null}
      </div>
      {action !== undefined && action !== null ? <div className="helpra-state__action">{action}</div> : null}
    </div>
  );
}

export type SpecificStateProps = Omit<AppStateProps, "kind">;

export function LoadingState(props: SpecificStateProps) {
  return <AppState {...props} kind="loading" />;
}

export function EmptyState(props: SpecificStateProps) {
  return <AppState {...props} kind="empty" />;
}

export function ErrorState(props: SpecificStateProps) {
  return <AppState {...props} kind="error" />;
}

export function ForbiddenState(props: SpecificStateProps) {
  return <AppState {...props} kind="forbidden" />;
}
