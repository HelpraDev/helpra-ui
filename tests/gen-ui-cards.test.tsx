import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApprovalActionCard, AutomationRuleCard, FeedbackCard, MigrationPlanCard, QuestionChoiceCard, SecureCredentialCard } from "../src/index.js";
import type { MigrationGroup } from "../src/index.js";

it("submits only the explicitly chosen response or a nonempty custom answer", () => {
  const answer = vi.fn();
  render(<QuestionChoiceCard question="Which draft?" choices={[{ id: "a", label: "First", recommended: true }]}
    why="A decision is due" links={[{ href: "#notes", label: "Notes" }]} onAnswer={answer} />);
  const submit = screen.getByRole("button", { name: "Ответить" });
  expect(submit).toBeDisabled();
  expect(screen.getByText("Рекомендую")).toBeVisible();
  expect(screen.getByRole("link", { name: "Notes" })).toHaveAttribute("href", "#notes");
  fireEvent.click(screen.getByRole("radio", { name: /First/ }));
  fireEvent.click(submit);
  expect(answer).toHaveBeenLastCalledWith({ kind: "choice", id: "a" });
  fireEvent.click(screen.getByRole("radio", { name: "Свой вариант" }));
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: " Other " } });
  fireEvent.click(submit);
  expect(answer).toHaveBeenLastCalledWith({ kind: "custom", text: "Other" });
});

it("names the actor and requires a deliberate approval or rejection", () => {
  const allow = vi.fn(), reject = vi.fn();
  render(<ApprovalActionCard title="Share draft" actor="Editor" onApprove={allow} onReject={reject}>Share notes</ApprovalActionCard>);
  expect(screen.getByText("Editor")).toHaveAttribute("data-tone", "info");
  fireEvent.click(screen.getByRole("button", { name: "Отклонить" }));
  expect(allow).not.toHaveBeenCalled();
  expect(reject).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Разрешить" }));
  expect(allow).toHaveBeenCalledOnce();
});

it("reveals the exact optimization before granting it separately from the base rule", () => {
  const apply = vi.fn(), create = vi.fn();
  const details = { command: "check", directory: "docs", timeout: "30 s" };
  render(<AutomationRuleCard title="Weekly check" onCreate={create} optimization={{ ...details, onConfirm: apply }}>
    Every Friday</AutomationRuleCard>);
  fireEvent.click(screen.getByRole("button", { name: "Создать" }));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Оптимизация" }));
  for (const value of Object.values(details)) expect(screen.getByText(value)).toBeVisible();
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Подтвердить оптимизацию" }));
  expect(apply).toHaveBeenCalledWith(details);
  expect(create).toHaveBeenCalledTimes(1);
});

it("retains four migration groups and identifies a checked item by both group and item", () => {
  const toggle = vi.fn();
  const group = (id: string): MigrationGroup => ({ id, title: id, items: [
    { id: "draft", title: id + " draft", checked: id === "A", status: { label: "Ready", tone: "success" } }
  ] });
  render(<MigrationPlanCard title="Move library" groups={[group("A"), group("B"), group("C"), group("D")]} onToggle={toggle} />);
  expect(screen.getAllByRole("checkbox")).toHaveLength(4);
  expect(screen.getByRole("checkbox", { name: "A draft" })).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "B draft" }));
  expect(toggle).toHaveBeenCalledWith("B", "draft", true);
  expect(screen.getAllByText("Ready")[0]).toHaveAttribute("data-tone", "success");
});

it("opens the private credential surface and resumes only when the host enables completion", () => {
  const open = vi.fn(), resume = vi.fn();
  const props = { title: "Sign in", onOpenSecureInput: open, onContinue: resume };
  const { container, rerender } = render(<SecureCredentialCard {...props} ready={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Открыть приватный ввод" }));
  expect(open.mock.calls).toEqual([[]]);
  expect(container.querySelector("input,textarea,form")).toBeNull();
  expect(screen.getByRole("button", { name: "Продолжить" })).toBeDisabled();
  rerender(<SecureCredentialCard {...props} ready />);
  fireEvent.click(screen.getByRole("button", { name: "Продолжить" }));
  expect(resume.mock.calls).toEqual([[]]);
});

it("opens a provider's sign-in page directly in an isolated browsing context", () => {
  render(<SecureCredentialCard title="Sign in" privateEntryUrl="https://example.org/sign-in"
    ready={false} onContinue={() => {}} openLabel="Sign in privately" />);
  const link = screen.getByRole("link", { name: "Sign in privately" });
  expect(link).toHaveAttribute("href", "https://example.org/sign-in");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

it("submits only the editable feedback on explicit send", () => {
  const send = vi.fn();
  render(<FeedbackCard title="Feedback" label="Message" sendLabel="Send" onSend={send} />);
  const submit = screen.getByRole("button", { name: "Send" });
  fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "  " } });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Please check" } });
  expect(send).not.toHaveBeenCalled();
  fireEvent.click(submit);
  expect(send).toHaveBeenCalledWith("Please check");
});
