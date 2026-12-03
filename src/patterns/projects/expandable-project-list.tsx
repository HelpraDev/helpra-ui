import { ChevronDown, ChevronRight, Folder, LayoutGrid } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Badge } from "../../primitives/badge/index.js";
import { sanitizeSafeHref } from "../safe-href.js";

export interface ProjectCanvas {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly pending: number;
}

export interface PreviewProject {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly icon?: ReactNode;
  readonly system?: { readonly href: string; readonly label: string };
  readonly canvases: readonly ProjectCanvas[];
}

export interface ExpandableProjectListProps {
  readonly projects: readonly PreviewProject[];
  readonly onOpenCanvas: (projectId: string, canvasId: string) => void;
  readonly formatPending?: (count: number) => string;
}

export function ExpandableProjectList({ projects, onOpenCanvas, formatPending = count => count + " на одобрении" }: ExpandableProjectListProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const baseId = useId();
  return <ul className="helpra-project-list">{projects.map((project, index) => {
    const open = project.id === expanded;
    const id = baseId + "-" + index;
    const pending = project.canvases.reduce((sum, canvas) => sum + canvas.pending, 0);
    const systemHref = sanitizeSafeHref(project.system?.href);
    return <li key={project.id} data-open={open}>
      <button aria-controls={id} aria-expanded={open} type="button" className="helpra-pattern-trigger"
        onClick={() => setExpanded(open ? null : project.id)}>
        <span aria-hidden="true" className="helpra-project-list__icon">{project.icon ?? <Folder size={16} />}</span>
        <strong>{project.title}</strong>
        {pending > 0 && <Badge tone="warning">{formatPending(pending)}</Badge>}
        <ChevronDown aria-hidden="true" size={15} />
      </button>
      <div className="helpra-project-list__details" id={id} hidden={!open}>
        <div className="helpra-project-list__summary">
          <span>{project.summary}</span>
          {project.system && (systemHref ? <a href={systemHref}>{project.system.label}</a> : <span>{project.system.label}</span>)}
        </div>
        <ul>{project.canvases.map(canvas => <li key={canvas.id}>
          <button type="button" onClick={() => onOpenCanvas(project.id, canvas.id)}>
            <LayoutGrid aria-hidden="true" size={14} /><strong>{canvas.title}</strong><small>{canvas.summary}</small>
            {canvas.pending > 0 && <Badge tone="warning">{formatPending(canvas.pending)}</Badge>}
            <ChevronRight aria-hidden="true" size={12} />
          </button>
        </li>)}</ul>
      </div>
    </li>;
  })}</ul>;
}
