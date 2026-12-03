import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../../primitives/button/index.js";
import { ChatCard } from "./chat-card.js";
import type { ChatCardContent } from "./chat-card.js";

export interface OptimizationSettings {
  readonly command: string;
  readonly directory: string;
  readonly timeout: string;
}

export interface AutomationRuleCardProps extends ChatCardContent {
  readonly onCreate: () => void;
  readonly optimization?: OptimizationSettings & { readonly onConfirm: (settings: OptimizationSettings) => void };
  readonly labels?: Partial<Record<"create" | "optimization" | "command" | "directory" | "timeout" | "confirm", string>>;
}

export function AutomationRuleCard({ title, children, optimization, onCreate, labels }: AutomationRuleCardProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <ChatCard title={title}>
    {children}
    <div className="helpra-pattern-actions"><Button size="sm" onClick={() => onCreate()}>{labels?.create ?? "Создать"}</Button></div>
    {optimization && <div>
      <button type="button" className="helpra-pattern-trigger" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {labels?.optimization ?? "Оптимизация"}<ChevronDown aria-hidden="true" size={14} />
      </button>
      <div id={id} hidden={!open}>
        <dl className="helpra-gen-card__settings">
          <dt>{labels?.command ?? "Команда"}</dt><dd><code>{optimization.command}</code></dd>
          <dt>{labels?.directory ?? "Папка"}</dt><dd>{optimization.directory}</dd>
          <dt>{labels?.timeout ?? "Таймаут"}</dt><dd>{optimization.timeout}</dd>
        </dl>
        <Button size="sm" variant="secondary" onClick={() => {
          const { command, directory, timeout } = optimization;
          optimization.onConfirm({ command, directory, timeout });
        }}>{labels?.confirm ?? "Подтвердить оптимизацию"}</Button>
      </div>
    </div>}
  </ChatCard>;
}
