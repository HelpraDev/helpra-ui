import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Badge } from "../../primitives/badge/index.js";
import { Button } from "../../primitives/button/index.js";
import { Input } from "../../primitives/forms/input.js";
import { Selectable } from "../../primitives/selectable/index.js";
import { sanitizeSafeHref } from "../safe-href.js";
import { ChatCard } from "./chat-card.js";

export type QuestionAnswer = { readonly kind: "choice"; readonly id: string } | { readonly kind: "custom"; readonly text: string };
export interface QuestionChoiceCardProps {
  readonly question: string;
  readonly choices: readonly { readonly id: string; readonly label: string; readonly recommended?: boolean }[];
  readonly why?: ReactNode;
  readonly links?: readonly { readonly href: string; readonly label: string }[];
  readonly allowCustom?: boolean;
  readonly labels?: Partial<Record<"recommended" | "why" | "custom" | "submit", string>>;
  readonly onAnswer: (answer: QuestionAnswer) => void;
}

export function QuestionChoiceCard({ question, choices, why, links, allowCustom = true, labels,
  onAnswer }: QuestionChoiceCardProps) {
  const group = useId();
  const [selected, setSelected] = useState<QuestionAnswer | null>(null);
  const custom = allowCustom && selected?.kind === "custom";
  const customLabel = labels?.custom ?? "Свой вариант";
  const valid = custom ? Boolean(selected.text.trim()) : selected?.kind === "choice" && choices.some(c => c.id === selected.id);
  return <ChatCard title={question}>
    <div className="helpra-gen-card__choices" role="radiogroup" aria-label={question}>
      {choices.map(choice => {
        const checked = selected?.kind === "choice" && selected.id === choice.id;
        return <Selectable as="label" variant="choice" selected={checked} key={choice.id}>
          <input type="radio" name={group} checked={checked}
            onChange={() => setSelected({ kind: "choice", id: choice.id })} />{choice.label}
          {choice.recommended && <Badge tone="success">{labels?.recommended ?? "Рекомендую"}</Badge>}
        </Selectable>;
      })}
      {allowCustom && <Selectable as="label" variant="choice" selected={custom}>
        <input type="radio" name={group} checked={custom}
          onChange={() => setSelected({ kind: "custom", text: "" })} />{customLabel}
      </Selectable>}
    </div>
    {custom && <Input aria-label={customLabel} value={selected.text}
      onChange={event => setSelected({ kind: "custom", text: event.target.value })} />}
    {why && <div><strong>{labels?.why ?? "Почему сейчас"}</strong><div>{why}</div></div>}
    {links?.length ? <ul className="helpra-gen-card__links">{links.map(link => {
      const href = sanitizeSafeHref(link.href);
      return <li key={link.href}>{href ? <a href={href}>{link.label}</a> : <span>{link.label}</span>}</li>;
    })}</ul> : null}
    <div className="helpra-pattern-actions"><Button size="sm" disabled={!valid}
      onClick={() => { if (selected && valid) onAnswer(selected.kind === "custom" ? { kind: "custom", text: selected.text.trim() } : selected); }}>
      {labels?.submit ?? "Ответить"}</Button></div>
  </ChatCard>;
}
