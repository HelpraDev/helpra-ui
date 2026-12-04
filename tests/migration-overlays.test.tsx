import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ActionMenu, HelpraContextMenuProvider, Modal, Select, useHelpraContextMenu } from "../src/index.js";
import type { HelpraContextMenuItem } from "../src/index.js";

describe("migration overlays", () => {
  it("navigates a portaled listbox, skips unavailable options, and scrolls the active option", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onClose = vi.fn();
    const { container } = render(
      <Modal heading="Project" onClose={onClose} open initialFocus="#location">
        <Select id="location" label="Location" onValueChange={onChange} defaultValue="home" options={[
          { value: "home", label: "Home" },
          { value: "blocked", label: "Blocked", disabled: true },
          { value: "hidden", label: "Hidden", hidden: true },
          { value: "archive", label: "Archive", description: "Archived projects", icon: "A", meta: "8" },
          { value: "work", label: "Work" }
        ]} />
      </Modal>
    );
    const trigger = screen.getByRole("combobox", { name: "Location" });
    await waitFor(() => expect(trigger).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    const listbox = screen.getByRole("listbox", { name: "Location" });
    expect(listbox.parentElement).toBe(document.body);
    expect(listbox).toHaveClass("helpra-anchored-overlay");
    expect(listbox.style.left).toMatch(/px$/);
    expect(container.querySelector("select")).toBeNull();
    expect(screen.queryByText("Hidden")).toBeNull();
    expect(screen.getByRole("option", { name: "Blocked" })).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{ArrowDown}");
    expect(trigger).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: /Archive/ }).id);
    expect(screen.getByText("Archived projects")).toBeVisible();

    const work = screen.getByRole("option", { name: "Work" });
    vi.spyOn(listbox, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 120, 40));
    vi.spyOn(work, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 90, 120, 20));
    await user.keyboard("{End}");
    expect(trigger).toHaveAttribute("aria-activedescendant", work.id);
    expect(listbox.scrollTop).toBe(70);
    await user.keyboard("{Home}");
    expect(trigger).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: "Home" }).id);
    await user.keyboard("ar{Enter}");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("archive");
    expect(trigger).toHaveTextContent("Archive");
    expect(trigger).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("supports editable suggestions, free values, form submission and reset", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <form aria-label="Paths">
        <Select allowCustomValue label="Folder" name="folder" onValueChange={onChange} required
          suggestions={["projects/alpha", "projects/beta", { value: "archive", label: "Archive", disabled: true }]} />
        <button type="reset">Reset</button>
      </form>
    );
    const form = screen.getByRole("form", { name: "Paths" }).closest("form")!;
    const field = screen.getByRole("combobox");
    expect(form.checkValidity()).toBe(false);
    await user.type(field, "beta");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(field).toHaveValue("projects/beta");
    expect(onChange).toHaveBeenLastCalledWith("projects/beta");
    expect(new FormData(form).get("folder")).toBe("projects/beta");
    await user.clear(field);
    await user.type(field, "new/location");
    expect(onChange).toHaveBeenLastCalledWith("new/location");
    expect(new FormData(form).get("folder")).toBe("new/location");
    expect(form.checkValidity()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(field).toHaveValue("");
  });

  it("dismisses the child before the backdrop and restores the opener after autofocus", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    function Harness() {
      const [open, setOpen] = useState(false);
      return <>
        <button onClick={() => setOpen(true)} type="button">Open project</button>
        <Modal heading="Project" onClose={() => setOpen(false)} open={open}>
          <input aria-label="Title" autoFocus />
          <ActionMenu disabled triggerLabel="Disabled actions" items={[{ id: "save", label: "Save", onSelect: action }]} />
          <ActionMenu
            items={[{ id: "save", label: "Save", onSelect: action }]}
            renderTrigger={(props) => <button {...props}>Project actions</button>}
            triggerProps={{ "aria-label": "Project actions", className: "custom-button" }}
          />
          <Select label="Visibility" options={[{ value: "public", label: "Public" }]} />
        </Modal>
      </>;
    }
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Open project" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog");
    await waitFor(() => expect(within(dialog).getByRole("textbox", { name: "Title" })).toHaveFocus());
    const disabled = within(dialog).getByRole("button", { name: "Disabled actions" });
    expect(disabled).toBeDisabled();
    await user.click(disabled);
    expect(screen.queryByRole("menu")).toBeNull();
    const actions = within(dialog).getByRole("button", { name: "Project actions" });
    expect(actions).toHaveClass("custom-button");
    await user.click(actions);
    expect(screen.getByRole("menu").parentElement).toBe(document.body);
    fireEvent.pointerDown(dialog.parentElement!);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(dialog).toBeInTheDocument();
    await user.click(actions);
    await user.click(screen.getByRole("menuitem", { name: "Save" }));
    expect(action).toHaveBeenCalledTimes(1);
    expect(actions).toHaveFocus();
    const select = screen.getByRole("combobox", { name: "Visibility" });
    await user.click(select);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(select).toHaveFocus();
    fireEvent.pointerDown(dialog.parentElement!);
    expect(dialog).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("refreshes a resolved context menu in place and operates its submenu and radio actions", async () => {
    const user = userEvent.setup();
    const selectRadio = vi.fn();
    let release: (items: readonly HelpraContextMenuItem[]) => void = () => {};
    const loadItems = vi.fn(() => new Promise<readonly HelpraContextMenuItem[]>((resolve) => { release = resolve; }));
    const items: readonly HelpraContextMenuItem[] = [
      { type: "submenu", id: "view", label: "View", items: [
        { type: "radio", id: "canvas", checked: true, label: "Canvas", description: "Full width", shortcut: "1", run: selectRadio },
        { type: "radio", id: "list", checked: false, label: "List", run: selectRadio }
      ] },
      { type: "separator", id: "split" },
      { id: "edit", label: "Edit", disabled: true, run: vi.fn() }
    ];
    render(<HelpraContextMenuProvider resolveItems={(target) => target.matches("textarea") ? { items, loadItems } : null}>
      <textarea aria-label="Selection" />
    </HelpraContextMenuProvider>);
    const target = screen.getByRole("textbox", { name: "Selection" });
    target.focus();
    fireEvent.contextMenu(target, { clientX: 90, clientY: 50 });
    const menu = screen.getByRole("menu");
    const view = within(menu).getByRole("menuitem", { name: "View" });
    expect(view).toHaveFocus();
    expect(within(menu).getByRole("menuitem", { name: "Edit" })).toBeDisabled();
    expect(within(menu).getByRole("separator")).toBeVisible();
    await waitFor(() => expect(loadItems).toHaveBeenCalledOnce());
    await act(async () => release([...items, { id: "refresh", label: "Refresh", run: vi.fn() }]));
    expect(screen.getByRole("menu")).toBe(menu);
    expect(view).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    const submenu = screen.getByRole("menu", { name: "View" });
    expect(submenu.parentElement).toBe(document.body);
    const canvas = within(submenu).getByRole("menuitemradio", { name: /Canvas/ });
    expect(canvas).toHaveAttribute("aria-checked", "true");
    expect(canvas).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(submenu).not.toBeInTheDocument();
    expect(view).toHaveFocus();
    await user.hover(view);
    expect(screen.getByRole("menu", { name: "View" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.getAllByRole("menu")).toEqual([menu]);
    await user.keyboard("{ArrowRight}{ArrowDown}{Enter}");
    expect(selectRadio).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(target).toHaveFocus();
  });

  it("aborts a replaced context request and ignores a stale asynchronous result", async () => {
    let release: (items: readonly HelpraContextMenuItem[]) => void = () => {};
    const deferred = vi.fn((_signal: AbortSignal) => new Promise<readonly HelpraContextMenuItem[]>((resolve) => { release = resolve; }));
    const immediate = [{ id: "new", label: "Second action", run: vi.fn() }];
    function Targets() {
      const open = useHelpraContextMenu();
      return <>
        <button type="button" onContextMenu={(event) => open(event, { loadItems: deferred })}>First</button>
        <button type="button" onContextMenu={(event) => open(event, { items: immediate })}>Second</button>
      </>;
    }
    const { unmount } = render(<HelpraContextMenuProvider><Targets /></HelpraContextMenuProvider>);
    fireEvent.contextMenu(screen.getByRole("button", { name: "First" }));
    await waitFor(() => expect(deferred).toHaveBeenCalledOnce());
    fireEvent.contextMenu(screen.getByRole("button", { name: "Second" }));
    expect(deferred.mock.calls[0]?.[0].aborted).toBe(true);
    await act(async () => release([{ id: "stale", label: "Stale action", run: vi.fn() }]));
    expect(screen.queryByText("Stale action")).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Second action" })).toHaveFocus();
    unmount();
  });

  it("accepts a native focus ref for Modal initialFocus", async () => {
    const ref = createRef<HTMLInputElement>();
    render(<Modal heading="Focus" initialFocus={ref} onClose={vi.fn()} open><input ref={ref} aria-label="Target" /></Modal>);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Target" })).toHaveFocus());
  });
});
