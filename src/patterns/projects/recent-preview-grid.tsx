import type { ReactNode } from "react";

export interface RecentPreview {
  readonly id: string;
  readonly title: string;
  readonly meta?: string;
  readonly preview: ReactNode;
}

export interface RecentPreviewGridProps {
  readonly items: readonly RecentPreview[];
  readonly onOpen: (id: string) => void;
  readonly label?: string;
}

export function RecentPreviewGrid({ items, onOpen, label }: RecentPreviewGridProps) {
  return <ul className="helpra-recent-grid" aria-label={label}>
    {items.map(item => <li key={item.id}>
      <button type="button" onClick={() => onOpen(item.id)}>
        <span aria-hidden="true" className="helpra-recent-grid__preview">{item.preview}</span>
        <strong>{item.title}</strong>{item.meta && <small>{item.meta}</small>}
      </button>
    </li>)}
  </ul>;
}
