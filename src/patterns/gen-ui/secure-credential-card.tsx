import { LockKeyhole } from "lucide-react";
import { Button } from "../../primitives/button/index.js";
import { ChatCard } from "./chat-card.js";
import type { ChatCardContent } from "./chat-card.js";

interface CredentialHandoff extends ChatCardContent {
  /** The host signals when the user can resume after private entry. */
  readonly ready: boolean;
  readonly onContinue: () => void;
  readonly openLabel?: string;
  readonly continueLabel?: string;
}

/** The host supplies its verified sign-in destination or opens its own private input window. */
export type SecureCredentialCardProps = CredentialHandoff & (
  | { readonly privateEntryUrl: `https://${string}`; readonly onOpenSecureInput?: never }
  | { readonly privateEntryUrl?: never; readonly onOpenSecureInput: () => void }
);

export function SecureCredentialCard({ title, children, ready, privateEntryUrl, onOpenSecureInput, onContinue,
  openLabel = "Открыть приватный ввод", continueLabel = "Продолжить" }: SecureCredentialCardProps) {
  const destination = privateEntryUrl?.startsWith("https://") ? privateEntryUrl : undefined;
  return <ChatCard title={title} badge={<LockKeyhole aria-hidden="true" size={15} />}>
    {children}
    <div className="helpra-pattern-actions">
      {onOpenSecureInput
        ? <Button size="sm" onClick={() => onOpenSecureInput()}>{openLabel}</Button>
        : <a className="helpra-button helpra-button--primary helpra-button--sm" href={destination}
            aria-disabled={destination === undefined}
            target="_blank" rel="noopener noreferrer">{openLabel}</a>}
      <Button size="sm" variant="secondary" disabled={!ready} onClick={() => onContinue()}>{continueLabel}</Button>
    </div>
  </ChatCard>;
}
