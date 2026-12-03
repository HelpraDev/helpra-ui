import { Badge } from "../../primitives/badge/index.js";
import type { BadgeTone } from "../../primitives/badge/index.js";
import { ChatCard } from "./chat-card.js";

export interface MigrationGroup {
  readonly id: string;
  readonly title: string;
  readonly items: readonly {
    readonly id: string;
    readonly title: string;
    readonly checked: boolean;
    readonly disabled?: boolean;
    readonly status?: { readonly label: string; readonly tone: BadgeTone };
  }[];
}

export interface MigrationPlanCardProps {
  readonly title: string;
  readonly groups: readonly [MigrationGroup, MigrationGroup, MigrationGroup, MigrationGroup];
  readonly onToggle: (groupId: string, itemId: string, checked: boolean) => void;
}

export function MigrationPlanCard({ title, groups, onToggle }: MigrationPlanCardProps) {
  return <ChatCard title={title}>{groups.map(group =>
    <fieldset className="helpra-gen-card__group" key={group.id}>
      <legend>{group.title}</legend>
      {group.items.map(item => <div className="helpra-gen-card__migration" key={item.id}>
        <label><input type="checkbox" checked={item.checked} disabled={item.disabled}
          onChange={event => onToggle(group.id, item.id, event.target.checked)} />{item.title}</label>
        {item.status && <Badge tone={item.status.tone}>{item.status.label}</Badge>}
      </div>)}
    </fieldset>)}</ChatCard>;
}
