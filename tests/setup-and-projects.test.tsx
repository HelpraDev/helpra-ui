import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Button, ExpandableProjectList, Input, RecentPreviewGrid, SetupWindowCard } from "../src/index.js";

it("renders branded setup, editable fields and footer actions with optional window controls", () => {
  const next = vi.fn();
  const { rerender } = render(<SetupWindowCard title="Setup" brand="Library" trafficLights note="Stored locally"
    items={[{ id: "notes", icon: "N", label: "Your notes" }]} actions={<Button onClick={next}>Continue</Button>}>
    <Input label="Folder" defaultValue="docs" />
  </SetupWindowCard>);
  const region = screen.getByRole("region", { name: "Setup" });
  expect(within(region).getByText("Library")).toBeVisible();
  expect(within(region).getByText("Your notes")).toBeVisible();
  expect(within(region).getByLabelText("Folder")).toHaveValue("docs");
  fireEvent.click(within(region).getByRole("button", { name: "Continue" }));
  expect(next).toHaveBeenCalledOnce();
  expect(region.querySelector(".helpra-setup__lights")).toHaveAttribute("aria-hidden", "true");
  rerender(<SetupWindowCard title="Install" />);
  expect(region.querySelector(".helpra-setup__lights")).toBeNull();
});

it("opens a recent canvas or design system with its own id", () => {
  const open = vi.fn();
  render(<RecentPreviewGrid items={[
    { id: "a", title: "Workspace", meta: "Canvas", preview: <span>Preview</span> },
    { id: "b", title: "Colors", meta: "Design system", preview: <span>Swatches</span> }
  ]} onOpen={open} />);
  fireEvent.click(screen.getByRole("button", { name: /Colors/ }));
  expect(open).toHaveBeenCalledWith("b");
  expect(screen.getByText("Swatches")).toBeVisible();
});

it("expands one project at a time, sums pending approvals, and routes canvas and system links", () => {
  const open = vi.fn();
  const canvas = { id: "a", title: "Canvas A", summary: "2 pages", pending: 2 };
  render(<ExpandableProjectList onOpenCanvas={open} projects={[
    { id: "p", title: "Library", summary: "2 canvases", system: { label: "Design system", href: "#system" },
      canvases: [canvas, { ...canvas, id: "b", title: "Canvas B", pending: 1 }] },
    { id: "q", title: "Archive", summary: "0 canvases", canvases: [] }
  ]} />);
  const row = screen.getByRole("button", { name: /Library/ });
  expect(within(row).getByText("3 на одобрении")).toHaveAttribute("data-tone", "warning");
  expect(screen.getByRole("button", { name: "Archive" })).not.toHaveTextContent("0 на одобрении");
  fireEvent.click(row);
  expect(screen.getByRole("link", { name: "Design system" })).toHaveAttribute("href", "#system");
  fireEvent.click(screen.getByRole("button", { name: /Canvas B/ }));
  expect(open).toHaveBeenCalledWith("p", "b");
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  expect(row).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("link")).toBeNull();
});
