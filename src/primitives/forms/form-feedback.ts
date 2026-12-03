import { useCallback, useState } from "react";

export interface FormFeedback {
  readonly attempted: boolean;
  readonly attempt: () => void;
  readonly leave: (name: string) => void;
  readonly shows: (name: string) => boolean;
}

interface FeedbackState {
  readonly attempted: boolean;
  readonly key: unknown;
  readonly left: ReadonlySet<string>;
}

export function useFormFeedback(resetKey: unknown): FormFeedback {
  const [stored, setStored] = useState<FeedbackState>(() => freshState(resetKey));
  const state = Object.is(stored.key, resetKey) ? stored : freshState(resetKey);
  if (state !== stored) setStored(state);

  const leave = useCallback(
    (name: string) => {
      setStored((current) => {
        const base = Object.is(current.key, resetKey) ? current : freshState(resetKey);
        return base.left.has(name) ? base : { ...base, left: new Set(base.left).add(name) };
      });
    },
    [resetKey]
  );

  const attempt = useCallback(() => {
    setStored((current) => {
      const base = Object.is(current.key, resetKey) ? current : freshState(resetKey);
      return base.attempted ? base : { ...base, attempted: true };
    });
  }, [resetKey]);

  return {
    attempted: state.attempted,
    attempt,
    leave,
    shows: (name) => state.attempted || state.left.has(name)
  };
}

export function focusFirstInvalid(fields: readonly (readonly [HTMLElement | null, boolean])[]): boolean {
  const first = fields.find(([element, invalid]) => invalid && element !== null)?.[0];
  first?.focus();
  return first !== undefined && first !== null;
}

export function hasMeaningfulText(value: string): boolean {
  return value.trim().length > 0;
}

function freshState(key: unknown): FeedbackState {
  return { attempted: false, key, left: new Set() };
}
