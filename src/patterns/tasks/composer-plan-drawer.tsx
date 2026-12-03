import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { StatusRing, taskStatusLabels } from "./status-ring.js";
import type { TaskStatus } from "./status-ring.js";

interface PlanEntry {
  readonly title: string;
  readonly role?: ReactNode;
  readonly status: TaskStatus;
}

export interface PlanStep extends PlanEntry {
  readonly id: string;
  readonly children?: readonly PlanStep[];
}

export interface ComposerPlanDrawerProps {
  readonly active: PlanEntry;
  readonly count: ReactNode;
  readonly steps: readonly PlanStep[];
  readonly statusLabels?: Partial<Record<TaskStatus, string>>;
}

function PlanRows({ steps, statusLabels }: Required<Pick<ComposerPlanDrawerProps, "steps" | "statusLabels">>) {
  return <ol className="helpra-plan__rows">{steps.map(step => <li key={step.id}>
    <div className="helpra-plan__row" data-status={step.status}>
      <StatusRing status={step.status} label={statusLabels[step.status] ?? taskStatusLabels[step.status]} />
      <span className="helpra-plan__title">{step.title}</span>{step.role && <small>{step.role}</small>}
    </div>
    {step.children?.length ? <PlanRows steps={step.children} statusLabels={statusLabels} /> : null}
  </li>)}</ol>;
}

/** Mount in Composer.chips or immediately above Composer. */
export function ComposerPlanDrawer({ active, count, steps, statusLabels = {} }: ComposerPlanDrawerProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <div className="helpra-plan">
    <button aria-controls={id} aria-expanded={open} className="helpra-pattern-trigger helpra-plan__summary"
      onClick={() => setOpen(!open)} type="button">
      <StatusRing status={active.status} label={statusLabels[active.status] ?? taskStatusLabels[active.status]} />
      <strong>{active.title}</strong><small>{active.role}</small><span>{count}</span>
      <ChevronDown aria-hidden="true" size={14} />
    </button>
    <div className="helpra-plan__body" hidden={!open} id={id}>
      <PlanRows steps={steps} statusLabels={statusLabels} />
    </div>
  </div>;
}
