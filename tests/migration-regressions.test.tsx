import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  HelpraContextMenuProvider,
  installHelpraTooltipBridge,
  installHelpraTooltips,
  Modal,
  Select,
  useHelpraContextMenu
} from "../src/index.js";
import type { HelpraContextMenuItem } from "../src/index.js";

const options = [{ value: "alpha", label: "Alpha" }, { value: "beta", label: "Beta" }];

describe("migration review regressions", () => {
  it.each([false, true])("notifies both Select callbacks on selection and reset with custom values enabled = %s", async (custom) => {
    const user = userEvent.setup();
    const changed = vi.fn();
    const selected = vi.fn();
    function Form() {
      const [value, setValue] = useState("alpha");
      return (
        <form aria-label="Selection form">
          <Select
            allowCustomValue={custom}
            defaultValue="alpha"
            label="Choice"
            name="choice"
            onChange={(event) => {
              changed(event);
              setValue(event.currentTarget.value);
            }}
            onValueChange={selected}
            options={options}
            value={value}
          />
          <button type="reset">Reset</button>
        </form>
      );
    }
    const { container } = render(<Form />);
    const form = screen.getByRole("form").closest("form")!;
    const field = screen.getByRole("combobox", { name: "Choice" });
    if (custom) {
      fireEvent.change(field, { target: { value: "custom path" } });
      await user.keyboard("{Enter}");
    } else {
      await user.click(field);
      await user.click(screen.getByRole("option", { name: "Beta" }));
    }
    const next = custom ? "custom path" : "beta";
    expect(new FormData(form).get("choice")).toBe(next);
    expect(changed).toHaveBeenCalledExactlyOnceWith({
      target: { value: next, name: "choice" }, currentTarget: { value: next, name: "choice" }
    });
    expect(selected).toHaveBeenCalledExactlyOnceWith(next);
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(new FormData(form).get("choice")).toBe("alpha"));
    expect(changed).toHaveBeenLastCalledWith({
      target: { value: "alpha", name: "choice" }, currentTarget: { value: "alpha", name: "choice" }
    });
    expect(selected).toHaveBeenLastCalledWith("alpha");
    expect(container.querySelector("select")).toBeNull();
  });

  it("honors a canceled reset and also resets a Select without a name when allowed", async () => {
    const user = userEvent.setup();
    const changed = vi.fn();
    let cancel = true;
    render(<form onReset={(event) => { if (cancel) event.preventDefault(); }}>
      <Select defaultValue="alpha" options={options} onValueChange={changed} label="Choice" />
      <button type="reset">Reset</button>
    </form>);
    const field = screen.getByRole("combobox");
    const reset = screen.getByRole("button", { name: "Reset" });
    await user.click(field);
    await user.click(screen.getByRole("option", { name: "Beta" }));
    await user.click(reset);
    expect(field).toHaveTextContent("Beta");
    expect(changed).toHaveBeenCalledExactlyOnceWith("beta");
    cancel = false;
    await user.click(reset);
    await waitFor(() => expect(field).toHaveTextContent("Alpha"));
    expect(changed).toHaveBeenLastCalledWith("alpha");
  });

  it("consumes Escape in an editable Select with zero results before dismissing the dialog", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Modal heading="Project" onClose={onClose} open>
      <Select searchable label="Find role" defaultValue="alpha" options={options} />
    </Modal>);
    const field = screen.getByRole("combobox");
    await user.clear(field);
    await user.type(field, "missing");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.keyboard("{Escape}");
    expect(field).toHaveValue("Alpha");
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("focuses and closes the most recently opened sibling regardless of DOM order", async () => {
    const user = userEvent.setup();
    function Dialogs() {
      const [a, setA] = useState(false);
      const [b, setB] = useState(false);
      return <>
        <button type="button" onClick={() => setB(true)}>Open B</button>
        <Modal heading="A" initialFocus="#a-field" onClose={() => setA(false)} open={a}>
          <input aria-label="A field" id="a-field" />
        </Modal>
        <Modal heading="B" onClose={() => setB(false)} open={b}>
          <button type="button" onClick={() => setA(true)}>Open A</button>
        </Modal>
      </>;
    }
    render(<Dialogs />);
    const openB = screen.getByRole("button", { name: "Open B" });
    await user.click(openB);
    const openA = screen.getByRole("button", { name: "Open A" });
    await user.click(openA);
    const a = screen.getByRole("dialog", { name: "A" });
    await waitFor(() => expect(within(a).getByRole("textbox")).toHaveFocus());
    await user.keyboard("{Escape}");
    expect(a).not.toBeInTheDocument();
    const b = screen.getByRole("dialog", { name: "B" });
    expect(openA).toHaveFocus();
    const backdrop = b.parentElement!;
    const pointer = new MouseEvent("pointerdown", { bubbles: true, cancelable: true });
    fireEvent(backdrop, pointer);
    expect(pointer.defaultPrevented).toBe(true);
    expect(b).not.toBeInTheDocument();
    expect(openB).toHaveFocus();
  });

  it("reserves Escape and focus for an active native modal inside Helpra Modal", () => {
    const close = vi.fn();
    const { container } = render(<Modal heading="Parent" open onClose={close}>
      <dialog open aria-label="Native"><button type="button">Native control</button></dialog>
    </Modal>);
    const native = container.querySelector("dialog")!;
    const query = document.querySelectorAll.bind(document);
    const mock = vi.spyOn(document, "querySelectorAll").mockImplementation((selector: string) =>
      query(selector === "dialog:modal" ? "dialog[open]" : selector)
    );
    try {
      const button = within(native).getByRole("button");
      button.focus();
      expect(button).toHaveFocus();
      const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      fireEvent(button, escape);
      expect(escape.defaultPrevented).toBe(false);
      expect(close).not.toHaveBeenCalled();
      native.removeAttribute("open");
      fireEvent.keyDown(screen.getByRole("dialog", { name: "Parent" }), { key: "Escape" });
      expect(close).toHaveBeenCalledOnce();
    } finally {
      mock.mockRestore();
    }
  });

  it.each(["modal", "source"] as const)("aborts a pending context menu when its %s is removed", async (removed) => {
    let finish: (items: readonly HelpraContextMenuItem[]) => void = () => {};
    const load = vi.fn((_signal: AbortSignal) => new Promise<readonly HelpraContextMenuItem[]>((resolve) => { finish = resolve; }));
    function Trigger() {
      const open = useHelpraContextMenu();
      return <button type="button" onContextMenu={(event) => open(event, { loadItems: load })}>Target</button>;
    }
    function App({ show }: { readonly show: boolean }) {
      return <HelpraContextMenuProvider>
        <Modal heading="Owner" onClose={() => {}} open={removed === "source" || show}>{show ? <Trigger /> : null}</Modal>
      </HelpraContextMenuProvider>;
    }
    const { rerender } = render(<App show />);
    fireEvent.contextMenu(screen.getByRole("button", { name: "Target" }));
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    rerender(<App show={false} />);
    await act(async () => finish([{ id: "late", label: "Late option", run: vi.fn() }]));
    expect(load.mock.calls[0]?.[0].aborted).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByText("Late option")).toBeNull();
  });

  it("keeps the iframe title accessible with both tooltip installers active", async () => {
    const { container } = render(<iframe title="Project preview" />);
    const frame = container.querySelector("iframe")!;
    vi.spyOn(frame, "getBoundingClientRect").mockReturnValue(new DOMRect(80, 120, 240, 160));
    Object.defineProperties(frame, { clientWidth: { value: 240 }, clientHeight: { value: 160 } });
    const stopLocal = installHelpraTooltips(document, { delay: 0 });
    let stopBridge = () => {};
    try {
      fireEvent.pointerOver(frame);
      await screen.findByRole("tooltip", { name: "Project preview" });
      stopBridge = installHelpraTooltipBridge(frame);
      expect(frame).toHaveAttribute("title", "Project preview");
      fireEvent.pointerOver(frame);
      window.dispatchEvent(new MessageEvent("message", {
        source: frame.contentWindow,
        origin: "null",
        data: { protocol: "helpra:preview-tooltip:v1", kind: "show", label: "Preview content",
          bounds: { left: 20, top: 30, width: 40, height: 24 } }
      }));
      expect(screen.getAllByRole("tooltip")).toEqual([screen.getByRole("tooltip", { name: "Preview content" })]);
      expect(frame).toHaveAttribute("title", "Project preview");
      stopBridge();
      fireEvent.pointerOver(frame);
      expect(await screen.findByRole("tooltip", { name: "Project preview" })).toBeVisible();
    } finally {
      stopBridge();
      stopLocal();
    }
  });
});
