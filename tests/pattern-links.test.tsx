import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContextRefStack, ExpandableProjectList, QuestionChoiceCard } from "../src/patterns/index.js";

const cases: ReadonlyArray<readonly [string, string | undefined]> = [
  ["  https://example.org/notes  ", "https://example.org/notes"],
  ["http://example.org", "http://example.org"], ["https://[", undefined],
  ["gui\tde/notes", "guide/notes"],
  ["mailto:editor@example.org", "mailto:editor@example.org"],
  ["tel:+12025550100", "tel:+12025550100"],
  ...["/notes", "./notes", "../notes", "notes/guide", "#section", "?page=1"].map(href => [href, href] as const),
  ["", undefined], ["  \t", undefined], ["javascript:alert(1)", undefined],
  ["  JaVa\tScRiPt:alert(1)", undefined], ["\u0000DATA:text/plain,example", undefined],
  ["vbscript:example", undefined], ["custom:guide", undefined], ["//example.org", undefined],
  ["/\\example.org", undefined], ["  /\n/example.org", undefined]
];

describe("links in pattern data", () => {
  it.each(cases)("renders %j with destination %j on all three public surfaces", (href, expected) => {
    const callback = vi.fn();
    render(<>
      <QuestionChoiceCard question="Pick a note" choices={[]} links={[{ label: "Source", href }]} onAnswer={vi.fn()} />
      <ExpandableProjectList projects={[{ id: "p", title: "Project", summary: "Summary", canvases: [],
        system: { label: "System", href } }]} onOpenCanvas={vi.fn()} />
      <ContextRefStack refs={[{ id: "c", actor: "Editor", title: "Reference", href, onClick: callback }]} />
    </>);
    fireEvent.click(screen.getByRole("button", { name: "Project" }));
    for (const label of ["Source", "System", "Reference"]) {
      const text = screen.getByText(label);
      if (expected === undefined) {
        expect(text.closest("a, button")).toBeNull();
      } else {
        expect(text.closest("a")).toHaveAttribute("href", expected);
      }
    }
    expect(callback).not.toHaveBeenCalled();
  });

  it("preserves callback-only references and ordinary link activation", () => {
    const open = vi.fn();
    const { container } = render(<ContextRefStack refs={[
      { id: "a", actor: "Editor", title: "Action", onClick: open },
      { id: "b", actor: "Writer", title: "Article", href: "#article", onClick: open }
    ]} />);
    fireEvent.click(within(container).getByRole("button", { name: /Action/ }));
    fireEvent.click(within(container).getByRole("link", { name: /Article/ }));
    expect(open).toHaveBeenCalledTimes(2);
  });
});
