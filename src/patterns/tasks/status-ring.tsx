export type TaskStatus = "done" | "running" | "pending" | "waiting" | "needs_you" | "blocked" | "cancelled";

export const taskStatusLabels = {
  done: "Готово", running: "В работе", pending: "В очереди", waiting: "Ожидает",
  needs_you: "Ждёт вас", blocked: "Заблокировано", cancelled: "Отменено"
} as const satisfies Record<TaskStatus, string>;

export interface StatusRingProps {
  readonly status: TaskStatus;
  /** Omit when adjacent text already describes the state. */
  readonly label?: string | undefined;
  readonly size?: number | undefined;
}

function RingShape({ status }: Pick<StatusRingProps, "status">) {
  switch (status) {
    case "done":
    case "cancelled":
      return <>
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path className="helpra-status-ring__mark" d={status === "done" ? "m7.8 12.4 2.9 2.9 5.6-5.8" : "m8.5 8.5 7 7m0-7-7 7"} />
      </>;
    case "running":
      return <>
        <circle className="helpra-status-ring__track" cx="12" cy="12" r="9" />
        <path className="helpra-status-ring__arc" d="M12 3a9 9 0 0 1 9 9" />
      </>;
    case "blocked":
      return <><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></>;
    default:
      return <>
        <circle cx="12" cy="12" r="9" strokeDasharray="3.3 3.1" />
        {status !== "pending" && <path className="helpra-status-ring__clock" d="M12 7v5l3 2" />}
      </>;
  }
}

export function StatusRing({ label, size = 16, status }: StatusRingProps) {
  return <svg aria-hidden={label ? undefined : true} aria-label={label} className="helpra-status-ring"
    data-status={status} fill="none" focusable="false" height={size} role={label ? "img" : undefined}
    stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width={size}>
    <RingShape status={status} />
  </svg>;
}
