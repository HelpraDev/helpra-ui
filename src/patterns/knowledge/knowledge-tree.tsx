import { ChevronDown, ChevronRight, FileText, Folder } from "lucide-react";
import { useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";

export interface KnowledgeNode {
  /** Unique within this source, including nested folders. */
  readonly id: string;
  readonly title: string;
  readonly icon?: ReactNode;
  readonly children?: readonly KnowledgeNode[];
  readonly defaultOpen?: boolean;
}

export interface KnowledgeTreeProps {
  readonly label: string;
  readonly nodes: readonly KnowledgeNode[];
  readonly selectedId?: string | undefined;
  readonly onSelect: (fileId: string) => void;
}

export function KnowledgeTree({ label, nodes, selectedId, onSelect }: KnowledgeTreeProps) {
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [focusId, setFocusId] = useState<string>();
  const elements = useRef(new Map<string, HTMLLIElement>());
  const visible: KnowledgeNode[] = [];
  function isOpen(node: KnowledgeNode) { return overrides.get(node.id) ?? node.defaultOpen ?? false; }
  function collect(items: readonly KnowledgeNode[]) {
    for (const node of items) {
      visible.push(node);
      if (node.children && isOpen(node)) collect(node.children);
    }
  }
  collect(nodes);
  const tabStop = [focusId, selectedId].find(id => visible.some(node => node.id === id)) ?? visible[0]?.id;

  function focus(id?: string) {
    if (id !== undefined) elements.current.get(id)?.focus();
  }
  function activate(node: KnowledgeNode) {
    if (node.children) setOverrides(current => new Map(current).set(node.id, !(current.get(node.id) ?? node.defaultOpen)));
    else onSelect(node.id);
  }
  function navigate(event: KeyboardEvent, node: KnowledgeNode, parentId?: string) {
    if (event.target !== event.currentTarget) return;
    const index = visible.indexOf(node);
    switch (event.key) {
      case "ArrowUp": focus(visible[index - 1]?.id); break;
      case "ArrowDown": focus(visible[index + 1]?.id); break;
      case "Home": focus(visible[0]?.id); break;
      case "End": focus(visible.at(-1)?.id); break;
      case "ArrowLeft":
        if (node.children && isOpen(node)) activate(node);
        else focus(parentId);
        break;
      case "ArrowRight":
        if (node.children && !isOpen(node)) activate(node);
        else focus(node.children?.[0]?.id);
        break;
      case "Enter": case " ": activate(node); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
  function renderNode(node: KnowledgeNode, parentId?: string): ReactNode {
    const open = isOpen(node);
    return <li key={node.id} role="treeitem" aria-label={node.title} aria-expanded={node.children ? open : undefined}
      aria-selected={node.children ? undefined : selectedId === node.id} tabIndex={tabStop === node.id ? 0 : -1}
      ref={el => { if (el) elements.current.set(node.id, el); else elements.current.delete(node.id); }}
      onFocus={event => { if (event.target === event.currentTarget) setFocusId(node.id); }}
      onClick={event => {
        if (!(event.target instanceof Element) || event.target.closest('[role="treeitem"]') !== event.currentTarget) return;
        focus(node.id);
        activate(node);
      }}
      onKeyDown={event => navigate(event, node, parentId)}>
      <span className="helpra-knowledge-tree__row">
        {node.children && (open ? <ChevronDown aria-hidden="true" size={12} /> : <ChevronRight aria-hidden="true" size={12} />)}
        <span aria-hidden="true">{node.icon ?? (node.children ? <Folder size={15} /> : <FileText size={15} />)}</span>
        {node.title}
      </span>
      {node.children && open && <ul role="group">{node.children.map(child => renderNode(child, node.id))}</ul>}
    </li>;
  }
  return <ul aria-label={label} className="helpra-knowledge-tree" role="tree">{nodes.map(node => renderNode(node))}</ul>;
}
