import { ChevronDown } from "lucide-react";
import { Badge } from "../../primitives/badge/index.js";
import type { BadgeTone } from "../../primitives/badge/index.js";
import { RowCard } from "../../primitives/card/index.js";
import { StatusRing, taskStatusLabels } from "./status-ring.js";
import type { TaskStatus } from "./status-ring.js";

type Section = "needs_you" | "running" | "waiting" | "finished";
const sectionOrder: readonly Section[] = ["needs_you", "running", "waiting", "finished"];
const sectionLabels = { needs_you: "Ждут вас", running: "В работе", waiting: "Ожидают", finished: "Завершены" };
const statusSection: Record<TaskStatus, Section> = {
  needs_you: "needs_you", running: "running", waiting: "waiting", blocked: "waiting",
  pending: "waiting", done: "finished", cancelled: "finished"
};
const statusTone: Record<TaskStatus, BadgeTone> = {
  needs_you: "warning", running: "info", waiting: "warning", blocked: "danger",
  pending: "neutral", done: "success", cancelled: "neutral"
};

interface TaskRow {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
}

export type QueueTask = TaskRow & (
  | { readonly status: "needs_you"; readonly soft?: boolean }
  | { readonly status: "waiting" | "blocked" | "pending"; readonly blocker?: string }
  | { readonly status: "running" | "cancelled" | "done" }
);

export interface TaskQueuePanelProps {
  readonly tasks: readonly QueueTask[];
  readonly labels?: Partial<Record<Section | "soft", string>>;
  readonly statusLabels?: Partial<Record<TaskStatus, string>>;
  readonly onSelect?: (id: string) => void;
}

export function TaskQueuePanel({ tasks, labels, statusLabels, onSelect }: TaskQueuePanelProps) {
  function renderTask(task: QueueTask) {
    const status = statusLabels?.[task.status] ?? taskStatusLabels[task.status];
    const blocker = "blocker" in task ? task.blocker : undefined;
    return <RowCard key={task.id} as={onSelect ? "button" : "div"}
      description={task.description} leading={<StatusRing status={task.status} label={blocker ? status : undefined} />}
      onClick={onSelect && (() => onSelect(task.id))} title={task.title}
      trailing={<Badge tone={blocker ? "warning" : statusTone[task.status]}>{blocker ?? status}</Badge>} />;
  }
  return <div className="helpra-task-queue">{sectionOrder.map(section => {
    const rows = tasks.filter(task => statusSection[task.status] === section);
    const soft = rows.filter(task => task.status === "needs_you" && task.soft);
    return <details key={section} open={section === "needs_you"}>
      <summary className="helpra-pattern-trigger"><span>{labels?.[section] ?? sectionLabels[section]}</span>
        <Badge>{rows.length}</Badge><ChevronDown aria-hidden="true" size={14} /></summary>
      {rows.filter(task => !(task.status === "needs_you" && task.soft)).map(renderTask)}
      {soft.length > 0 && <div className="helpra-task-queue__soft">
        <small>{labels?.soft ?? "Можно позже"}</small>{soft.map(renderTask)}</div>}
    </details>;
  })}</div>;
}
