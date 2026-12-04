import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  FloatingBar,
  FloatingPill,
  helpraTokenNames,
  installHelpraTooltipBridge,
  installHelpraTooltips,
  Textarea,
  Toast,
  ToastRegion
} from "../src/index.js";

describe("migration surfaces", () => {
  it("publishes canvas surface and fab elevation on both floating controls", () => {
    render(<>
      <FloatingBar elevation="fab" surface="float" data-testid="bar">Toolbar</FloatingBar>
      <FloatingPill elevation="fab" surface="float" data-testid="pill">Zoom</FloatingPill>
    </>);
    for (const control of [screen.getByTestId("bar"), screen.getByTestId("pill")]) {
      expect(control).toHaveAttribute("data-elevation", "fab");
      expect(control).toHaveAttribute("data-surface", "float");
      expect(control).toHaveClass("helpra-floating-bar--fab", "helpra-floating-bar--float");
    }
    expect(screen.getByTestId("pill")).toHaveClass("helpra-floating-pill");
  });

  it("renders text and inline actions in compact toasts, including caller-owned portals", async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    const callerHost = document.createElement("div");
    document.body.appendChild(callerHost);
    const ref = createRef<HTMLDivElement>();
    const { unmount } = render(
      <ToastRegion label="Updates" portalContainer={callerHost}>
        <Toast action={<button onClick={action} type="button">Undo</button>} elevation="lift" ref={ref} surface="panel" variant="compact">
          Item archived
        </Toast>
        <Toast portalContainer={callerHost} variant="compact" description="Sync complete" />
      </ToastRegion>
    );
    const region = within(callerHost).getByRole("region", { name: "Updates" });
    const toast = within(region).getByRole("status");
    expect(ref.current).toBe(toast);
    expect(toast).toHaveTextContent("Item archived");
    expect(toast).toHaveAttribute("data-elevation", "lift");
    expect(toast).toHaveAttribute("data-surface", "panel");
    expect(toast.querySelector(".helpra-toast__icon, .helpra-toast__title")).toBeNull();
    expect(screen.getByText("Sync complete").closest(".helpra-toast")?.parentElement).toBe(callerHost);
    await user.click(within(toast).getByRole("button", { name: "Undo" }));
    expect(action).toHaveBeenCalledOnce();
    unmount();
    callerHost.remove();
  });

  it("passes through Textarea's native ref and grows, caps, scrolls and shrinks with the rendered value", () => {
    const ref = createRef<HTMLTextAreaElement>();
    const style = { borderWidth: 0, boxSizing: "border-box", lineHeight: "20px", padding: "4px", minHeight: "0px" } as const;
    const { rerender } = render(<Textarea autoGrow label="Draft" minRows={1} maxRows={3} ref={ref} style={style} value="" readOnly />);
    const field = screen.getByRole("textbox", { name: "Draft" });
    expect(ref.current).toBe(field);
    expect(field.tagName).toBe("TEXTAREA");
    Object.defineProperty(field, "scrollHeight", { configurable: true, get: () => 8 + ((ref.current?.value.split("\n").length ?? 1) * 20) });
    rerender(<Textarea autoGrow label="Draft" minRows={1} maxRows={3} ref={ref} style={style} value={"one\ntwo"} readOnly />);
    expect(field).toHaveStyle({ height: "48px", "overflow-y": "hidden" });
    rerender(<Textarea autoGrow label="Draft" minRows={1} maxRows={3} ref={ref} style={style} value={"one\ntwo\nthree\nfour"} readOnly />);
    expect(field).toHaveStyle({ height: "68px", "overflow-y": "auto" });
    rerender(<Textarea autoGrow label="Draft" minRows={1} maxRows={3} ref={ref} style={style} value="one" readOnly />);
    expect(field).toHaveStyle({ height: "28px", "overflow-y": "hidden" });
    rerender(<Textarea label="Draft" ref={ref} style={style} value="one" readOnly />);
    expect(field.style.height).toBe("");
    expect(field).not.toHaveAttribute("data-auto-grow");
  });

  it("grows an uncontrolled Textarea on input", () => {
    const ref = createRef<HTMLTextAreaElement>();
    render(<Textarea autoGrow label="Reply" minRows={1} ref={ref} style={{ lineHeight: "20px", minHeight: 0, padding: 0 }} />);
    const field = screen.getByRole("textbox", { name: "Reply" });
    Object.defineProperty(field, "scrollHeight", { get: () => ref.current?.value.includes("\n") ? 40 : 20 });
    fireEvent.input(field, { target: { value: "first\nsecond" } });
    expect(field).toHaveStyle({ height: "40px" });
  });

  it("shares the floating tooltip style with local title and data-tooltip targets", async () => {
    const { unmount } = render(<div data-theme="dark">
      <button aria-describedby="original-description" title="Inspect" type="button">Inspect action</button>
    </div>);
    const button = screen.getByRole("button", { name: "Inspect action" });
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 70, 30, 20));
    const stop = installHelpraTooltips(document, { elevation: "tight", surface: "float" });
    button.focus();
    const tip = await screen.findByRole("tooltip");
    expect(tip).toHaveTextContent("Inspect");
    expect(tip).toHaveAttribute("data-elevation", "tight");
    expect(tip).toHaveAttribute("data-theme", "dark");
    expect(tip).toHaveAttribute("data-surface", "float");
    expect(button).toHaveAttribute("aria-describedby", `original-description ${tip.id}`);
    stop();
    expect(button).toHaveAttribute("title", "Inspect");
    expect(button).toHaveAttribute("aria-describedby", "original-description");
    expect(tip).not.toBeInTheDocument();
    unmount();
  });

  it("keeps an opt-in tooltip visible while the pointer crosses onto it", () => {
    vi.useFakeTimers();
    const { unmount } = render(<button data-tooltip="Additional details" type="button">Details</button>);
    const trigger = screen.getByRole("button", { name: "Details" });
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 80, 40, 20));
    const stop = installHelpraTooltips(document, { passive: false, delay: 0 });
    try {
      fireEvent.pointerOver(trigger);
      vi.advanceTimersByTime(1);
      const tip = screen.getByRole("tooltip");
      expect(tip).not.toHaveAttribute("data-passive");
      fireEvent.pointerOut(trigger);
      vi.advanceTimersByTime(50);
      fireEvent.pointerOver(tip);
      vi.advanceTimersByTime(180);
      expect(tip).toBeInTheDocument();
      fireEvent.pointerOut(tip);
      vi.advanceTimersByTime(180);
      expect(tip).not.toBeInTheDocument();
    } finally {
      stop();
      unmount();
      vi.useRealTimers();
    }
  });

  it("accepts tooltip messages only from the expected preview window and origin", () => {
    const frame = document.createElement("iframe");
    document.body.appendChild(frame);
    vi.spyOn(frame, "getBoundingClientRect").mockReturnValue(new DOMRect(80, 120, 240, 160));
    for (const [property, value] of Object.entries({ clientWidth: 240, clientHeight: 160, offsetWidth: 240, offsetHeight: 160 })) {
      Object.defineProperty(frame, property, { value });
    }
    const stop = installHelpraTooltipBridge(frame, { elevation: "tight" });
    const protocol = "helpra:preview-tooltip:v1";
    const show = {
      protocol, kind: "show", label: "<strong>Preview</strong>",
      bounds: { left: 20, top: 30, width: 40, height: 24 }, passive: true
    };
    const receive = (data: unknown, source: Window | null, origin: string) => {
      window.dispatchEvent(new MessageEvent("message", { data, source, origin }));
    };
    receive(show, window, "null");
    receive(show, frame.contentWindow, "https://example.com");
    receive({ ...show, bounds: { ...show.bounds, height: -1 } }, frame.contentWindow, "null");
    expect(screen.queryByRole("tooltip")).toBeNull();
    receive(show, frame.contentWindow, "null");
    const tip = screen.getByRole("tooltip");
    expect(tip).toHaveTextContent("<strong>Preview</strong>");
    expect(tip.querySelector("strong")).toBeNull();
    expect(tip).toHaveAttribute("data-passive");
    expect(tip).toHaveStyle({ left: "120px", top: "144px" });
    receive({ protocol, kind: "hide" }, frame.contentWindow, "null");
    expect(tip).not.toBeInTheDocument();
    stop();
    act(() => receive(show, frame.contentWindow, "null"));
    expect(screen.queryByRole("tooltip")).toBeNull();
    frame.remove();
  });

  it.each([
    { theme: "dark", float: "#2a2a2a", field: "#383838", green: "#8fce98" },
    { theme: "light", float: "#fcfbf9", field: "var(--panel-strong)", green: "#39764d" }
  ])("publishes the migration tokens in $theme", ({ theme, float, field, green }) => {
    const names = [
      "--copper", "--accent-soft", "--paper", "--header-bg", "--overlay-bg", "--hover-veil", "--surface-divider",
      "--radius-menu", "--gap-sm", "--gap-md", "--gap-lg", "--motion-fast-duration", "--motion-base-duration",
      "--motion-slow-duration", "--motion-ease", "--hw-green"
    ];
    const css = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), `../src/tokens/tokens-${theme}.css`), "utf8");
    const exported = Object.values(helpraTokenNames).flatMap((group) => Object.values(group));
    for (const name of names) {
      expect(css).toContain(`${name}:`);
      expect(exported).toContain(name);
    }
    expect(css).toContain(`--float-bg: ${float};`);
    expect(css).toContain(`--field-bg: ${field};`);
    expect(css).toContain(`--hw-green: ${green};`);
  });
});
