import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AgentMessageHeader, ChatMessage, ContextRefStack, KnowledgeTree, KnowledgeWorkspace, Modal, ProviderUsagePopover } from "../src/index.js";

it("composes role and references above a Stage 1 message, with the primary reference nearest its text", () => {
  const refs = <ContextRefStack refs={[
    { id: "a", actor: "Editor", title: "Primary", href: "#primary" },
    { id: "b", actor: "Writer", title: "Earlier", href: "#earlier" }
  ]} />;
  const { rerender } = render(<ChatMessage author={<AgentMessageHeader name="Editor" icon="E" context={refs} />}>Body</ChatMessage>);
  const message = screen.getByRole("article");
  expect(within(message).getAllByRole("link").map(el => el.getAttribute("href"))).toEqual(["#earlier", "#primary"]);
  expect(screen.getByText("Body").compareDocumentPosition(screen.getByText("Primary")) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  rerender(<ChatMessage author={<AgentMessageHeader continuation context={refs} />}>Next</ChatMessage>);
  expect(screen.getByText("╭")).toHaveAttribute("aria-hidden", "true");
  expect(screen.getAllByText("Editor")).toHaveLength(1);
});

it("opens the usage popover, presents named limits, and dismisses with Escape or outside press", () => {
  const onClose = vi.fn();
  render(<Modal data-theme="dark" heading="Account" onClose={onClose} open>
    <ProviderUsagePopover label="Usage" providers={[{ id: "p", name: "Provider", reset: "In 2h",
      limits: [{ id: "daily", label: "Day", percent: 32 }, { id: "weekly", label: "Week", percent: 0 }] }]} />
  </Modal>);
  const trigger = screen.getByRole("button", { name: "Usage" });
  fireEvent.click(trigger);
  const popover = screen.getByRole("region", { name: "Usage" });
  expect(popover.parentElement).toBe(document.body);
  expect(popover).toHaveAttribute("data-theme", "dark");
  expect(screen.getByText("In 2h")).toBeVisible();
  expect(screen.getByRole("progressbar", { name: "Provider · Day" })).toHaveAttribute("value", "32");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(trigger).toHaveAttribute("aria-expanded", "false");
});

it("supports tree keyboard navigation and distinguishes focus from opening a document", () => {
  const select = vi.fn();
  render(<KnowledgeTree label="Documents" selectedId="intro" onSelect={select} nodes={[
    { id: "guides", title: "Guides", children: [{ id: "intro", title: "Intro" }] }, { id: "end", title: "End" }
  ]} />);
  const folder = screen.getByRole("treeitem", { name: "Guides" });
  fireEvent.keyDown(folder, { key: "ArrowRight" });
  fireEvent.keyDown(folder, { key: "ArrowDown" });
  const file = screen.getByRole("treeitem", { name: "Intro" });
  expect(file).toHaveFocus();
  fireEvent.keyDown(file, { key: "Enter" });
  expect(select).toHaveBeenCalledWith("intro");
  fireEvent.keyDown(file, { key: "ArrowLeft" });
  expect(folder).toHaveFocus();
  fireEvent.keyDown(folder, { key: "ArrowLeft" });
  expect(screen.queryByRole("treeitem", { name: "Intro" })).toBeNull();
});

it("switches sources with tabs and renders the consumer's document, breadcrumbs and tools", () => {
  function Workspace() {
    const [source, setSource] = useState("kb");
    const [doc, setDoc] = useState("Start");
    return <KnowledgeWorkspace label="Sources" sources={[
      { id: "kb", label: "Knowledge", nodes: [{ id: "Guide", title: "Guide" }] },
      { id: "mem", label: "Memory", nodes: [{ id: "Notes", title: "Notes" }] }
    ]} activeSourceId={source} onSourceChange={setSource} onSelect={setDoc}
      breadcrumbs={source} toolbar={<button>Edit</button>}>{doc}</KnowledgeWorkspace>;
  }
  render(<Workspace />);
  fireEvent.click(screen.getByRole("tab", { name: "Memory" }));
  fireEvent.click(screen.getByRole("treeitem", { name: "Notes" }));
  expect(screen.queryByRole("treeitem", { name: "Guide" })).toBeNull();
  expect(screen.getByRole("article")).toHaveTextContent("memEditNotes");
});
