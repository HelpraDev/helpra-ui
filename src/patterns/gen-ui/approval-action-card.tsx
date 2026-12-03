import { Badge } from "../../primitives/badge/index.js";
import { Button } from "../../primitives/button/index.js";
import { ChatCard } from "./chat-card.js";
import type { ChatCardContent } from "./chat-card.js";

export interface ApprovalActionCardProps extends ChatCardContent {
  readonly actor: string;
  readonly approveLabel?: string;
  readonly rejectLabel?: string;
  readonly disabled?: boolean;
  readonly onApprove: () => void;
  readonly onReject: () => void;
}

export function ApprovalActionCard({ title, actor, children, approveLabel = "Разрешить",
  rejectLabel = "Отклонить", disabled, onApprove, onReject }: ApprovalActionCardProps) {
  return <ChatCard title={title} badge={<Badge tone="info">{actor}</Badge>}>
    {children}
    <div className="helpra-pattern-actions">
      <Button size="sm" disabled={disabled} onClick={() => onApprove()}>{approveLabel}</Button>
      <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onReject()}>{rejectLabel}</Button>
    </div>
  </ChatCard>;
}
