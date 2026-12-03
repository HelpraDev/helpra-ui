import type { ReactNode } from "react";
import { MessageContextRef } from "../../workspace/chat/message-context-ref.js";
import type { MessageContextRefProps } from "../../workspace/chat/message-context-ref.js";
import { sanitizeSafeHref } from "../safe-href.js";

export interface ContextRefStackProps {
  /** Primary reference first. Additional references appear above it. */
  readonly refs: readonly (MessageContextRefProps & { readonly id: string })[];
}

export function ContextRefStack({ refs }: ContextRefStackProps) {
  if (!refs.length) return null;
  return <div className="helpra-context-stack">
    {refs.slice().reverse().map(({ id, href, onClick, ...ref }) => {
      const destination = sanitizeSafeHref(href);
      return <MessageContextRef key={id} {...ref} href={destination}
        onClick={href === undefined || destination !== undefined ? onClick : undefined} />;
    })}
  </div>;
}

export type AgentMessageHeaderProps = { readonly context?: ReactNode } & (
  | { readonly continuation: true }
  | { readonly continuation?: false; readonly name: string; readonly icon: ReactNode;
      readonly tone?: "copper" | "info" | "success" | "violet" }
);

/** Pass as ChatMessage.author to keep the role and its references above the body. */
export function AgentMessageHeader(props: AgentMessageHeaderProps) {
  return <div className="helpra-agent-header">
    {props.continuation ? <span className="helpra-agent-header__curve" aria-hidden="true">╭</span> :
      <strong className="helpra-agent-header__role">
        <span aria-hidden="true" className="helpra-agent-header__icon" data-tone={props.tone ?? "copper"}>{props.icon}</span>
        <span className="helpra-agent-header__name" title={props.name}>{props.name}</span>
      </strong>}
    {props.context}
  </div>;
}
