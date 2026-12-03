import type { ReactNode } from "react";

export interface FieldErrorLineProps {
  readonly error: ReactNode;
  readonly id: string;
  readonly reserve: boolean;
}

export function FieldErrorLine({ error, id, reserve }: FieldErrorLineProps) {
  if (error) {
    return (
      <span className="helpra-field__error helpra-field__message" id={id} role="alert">
        {error}
      </span>
    );
  }
  return reserve ? <span aria-hidden="true" className="helpra-field__message" /> : null;
}

export const FieldMessage = FieldErrorLine;
export type FieldMessageProps = FieldErrorLineProps;
