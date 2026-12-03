import type { ReactNode } from "react";
import { Tabs } from "../../primitives/tabs/index.js";
import { KnowledgeTree } from "./knowledge-tree.js";
import type { KnowledgeNode } from "./knowledge-tree.js";

export interface KnowledgeSource {
  readonly id: string;
  readonly label: string;
  readonly nodes: readonly KnowledgeNode[];
}

export interface KnowledgeWorkspaceProps {
  readonly sources: readonly KnowledgeSource[];
  readonly label: string;
  readonly activeSourceId: string;
  readonly onSourceChange: (id: string) => void;
  readonly selectedId?: string;
  readonly onSelect: (fileId: string, sourceId: string) => void;
  readonly breadcrumbs: ReactNode;
  readonly toolbar?: ReactNode;
  readonly children: ReactNode;
}

export function KnowledgeWorkspace({ sources, label, activeSourceId, onSourceChange, selectedId,
  onSelect, breadcrumbs, toolbar, children }: KnowledgeWorkspaceProps) {
  return <div className="helpra-knowledge">
    <aside className="helpra-knowledge__sidebar"><Tabs label={label} activeTabId={activeSourceId}
      onTabChange={onSourceChange} items={sources.map(source => ({
        id: source.id, label: source.label, content: <KnowledgeTree nodes={source.nodes} label={source.label}
          selectedId={selectedId} onSelect={fileId => onSelect(fileId, source.id)} />
      }))} /></aside>
    <article className="helpra-knowledge__document">
      <header><div>{breadcrumbs}</div>{toolbar && <div className="helpra-pattern-actions">{toolbar}</div>}</header>
      <div className="helpra-knowledge__page">{children}</div>
    </article>
  </div>;
}
