import type { ReactNode } from "react";
import { Card } from "../../primitives/card/index.js";

export interface ChatCardContent {
  readonly title: string;
  readonly children?: ReactNode;
}

export function ChatCard({ title, badge, children }: ChatCardContent & { readonly badge?: ReactNode }) {
  return <Card className="helpra-gen-card" padding="sm">
    <header><h3>{title}</h3>{badge}</header>
    {children}
  </Card>;
}
