import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../../primitives/button/index.js";

export interface WaitingRequest {
  readonly id: string;
  readonly title: string;
  readonly question: ReactNode;
  readonly context?: ReactNode;
  readonly choices: readonly { readonly id: string; readonly label: string; readonly disabled?: boolean }[];
}

export interface WaitingQueueListProps {
  readonly requests: readonly WaitingRequest[];
  readonly onAnswer: (requestId: string, choiceId: string) => void;
  readonly empty?: ReactNode;
}

export function WaitingQueueList({ requests, onAnswer, empty }: WaitingQueueListProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const baseId = useId();
  if (!requests.length) return <>{empty}</>;
  return <ul className="helpra-waiting-list">{requests.map((request, index) => {
    const open = expanded === request.id;
    const id = baseId + "-" + index;
    return <li key={request.id}>
      <button aria-controls={id} aria-expanded={open} className="helpra-pattern-trigger"
        onClick={() => setExpanded(open ? null : request.id)} type="button">
        {request.title}<ChevronDown aria-hidden="true" size={14} />
      </button>
      <div className="helpra-waiting-list__answer" id={id} hidden={!open}>
        <strong>{request.question}</strong>{request.context && <div>{request.context}</div>}
        <div className="helpra-pattern-actions">{request.choices.map((choice, i) =>
          <Button key={choice.id} disabled={choice.disabled} onClick={() => onAnswer(request.id, choice.id)}
            size="sm" variant={i === 0 ? "primary" : "secondary"}>{choice.label}</Button>
        )}</div>
      </div>
    </li>;
  })}</ul>;
}
