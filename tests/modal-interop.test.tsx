import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Modal, Select } from "../src/index.js";
import { activateModalDialog, isTopmostModalDialog } from "../src/primitives/modal/modal-activation.js";

function Siblings({ autoFocus }: { readonly autoFocus?: boolean }) {
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  return <>
    <button type="button" onClick={() => setB(true)}>Open B</button>
    <Modal heading="Dialog A" open={a} onClose={() => setA(false)}>
      <input aria-label="A field" autoFocus={autoFocus} />
    </Modal>
    <Modal heading="Dialog B" open={b} onClose={() => setB(false)} initialFocus="#open-a">
      <button id="open-a" type="button" onClick={() => setA(true)}>Open A</button>
    </Modal>
  </>;
}

describe("modal interop and late form association", () => {
  it("ranks a Helpra popover above a later CSS dialog even when its opener has focus", () => {
    const { container } = render(<>
      <div data-testid="backdrop" popover="manual">
        <div aria-label="Helpra" aria-modal="true" className="helpra-modal" data-modal-id="managed" role="dialog" />
      </div>
      <div aria-label="Consumer" aria-modal="true" role="dialog" style={{ position: "fixed", zIndex: 2100 }}>
        <button type="button">Open Helpra</button>
      </div>
    </>);
    const managed = screen.getByRole("dialog", { name: "Helpra" });
    const backdrop = screen.getByTestId("backdrop");
    const matches = backdrop.matches.bind(backdrop);
    const layer = vi.spyOn(backdrop, "matches").mockImplementation((selector) =>
      selector === ":popover-open" ? backdrop.isConnected : matches(selector)
    );
    vi.stubGlobal("CSS", { supports: (feature: string) => feature === "selector(:popover-open)" });
    const deactivate = activateModalDialog(managed, backdrop);
    try {
      const opener = within(container).getByRole("button", { name: "Open Helpra" });
      opener.focus();
      expect(opener).toHaveFocus();
      expect(isTopmostModalDialog(managed)).toBe(true);
      backdrop.remove();
      expect(deactivate()).toBe(true);
    } finally {
      deactivate();
      layer.mockRestore();
      vi.unstubAllGlobals();
      if (!backdrop.isConnected) container.prepend(backdrop);
    }
  });

  it("lets an external consumer alertdialog take focus and handle Escape", async () => {
    const user = userEvent.setup();
    const closeHelpra = vi.fn();
    function Harness() {
      const [external, setExternal] = useState(false);
      return <>
        <Modal heading="Helpra" open onClose={closeHelpra} initialFocus="#consumer-opener">
          <button id="consumer-opener" type="button" onClick={() => setExternal(true)}>Open consumer</button>
        </Modal>
        <div aria-modal="true" aria-label="Consumer" role="alertdialog" hidden={!external} onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            setExternal(false);
            document.getElementById("consumer-opener")?.focus();
          }
        }}>
          <input aria-label="Consumer field" />
        </div>
      </>;
    }
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Open consumer" });
    await waitFor(() => expect(opener).toHaveFocus());
    await user.click(opener);
    const external = screen.getByRole("alertdialog", { name: "Consumer" });
    const field = within(external).getByRole("textbox");
    field.focus();
    expect(field).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(external).not.toBeVisible();
    expect(opener).toHaveFocus();
    expect(closeHelpra).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(closeHelpra).toHaveBeenCalledOnce();
  });

  it("ignores a more recently activated Helpra sibling outside the native boundary", async () => {
    const user = userEvent.setup();
    const closeOutside = vi.fn();
    function Harness({ outside }: { readonly outside: boolean }) {
      const [inner, setInner] = useState(false);
      return <>
        <dialog open aria-label="Native">
          <button type="button" onClick={() => setInner(true)}>Open inner</button>
          <Modal heading="Inner" open={inner} onClose={() => setInner(false)} initialFocus="#inner-field">
            <input id="inner-field" aria-label="Inner field" />
          </Modal>
        </dialog>
        <Modal heading="Outside" open={outside} onClose={closeOutside}><input aria-label="Outside field" /></Modal>
      </>;
    }
    const query = document.querySelectorAll.bind(document);
    const mock = vi.spyOn(document, "querySelectorAll").mockImplementation((selector: string) =>
      query(selector === "dialog:modal" ? "dialog[open]" : selector)
    );
    try {
      const { rerender } = render(<Harness outside={false} />);
      const opener = screen.getByRole("button", { name: "Open inner" });
      await user.click(opener);
      const inner = screen.getByRole("dialog", { name: "Inner" });
      await waitFor(() => expect(screen.getByRole("textbox", { name: "Inner field" })).toHaveFocus());
      rerender(<Harness outside />);
      await user.keyboard("{Escape}");
      expect(inner).not.toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Native" })).toHaveAttribute("open");
      expect(screen.getByRole("dialog", { name: "Outside" })).toBeInTheDocument();
      expect(closeOutside).not.toHaveBeenCalled();
      expect(opener).toHaveFocus();
    } finally {
      mock.mockRestore();
    }
  });

  it("assigns the higher fallback stacking index to the last activated modal", async () => {
    const user = userEvent.setup();
    render(<Siblings />);
    await user.click(screen.getByRole("button", { name: "Open B" }));
    await user.click(screen.getByRole("button", { name: "Open A" }));
    const a = screen.getByRole("dialog", { name: "Dialog A" });
    const b = screen.getByRole("dialog", { name: "Dialog B" });
    const order = (dialog: HTMLElement) => Number(dialog.parentElement?.style.getPropertyValue("--helpra-modal-stack-index"));
    expect(order(a)).toBeGreaterThan(order(b));
    fireEvent.pointerDown(a.parentElement!);
    expect(a).not.toBeInTheDocument();
    expect(b).toBeInTheDocument();
  });

  it("keeps React autofocus when an earlier sibling activates from a focused modal", async () => {
    const user = userEvent.setup();
    render(<Siblings autoFocus />);
    await user.click(screen.getByRole("button", { name: "Open B" }));
    const opener = screen.getByRole("button", { name: "Open A" });
    await waitFor(() => expect(opener).toHaveFocus());
    await user.click(opener);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "A field" })).toHaveFocus());
    await user.keyboard("{Escape}");
    expect(opener).toHaveFocus();
  });

  it("resets a Select associated to an external form mounted after the field", async () => {
    const user = userEvent.setup();
    function FormHarness() {
      const [mounted, setMounted] = useState(false);
      return <>
        <Select form="late-form" defaultValue="a" name="choice" label="Choice"
          options={[{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }]} />
        <button type="button" onClick={() => setMounted(true)}>Mount form</button>
        {mounted && <form aria-label="Late form" id="late-form"><button type="reset">Reset</button></form>}
      </>;
    }
    render(<FormHarness />);
    await user.click(screen.getByRole("button", { name: "Mount form" }));
    await user.click(screen.getByRole("combobox", { name: "Choice" }));
    await user.click(screen.getByRole("option", { name: "Beta" }));
    const form = screen.getByRole("form", { name: "Late form" }).closest("form")!;
    expect(new FormData(form).get("choice")).toBe("b");
    await user.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(new FormData(form).get("choice")).toBe("a"));
  });

  it("honors canceled and accepted non-composed resets inside a ShadowRoot", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const shadow = host.attachShadow({ mode: "open" });
    const container = shadow.appendChild(document.createElement("div"));
    const onValueChange = vi.fn();
    let cancel = true;
    const { unmount } = render(
      <form aria-label="Shadow form" onReset={(event) => { if (cancel) event.preventDefault(); }}>
        <Select defaultValue="a" label="Choice" name="choice" onValueChange={onValueChange}
          options={[{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }]} />
        <button type="reset">Reset</button>
      </form>,
      { container }
    );
    try {
      const control = within(container).getByRole("combobox", { name: "Choice" });
      const reset = within(container).getByRole("button", { name: "Reset" });
      const form = within(container).getByRole<HTMLFormElement>("form", { name: "Shadow form" });
      fireEvent.click(control);
      fireEvent.keyDown(control, { key: "End" });
      fireEvent.keyDown(control, { key: "Enter" });
      expect(control).toHaveTextContent("Beta");
      expect(new FormData(form).get("choice")).toBe("b");
      await act(async () => {
        fireEvent.click(reset);
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      expect(control).toHaveTextContent("Beta");
      expect(new FormData(form).get("choice")).toBe("b");
      expect(onValueChange.mock.calls).toEqual([["b"]]);
      cancel = false;
      fireEvent.click(reset);
      await waitFor(() => expect(control).toHaveTextContent("Alpha"));
      expect(new FormData(form).get("choice")).toBe("a");
      expect(onValueChange.mock.calls).toEqual([["b"], ["a"]]);
    } finally {
      unmount();
      host.remove();
    }
  });
});
