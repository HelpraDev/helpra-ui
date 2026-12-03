import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../../primitives/button/index.js";
import { Textarea } from "../../primitives/forms/textarea.js";
import { ChatCard } from "./chat-card.js";

export interface FeedbackCardProps {
  readonly title: string;
  readonly label: string;
  readonly defaultValue?: string;
  readonly sendLabel?: string;
  readonly context?: ReactNode;
  readonly onSend: (message: string) => void;
}

export function FeedbackCard({ title, label, defaultValue = "", sendLabel = "Отправить", context,
  onSend }: FeedbackCardProps) {
  const [message, setMessage] = useState(defaultValue);
  return <ChatCard title={title}>
    <Textarea label={label} rows={2} value={message} onChange={event => setMessage(event.target.value)} />
    {context}
    <div className="helpra-pattern-actions">
      <Button size="sm" disabled={!message.trim()} onClick={() => onSend(message.trim())}>{sendLabel}</Button>
    </div>
  </ChatCard>;
}
