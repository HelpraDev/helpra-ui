import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  ActionMenu,
  Badge,
  Button,
  Card,
  CardHeader,
  CardList,
  CardListItem,
  FieldErrorLine,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  buttonSizes,
  buttonVariants
} from "../src/primitives";
import { AppShell, MessageContextRef, Window } from "../src/workspace";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(testsDir, "..");

function readFlattenedCss(filePath: string, seen = new Set<string>()): string {
  const absPath = path.resolve(filePath);
  if (seen.has(absPath)) return "";
  seen.add(absPath);
  const dir = path.dirname(absPath);
  const raw = fs.readFileSync(absPath, "utf8");
  return raw.replace(/@import\s+["']([^"']+)["']\s*;/g, (_m, spec: string) =>
    readFlattenedCss(path.resolve(dir, spec), seen)
  );
}

describe("Wave 1 Poka-Yoke Contracts", () => {
  it("enforces strict Button enum variants/sizes and snapshot style sanitization in SSR & CSR", () => {
    expect(buttonVariants).toEqual(["primary", "secondary", "ghost", "danger"]);
    expect(buttonSizes).toEqual(["sm", "md", "lg"]);

    const hostileStyle = {
      all: "unset",
      background: "red",
      backgroundColor: "#ff00ff",
      border: "2px solid blue",
      borderRadius: "0px",
      boxShadow: "none",
      color: "green",
      marginTop: "8px",
      width: "180px",
      "--shadow-lift": "none",
      "--helpra-button-bg": "transparent",
      paddingLeft: "12px;box-shadow:none"
    } as unknown as Parameters<typeof Button>[0]["style"];

    // SSR check + getter TOCTOU
    let reads = 0;
    const toctouStyle: Record<string, unknown> = {};
    Object.defineProperty(toctouStyle, "width", {
      enumerable: true,
      get() {
        reads += 1;
        return reads === 1 ? "120px" : "120px;box-shadow:none";
      }
    });

    const ssrHtml = renderToStaticMarkup(
      <Button size="lg" style={hostileStyle} variant="secondary">
        Save
      </Button>
    );
    expect(ssrHtml).not.toContain("box-shadow");
    expect(ssrHtml).not.toContain("background");
    expect(ssrHtml).not.toContain("color:");
    expect(ssrHtml).not.toContain("border:");
    expect(ssrHtml).not.toContain("--shadow-lift");
    expect(ssrHtml).toContain("width:180px");
    expect(ssrHtml).toContain("margin-top:8px");
    expect(ssrHtml).toContain("helpra-button--lg");

    const toctouHtml = renderToStaticMarkup(
      <Button style={toctouStyle as Parameters<typeof Button>[0]["style"]}>TOCTOU</Button>
    );
    expect(reads).toBe(1);
    expect(toctouHtml).toContain('style="width:120px"');
    expect(toctouHtml).not.toContain("box-shadow");

    render(
      <div>
        <Button size="lg" style={hostileStyle} variant="secondary">
          Hardened Secondary
        </Button>
        <Button
          size={"xl" as unknown as "md"}
          variant={"purple" as unknown as "primary"}
        >
          Fallback Enum
        </Button>
      </div>
    );

    const sec = screen.getByRole("button", { name: "Hardened Secondary" });
    expect(sec).toHaveClass("helpra-button", "helpra-button--secondary", "helpra-button--lg");
    expect(sec.style.boxShadow).toBe("");
    expect(sec.style.background).toBe("");
    expect(sec.style.color).toBe("");
    expect(sec.style.width).toBe("180px");
    expect(sec.style.marginTop).toBe("8px");

    const fallback = screen.getByRole("button", { name: "Fallback Enum" });
    expect(fallback).toHaveClass("helpra-button--primary", "helpra-button--md");
    expect(fallback.className).not.toContain("purple");
  });

  it("keeps Badge strictly non-interactive <span> and strips interactive/style bypasses", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    const hostileProps = {
      contentEditable: true,
      href: "https://example.com",
      onClick,
      onClickCapture: onClick,
      onKeyDownCapture: onClick,
      role: "checkbox",
      style: {
        background: "red",
        borderRadius: "0px",
        boxShadow: "0 4px 12px black",
        cursor: "pointer",
        marginLeft: "6px"
      },
      tabIndex: 0
    } as unknown as Record<string, unknown>;

    const ssrHtml = renderToStaticMarkup(
      <Badge {...hostileProps} tone="info">
        Status
      </Badge>
    );
    expect(ssrHtml).toMatch(/^<span\b/);
    expect(ssrHtml).not.toContain("href=");
    expect(ssrHtml).not.toContain('role="checkbox"');
    expect(ssrHtml).not.toContain("contenteditable");
    expect(ssrHtml).not.toContain("tabindex");
    expect(ssrHtml).not.toContain("box-shadow");
    expect(ssrHtml).not.toContain("border-radius");
    expect(ssrHtml).not.toContain("cursor");
    expect(ssrHtml).toContain("margin-left:6px");

    render(
      <div>
        <Badge {...hostileProps} tone="success">
          Live
        </Badge>
        <Badge role="status" tone="info">
          Passive Role
        </Badge>
      </div>
    );
    const badge = screen.getByText("Live");
    expect(badge.tagName).toBe("SPAN");
    expect(badge).not.toHaveAttribute("role");
    expect(badge).not.toHaveAttribute("href");
    expect(badge).not.toHaveAttribute("contenteditable");
    expect(badge).not.toHaveAttribute("tabindex");
    await user.click(badge);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByText("Passive Role")).toHaveAttribute("role", "status");
  });

  it("renders AppShell across all 6 leftPanel x rightPanel states, sidebarHidden alias, and Window edges", () => {
    const baseProps = {
      activeItemId: "home",
      navItems: [{ icon: "home" as const, id: "home", label: "Home" }],
      onNavItemSelect: () => {},
      profileCaption: "Admin",
      profileName: "Alex",
      title: "Workspace"
    };

    const { container, rerender } = render(
      <AppShell {...baseProps} leftPanel="open" rightPanel="closed">
        <div>Body</div>
      </AppShell>
    );
    const shell = container.querySelector(".helpra-shell") as HTMLElement;
    expect(shell).toHaveAttribute("data-left-panel", "open");
    expect(shell).toHaveAttribute("data-right-panel", "closed");
    expect(container.querySelector(".helpra-sidebar")).not.toBeNull();
    expect(container.querySelector(".helpra-right-panel")).toBeNull();

    // sidebarHidden backward-compatible alias -> data-left-panel="closed"
    rerender(
      <AppShell {...baseProps} rightPanel="canvas" rightPanelContent={<div>Canvas pane</div>} rightPanelWidth={360} sidebarHidden>
        <div>Body</div>
      </AppShell>
    );
    expect(shell).toHaveAttribute("data-left-panel", "closed");
    expect(shell).toHaveAttribute("data-right-panel", "canvas");
    expect(shell.style.getPropertyValue("--helpra-right-panel-width")).toBe("360px");
    expect(container.querySelector(".helpra-sidebar")).toBeNull();
    const canvasPanel = container.querySelector(':scope .helpra-shell > .helpra-right-panel[data-surface="canvas"]');
    expect(canvasPanel).not.toBeNull();

    // floating right panel renders inside .helpra-stage
    rerender(
      <AppShell {...baseProps} leftPanel="open" rightPanel="floating" rightPanelContent={<div>Floating pane</div>}>
        <div>Body</div>
      </AppShell>
    );
    expect(shell).toHaveAttribute("data-left-panel", "open");
    expect(shell).toHaveAttribute("data-right-panel", "floating");
    const floatingPanel = container.querySelector('.helpra-stage > .helpra-right-panel[data-surface="floating"]');
    expect(floatingPanel).not.toBeNull();

    // Window edges + detached alias + explicit edges precedence over legacy detached
    const { container: winContainer } = render(
      <div>
        <Window edges="left" title="Left Edge">A</Window>
        <Window edges="right" title="Right Edge">B</Window>
        <Window edges="both" title="Both Edges">C</Window>
        <Window detached title="Detached">D</Window>
        <Window detached edges="left" title="Explicit Left Over Detached">E</Window>
        <Window detached edges="none" title="Explicit None Over Detached">F</Window>
      </div>
    );
    const windows = Array.from(winContainer.querySelectorAll(".helpra-window"));
    expect(windows[0]).toHaveAttribute("data-rounded-edges", "left");
    expect(windows[1]).toHaveAttribute("data-rounded-edges", "right");
    expect(windows[2]).toHaveAttribute("data-rounded-edges", "both");
    expect(windows[3]).toHaveClass("helpra-window--detached");
    expect(windows[3]).toHaveAttribute("data-rounded-edges", "both");
    expect(windows[4]).toHaveAttribute("data-rounded-edges", "left");
    expect(windows[4]).toHaveClass("helpra-window--edges-left");
    expect(windows[4]).not.toHaveClass("helpra-window--detached");
    expect(windows[5]).not.toHaveAttribute("data-rounded-edges");
    expect(windows[5]).not.toHaveClass("helpra-window--detached");
  });

  it("renders Card elevations/slots (CardHeader, CardList, CardListItem) and Table variants", () => {
    const { container } = render(
      <div>
        <Card elevation="surface" padding="none">
          <CardHeader actions={<Button size="sm">Add</Button>} description="Sub" title="Main" />
          <CardList>
            <CardListItem>Item A</CardListItem>
            <CardListItem>Item B</CardListItem>
          </CardList>
        </Card>
        <Card elevation="nested" padding="sm">Nested</Card>
        <Card elevation="flat" padding="md">Flat</Card>
        <Table>
          <TableBody><TableRow><TableCell>Auto</TableCell></TableRow></TableBody>
        </Table>
        <Table variant="card">
          <TableHeader><TableRow><TableHead>H</TableHead></TableRow></TableHeader>
          <TableBody><TableRow><TableCell>C</TableCell></TableRow></TableBody>
        </Table>
        <Table variant="embedded">
          <TableBody><TableRow><TableCell>E</TableCell></TableRow></TableBody>
        </Table>
        <Table variant="edge">
          <TableBody><TableRow><TableCell>G</TableCell></TableRow></TableBody>
        </Table>
      </div>
    );

    expect(container.querySelector(".helpra-card--surface.helpra-card--none")).not.toBeNull();
    expect(container.querySelector(".helpra-card--nested.helpra-card--sm")).not.toBeNull();
    expect(container.querySelector(".helpra-card--flat.helpra-card--md")).not.toBeNull();
    expect(container.querySelector(".helpra-card__header")).not.toBeNull();
    expect(container.querySelectorAll(".helpra-card__list > .helpra-card__list-item")).toHaveLength(2);
    expect(container.querySelector('.helpra-table-wrap--card[data-variant-auto="true"]:not(.helpra-table-wrap--explicit)')).not.toBeNull();
    expect(container.querySelector('.helpra-table-wrap--card.helpra-table-wrap--explicit:not([data-variant-auto])')).not.toBeNull();
    expect(container.querySelector(".helpra-table-wrap--embedded.helpra-table-wrap--explicit")).not.toBeNull();
    expect(container.querySelector(".helpra-table-wrap--edge.helpra-table-wrap--explicit")).not.toBeNull();
  });

  it("redirects stray background focus back into open Modal and wraps Shift+Tab cleanly", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button onClick={() => setOpen(true)} type="button">Open</button>
          <button type="button">Outside Background</button>
          <Modal heading="Confirm" onClose={() => setOpen(false)} open={open}>
            <button type="button">First Action</button>
            <button type="button">Second Action</button>
          </Modal>
        </div>
      );
    }

    render(<Harness />);
    const openBtn = screen.getByRole("button", { name: "Open" });
    const outsideBtn = screen.getByRole("button", { name: "Outside Background" });

    await user.click(openBtn);
    const dialog = screen.getByRole("dialog", { name: "Confirm" });
    const closeBtn = screen.getByRole("button", { name: "Закрыть окно" });
    const secondBtn = screen.getByRole("button", { name: "Second Action" });

    // Shift+Tab from first wraps to last
    closeBtn.focus();
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(document.activeElement).toBe(secondBtn);

    // Stray focus attempt on background control is pulled back inside dialog
    outsideBtn.focus();
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Escape closes and restores focus to trigger
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(openBtn);
  });

  it("supports full ActionMenu keyboard navigation (ArrowDown/ArrowUp/Home/End/Escape/Tab) and hides closed [popover]", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <ActionMenu
          items={[
            { id: "a", label: "Alpha", onSelect: () => {} },
            { disabled: true, id: "b", label: "Disabled", onSelect: () => {} },
            { id: "c", label: "Gamma", onSelect: () => {} },
            { id: "d", label: "Delta", onSelect: () => {} }
          ]}
          triggerLabel="More actions"
        />
        <button type="button">After Menu</button>
      </div>
    );

    const trigger = screen.getByRole("button", { name: "More actions" });
    trigger.focus();
    await user.keyboard("{ArrowDown}");

    const alpha = screen.getByRole("menuitem", { name: "Alpha" });
    const gamma = screen.getByRole("menuitem", { name: "Gamma" });
    const delta = screen.getByRole("menuitem", { name: "Delta" });
    await waitFor(() => expect(document.activeElement).toBe(alpha));

    // ArrowDown skips disabled item
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(gamma);

    // End jumps to last enabled
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(delta);

    // Home jumps to first enabled
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(alpha);

    // ArrowUp wraps to last enabled
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(delta);

    // Escape closes and restores focus to trigger
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);

    // Tab closes an open menu
    await user.keyboard("{ArrowDown}");
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Alpha" }))
    );
    await user.keyboard("{Tab}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    // Opening via click keeps focus on trigger; Home/End from open trigger focus first/last enabled item
    await user.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Alpha" }));
    await user.keyboard("{Escape}");
    await user.click(trigger);
    expect(document.activeElement).toBe(trigger);
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Delta" }));
    await user.keyboard("{Escape}");

    // Verify popover hidden CSS rule + arrowless scrollbar + FieldErrorLine token + MessageContextRef curve
    const stylesCss = readFlattenedCss(path.join(rootDir, "src/styles.css"));
    const tokensCss = readFlattenedCss(path.join(rootDir, "src/tokens/tokens.css"));
    expect(stylesCss).toContain(".helpra-action-menu__popup[popover]:not(:popover-open)");
    expect(tokensCss).toContain("*::-webkit-scrollbar-button");
    expect(stylesCss).toContain("color: var(--text-error-card);");

    const { container } = render(
      <div>
        <FieldErrorLine error="Required field" id="err-1" reserve />
        <MessageContextRef actor="Alex" title="Thread #1" />
      </div>
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Required field");
    expect(container.querySelector(".hq-ref > .hq-ref__curve")).not.toBeNull();
  });
});
