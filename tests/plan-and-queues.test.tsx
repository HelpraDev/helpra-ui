import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Composer, ComposerPlanDrawer, StatusRing, TaskQueuePanel, WaitingQueueList } from "../src/index.js";

describe("Works task patterns", () => {
  it.each(["done", "running", "pending", "waiting", "needs_you", "blocked", "cancelled"] as const)(
    "exposes the localized %s ring without announcing decorative rings",
    (status) => {
      render(<><StatusRing status={status} label="Task state" /><StatusRing status={status} /></>);
      expect(screen.getAllByRole("img")).toHaveLength(1);
      expect(screen.getByRole("img", { name: "Task state" })).toHaveAttribute("data-status", status);
    }
  );

  it("opens the nested plan above the composer without sending its draft", () => {
    const onSend = vi.fn();
    render(<Composer defaultValue="Draft" onSend={onSend} chips={<ComposerPlanDrawer
      active={{ title: "Outline", role: "Editor", status: "running" }} count={2}
      steps={[{ id: "a", title: "Outline", status: "running", children: [
        { id: "b", title: "Draft notes", status: "done" }, { id: "c", title: "Old notes", status: "cancelled" }
      ] }]} />} />);
    const trigger = screen.getByRole("button", { name: /Outline.*Editor.*2/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);
    expect(screen.getByText("Draft notes").closest("li")).toContainElement(screen.getByRole("img", { name: "Готово" }));
    expect(screen.getByText("Old notes")).toBeVisible();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("textbox")).toHaveValue("Draft");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("groups soft requests separately and shows the waiting row's blocker", () => {
    const onSelect = vi.fn();
    render(<TaskQueuePanel onSelect={onSelect} tasks={[
      { id: "r", title: "Review", status: "needs_you", soft: true },
      { id: "b", title: "Publish", status: "blocked", blocker: "Review notes" }
    ]} />);
    expect(screen.getByText("Review")).toBeVisible();
    expect(screen.getByText("Можно позже")).toBeVisible();
    fireEvent.click(screen.getByText("Ожидают"));
    fireEvent.click(screen.getByRole("button", { name: /Publish/ }));
    expect(onSelect).toHaveBeenCalledWith("b");
    expect(screen.getByText("Review notes")).toHaveAttribute("data-tone", "warning");
  });

  it("keeps a single request open and routes answers to the correct request", () => {
    const onAnswer = vi.fn();
    render(<WaitingQueueList onAnswer={onAnswer} requests={["a", "b"].map(id => ({
      id, title: "Request " + id, question: "Proceed " + id + "?", context: "Notes " + id,
      choices: [{ id: "yes", label: "Confirm" }]
    }))} />);
    const first = screen.getByRole("button", { name: "Request a" });
    fireEvent.click(first);
    expect(screen.getByText("Notes a")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Request b" }));
    expect(first).toHaveAttribute("aria-expanded", "false");
    const row = screen.getByText("Proceed b?").closest("li");
    if (!row) throw new Error("Expected an inline request");
    fireEvent.click(within(row).getByRole("button", { name: "Confirm" }));
    expect(onAnswer).toHaveBeenCalledWith("b", "yes");
  });
});
