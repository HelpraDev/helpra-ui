import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense, createRef, startTransition, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  AdvancedSection,
  Button,
  Card,
  Checkbox,
  ChoiceList,
  HelpraLabelsProvider,
  Input,
  Notice,
  Select,
  SetupWindowCard,
  resolveHostSurface,
  sanitizeLayoutStyle,
  setupWindowControls,
  setupWindowSurfaces
} from "../src/index.js";
import { sanitizeOwnedStyle } from "../src/primitives/utils/sanitize-owned-style.js";

function createHostileStyle<T>(): T {
  return {
    all: "unset",
    background: "red",
    backgroundColor: "#ff00ff",
    border: "2px solid blue",
    borderRadius: "0px",
    boxShadow: "0 4px 12px black",
    color: "green",
    hasOwnProperty: "test",
    toString: "evil",
    valueOf: "evil",
    unknownCustomProp: "123px",
    marginTop: "12px",
    width: "320px",
    "--hairline": "red",
    "--focus-ring": "transparent",
    paddingLeft: "8px;box-shadow:none"
  } as unknown as T;
}

function createToctouStyle() {
  let reads = 0;
  const style: Record<string, unknown> = {};
  Object.defineProperty(style, "marginTop", {
    enumerable: true,
    get() {
      reads += 1;
      return reads === 1 ? "16px" : "16px;background:red";
    }
  });
  return { getReads: () => reads, style };
}

describe("AdvancedSection primitive", () => {
  it("starts collapsed by default, uses default label, and toggles via click, Enter, and Space with wired ARIA region", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const ref = createRef<HTMLDivElement>();

    const { container } = render(
      <AdvancedSection
        className="custom-adv"
        helperNote="Changes apply after reconnecting the worker."
        id="network-advanced"
        onOpenChange={onOpenChange}
        ref={ref}
      >
        <Input defaultValue="http://proxy.example.test:8080" label="Proxy URL" />
      </AdvancedSection>
    );

    const root = container.querySelector("#network-advanced") as HTMLElement;
    expect(ref.current).toBe(root);
    expect(root).toHaveClass("helpra-advanced-section", "helpra-advanced-section--divider", "custom-adv");
    expect(root).toHaveAttribute("data-open", "false");
    expect(root).toHaveAttribute("data-divider", "true");

    const trigger = screen.getByRole("button", { name: "Расширенное" });
    expect(trigger).toHaveAttribute("type", "button");
    expect(trigger).toHaveAttribute("id", "network-advanced-trigger");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-controls", "network-advanced-panel");
    expect(trigger).toHaveClass("helpra-advanced-section__trigger");

    const panel = container.querySelector("#network-advanced-panel") as HTMLElement;
    expect(panel).toHaveAttribute("role", "region");
    expect(panel).toHaveAttribute("aria-labelledby", "network-advanced-trigger");
    expect(panel).toHaveAttribute("hidden");

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveAttribute("hidden");
    expect(root).toHaveAttribute("data-open", "true");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByText("Changes apply after reconnecting the worker.")).toBeVisible();
    expect(screen.getByLabelText("Proxy URL")).toBeVisible();

    trigger.focus();
    await user.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(panel).toHaveAttribute("hidden");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);

    await user.keyboard(" ");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveAttribute("hidden");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it("clamps visible activeSummaries to at most 2, keeps +N in a dedicated sibling element, and hides while expanded", async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <AdvancedSection activeSummaries={[]} label="Advanced">
        <div>Inner</div>
      </AdvancedSection>
    );
    expect(container.querySelector(".helpra-advanced-section__summary")).toBeNull();

    rerender(
      <AdvancedSection activeSummaries={["   ", ""]} label="Advanced">
        <div>Inner</div>
      </AdvancedSection>
    );
    expect(container.querySelector(".helpra-advanced-section__summary")).toBeNull();

    rerender(
      <AdvancedSection activeSummaries={["proxy active"]} label="Advanced">
        <div>Inner</div>
      </AdvancedSection>
    );
    let summary = container.querySelector(".helpra-advanced-section__summary") as HTMLElement;
    expect(summary).toHaveTextContent("· proxy active");
    expect(summary).toHaveAttribute("title", "proxy active");
    expect(container.querySelector(".helpra-advanced-section__summary-overflow")).toBeNull();

    rerender(
      <AdvancedSection activeSummaries={["proxy active", "2 MCPs"]} label="Advanced">
        <div>Inner</div>
      </AdvancedSection>
    );
    summary = container.querySelector(".helpra-advanced-section__summary") as HTMLElement;
    expect(summary).toHaveTextContent("· proxy active, 2 MCPs");
    expect(summary).toHaveAttribute("title", "proxy active, 2 MCPs");
    expect(container.querySelector(".helpra-advanced-section__summary-overflow")).toBeNull();

    // Even when maxVisibleSummaries > 2 is passed, clamp strictly to 2 visible items + sibling +3
    rerender(
      <AdvancedSection
        activeSummaries={["proxy active", "2 MCPs", "custom CA", "debug logs", "strict TLS"]}
        label="Advanced"
        maxVisibleSummaries={5}
      >
        <div>Inner</div>
      </AdvancedSection>
    );
    summary = container.querySelector(".helpra-advanced-section__summary") as HTMLElement;
    const values = container.querySelector(".helpra-advanced-section__summary-values") as HTMLElement;
    const overflow = container.querySelector(".helpra-advanced-section__summary-count") as HTMLElement;
    expect(values).toHaveTextContent("proxy active, 2 MCPs");
    expect(overflow).toHaveTextContent("+3");
    expect(summary.contains(overflow)).toBe(false);
    expect(overflow).toHaveAttribute("title", "proxy active, 2 MCPs, custom CA, debug logs, strict TLS");
    expect(summary).toHaveAttribute("title", "proxy active, 2 MCPs, custom CA, debug logs, strict TLS");

    // maxVisibleSummaries < 1 clamps to 1
    rerender(
      <AdvancedSection
        activeSummaries={["proxy active", "2 MCPs", "custom CA"]}
        label="Advanced"
        maxVisibleSummaries={0}
      >
        <div>Inner</div>
      </AdvancedSection>
    );
    expect(container.querySelector(".helpra-advanced-section__summary-values")).toHaveTextContent("proxy active");
    expect(container.querySelector(".helpra-advanced-section__summary-count")).toHaveTextContent("+2");

    const trigger = screen.getByRole("button");
    await user.click(trigger);
    expect(container.querySelector(".helpra-advanced-section__summary")).toBeNull();
    expect(container.querySelector(".helpra-advanced-section__summary-count")).toBeNull();

    await user.click(trigger);
    expect(container.querySelector(".helpra-advanced-section__summary-count")).toHaveTextContent("+2");
  });

  it("forbids interactive elements in label and renders headerAction as a non-nested sibling", async () => {
    const user = userEvent.setup();
    const actionClick = vi.fn();
    const toggleSpy = vi.fn();

    // Compile-time check: non-string React elements in label must be rejected
    const invalidLabelCheck: ReactNode = (
      <AdvancedSection
        // @ts-expect-error label must be plain text string to prevent nested interactive elements
        label={<Button>Подробнее</Button>}
      >
        <div>Body</div>
      </AdvancedSection>
    );
    expect(invalidLabelCheck).toBeDefined();

    // Runtime defense-in-depth: untyped non-string label falls back to default text without nesting <button>
    const { container } = render(
      <AdvancedSection
        headerAction={
          <Button onClick={actionClick} size="sm" variant="ghost">
            Подробнее
          </Button>
        }
        label={(<Button>Nested</Button>) as unknown as string}
        onOpenChange={toggleSpy}
      >
        <div>Body</div>
      </AdvancedSection>
    );

    const trigger = container.querySelector(".helpra-advanced-section__trigger") as HTMLButtonElement;
    expect(trigger).toHaveTextContent("Расширенное");
    expect(trigger.querySelector("button, a, input, select")).toBeNull();

    const headerBtn = screen.getByRole("button", { name: "Подробнее" });
    expect(trigger.contains(headerBtn)).toBe(false);

    await user.click(headerBtn);
    expect(actionClick).toHaveBeenCalledTimes(1);
    expect(toggleSpy).not.toHaveBeenCalled();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("supports controlled open/onOpenChange, compact, divider=false, and defaultOpen=true", async () => {
    const user = userEvent.setup();
    const externalSpy = vi.fn();

    function ControlledHarness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <AdvancedSection
            compact
            divider={false}
            label="Controlled"
            onOpenChange={(next) => {
              externalSpy(next);
              setOpen(next);
            }}
            open={open}
          >
            <p>Controlled body</p>
          </AdvancedSection>
          <AdvancedSection defaultOpen label="Initially open">
            <p>Open body</p>
          </AdvancedSection>
        </div>
      );
    }

    const { container } = render(<ControlledHarness />);
    const sections = container.querySelectorAll(".helpra-advanced-section");
    const controlledRoot = sections[0] as HTMLElement;
    expect(controlledRoot).toHaveClass("helpra-advanced-section--compact");
    expect(controlledRoot).not.toHaveClass("helpra-advanced-section--divider");
    expect(controlledRoot).toHaveAttribute("data-compact", "true");
    expect(controlledRoot).toHaveAttribute("data-divider", "false");

    const controlledBtn = screen.getByRole("button", { name: "Controlled" });
    expect(controlledBtn).toHaveAttribute("aria-expanded", "false");
    await user.click(controlledBtn);
    expect(externalSpy).toHaveBeenCalledWith(true);
    expect(controlledBtn).toHaveAttribute("aria-expanded", "true");

    const openBtn = screen.getByRole("button", { name: "Initially open" });
    expect(openBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Open body")).toBeVisible();
  });

  it("strips Object.prototype keys (hasOwnProperty etc.) on CSR style updates and SSR, and enforces TOCTOU-safe layout whitelist", () => {
    const invalidStyleCheck: ReactNode = (
      <AdvancedSection
        label="Type guard"
        // @ts-expect-error background is forbidden on SanitizedLayoutStyle
        style={{ background: "red" }}
      >
        <div>Body</div>
      </AdvancedSection>
    );
    expect(invalidStyleCheck).toBeDefined();

    // Direct sanitizer verification for Object.prototype shadowing keys
    const poisoned = Object.assign(
      { marginTop: 4, width: "200px", unknownProp: "abc" },
      {
        hasOwnProperty: "test",
        toString: "bad",
        valueOf: "bad",
        isPrototypeOf: "bad",
        propertyIsEnumerable: "bad",
        toLocaleString: "bad",
        constructor: "bad",
        prototype: "bad"
      }
    ) as unknown as CSSProperties;

    const layoutClean = sanitizeLayoutStyle(poisoned);
    expect(layoutClean).toEqual({ marginTop: 4, width: "200px" });
    expect(Object.prototype.hasOwnProperty.call(layoutClean, "hasOwnProperty")).toBe(false);
    expect(typeof layoutClean?.hasOwnProperty).toBe("function");

    const ownedClean = sanitizeOwnedStyle(poisoned, { forbidColor: true });
    expect(Object.prototype.hasOwnProperty.call(ownedClean, "hasOwnProperty")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(ownedClean, "toString")).toBe(false);
    expect(typeof ownedClean?.hasOwnProperty).toBe("function");

    // SSR: zero has-own-property leak, TOCTOU getter read strictly once
    const { getReads, style: toctouStyle } = createToctouStyle();
    const ssrStyle = Object.defineProperties(
      { hasOwnProperty: "test", toString: "bad" },
      Object.getOwnPropertyDescriptors(toctouStyle)
    );
    const ssrHtml = renderToStaticMarkup(
      <AdvancedSection
        activeSummaries={["proxy active", "2 MCPs", "extra"]}
        label="Расширенное"
        style={ssrStyle as unknown as Parameters<typeof AdvancedSection>[0]["style"]}
      >
        <div>SSR body</div>
      </AdvancedSection>
    );
    expect(getReads()).toBe(1);
    expect(ssrHtml).toContain('aria-expanded="false"');
    expect(ssrHtml).toContain('role="region"');
    expect(ssrHtml).toContain("hidden");
    expect(ssrHtml).toContain("proxy active, 2 MCPs");
    expect(ssrHtml).toContain("+1");
    expect(ssrHtml).toContain('style="margin-top:16px"');
    expect(ssrHtml).not.toContain("has-own-property");
    expect(ssrHtml).not.toContain("to-string");
    expect(ssrHtml).not.toContain("background:red");

    // CSR update regression: { marginTop: 4 } -> { marginTop: 4, hasOwnProperty: "test" } must NOT crash React!
    const { container, rerender } = render(
      <AdvancedSection label="CSR update" style={{ marginTop: 4 }}>
        <div>CSR body</div>
      </AdvancedSection>
    );
    let root = container.querySelector(".helpra-advanced-section") as HTMLElement;
    expect(root.style.marginTop).toBe("4px");

    rerender(
      <AdvancedSection
        label="CSR update"
        style={{ marginTop: 4, hasOwnProperty: "test" } as unknown as Parameters<typeof AdvancedSection>[0]["style"]}
      >
        <div>CSR body</div>
      </AdvancedSection>
    );
    root = container.querySelector(".helpra-advanced-section") as HTMLElement;
    expect(root).not.toBeNull();
    expect(root.style.marginTop).toBe("4px");

    // Same CSR update check for Button (sanitizeOwnedStyle)
    const { rerender: rerenderBtn } = render(<Button style={{ width: 120 }}>Save</Button>);
    rerenderBtn(
      <Button style={{ width: 120, hasOwnProperty: "test" } as unknown as Parameters<typeof Button>[0]["style"]}>
        Save
      </Button>
    );
    expect(screen.getByRole("button", { name: "Save" }).style.width).toBe("120px");

    // Hostile style object check
    rerender(
      <AdvancedSection
        label="CSR sanitizer"
        style={createHostileStyle() as Parameters<typeof AdvancedSection>[0]["style"]}
      >
        <div>CSR body</div>
      </AdvancedSection>
    );
    root = container.querySelector(".helpra-advanced-section") as HTMLElement;
    expect(root.style.marginTop).toBe("12px");
    expect(root.style.width).toBe("320px");
    expect(root.style.background).toBe("");
    expect(root.style.backgroundColor).toBe("");
    expect(root.style.border).toBe("");
    expect(root.style.boxShadow).toBe("");
    expect(root.style.color).toBe("");
    expect(root.style.paddingLeft).toBe("");
    expect(root.style.getPropertyValue("--hairline")).toBe("");
  });
});

describe("SetupWindowCard desktop controls & surface roles", () => {
  it("preserves legacy baseline classes/attributes when surface prop is omitted and supports macos/none modes", () => {
    expect(setupWindowControls).toEqual(["macos", "desktop", "none"]);
    expect(setupWindowSurfaces).toEqual(["panel", "panel-strong"]);

    const { rerender } = render(<SetupWindowCard title="Setup" trafficLights />);
    let region = screen.getByRole("region", { name: "Setup" });
    expect(region).toHaveAttribute("data-window-controls", "macos");
    expect(region).not.toHaveAttribute("data-surface");
    expect(region).not.toHaveClass("helpra-setup__window--panel-strong");
    expect(region).not.toHaveClass("helpra-setup__window--panel");
    expect(region.querySelector(".helpra-setup__lights")).toHaveAttribute("aria-hidden", "true");
    expect(region.querySelector(".helpra-setup__desktop-controls")).toBeNull();

    rerender(<SetupWindowCard title="Setup" trafficLights windowControls="none" />);
    region = screen.getByRole("region", { name: "Setup" });
    expect(region).toHaveAttribute("data-window-controls", "none");
    expect(region.querySelector(".helpra-setup__lights")).toBeNull();
    expect(region.querySelector(".helpra-setup__desktop-controls")).toBeNull();

    rerender(<SetupWindowCard surface="panel-strong" title="Setup" windowControls="macos" />);
    region = screen.getByRole("region", { name: "Setup" });
    expect(region).toHaveAttribute("data-window-controls", "macos");
    expect(region).toHaveAttribute("data-surface", "panel-strong");
    expect(region).toHaveClass("helpra-setup__window--panel-strong");
    expect(region.querySelector(".helpra-setup__lights")).toHaveAttribute("aria-hidden", "true");
  });

  it("renders native desktop control buttons strictly when handlers are passed (zero dead focusable controls)", async () => {
    const user = userEvent.setup();
    const onMinimize = vi.fn();
    const onMaximize = vi.fn();
    const onClose = vi.fn();

    // Compile-time check: removed interactiveControls prop must not be accepted
    const removedPropCheck: ReactNode = (
      <SetupWindowCard
        // @ts-expect-error interactiveControls is removed so controls without handlers are never focusable
        interactiveControls
        title="No dead buttons"
        windowControls="desktop"
      />
    );
    expect(removedPropCheck).toBeDefined();

    const { rerender } = render(
      <SetupWindowCard surface="panel" title="Linux Setup" windowControls="desktop" />
    );

    let region = screen.getByRole("region", { name: "Linux Setup" });
    expect(region).toHaveAttribute("data-surface", "panel");
    expect(region).toHaveAttribute("data-window-controls", "desktop");
    expect(region).toHaveClass("helpra-setup__window--panel");
    const decorativeGroup = region.querySelector(".helpra-setup__desktop-controls") as HTMLElement;
    expect(decorativeGroup).toHaveAttribute("aria-hidden", "true");
    expect(within(region).queryAllByRole("button")).toHaveLength(0);
    expect(decorativeGroup.querySelectorAll(".helpra-setup__control--static")).toHaveLength(3);

    rerender(
      <SetupWindowCard
        closeLabel="Close window"
        maximizeLabel="Maximize window"
        minimizeLabel="Minimize window"
        onClose={onClose}
        onMaximize={onMaximize}
        onMinimize={onMinimize}
        surface="panel"
        title="Windows Setup"
        windowControls="desktop"
      >
        <Select defaultValue="local" label="Mode">
          <option value="local">Local</option>
        </Select>
        <Input defaultValue="/srv/data" label="Directory" />
        <Checkbox defaultChecked label="Launch on login" />
      </SetupWindowCard>
    );

    region = screen.getByRole("region", { name: "Windows Setup" });
    const interactiveGroup = region.querySelector(".helpra-setup__desktop-controls") as HTMLElement;
    expect(interactiveGroup).not.toHaveAttribute("aria-hidden");

    const minBtn = within(region).getByRole("button", { name: "Minimize window" });
    const maxBtn = within(region).getByRole("button", { name: "Maximize window" });
    const closeBtn = within(region).getByRole("button", { name: "Close window" });

    expect(minBtn).toHaveAttribute("type", "button");
    expect(maxBtn).toHaveAttribute("type", "button");
    expect(closeBtn).toHaveAttribute("type", "button");

    await user.click(minBtn);
    expect(onMinimize).toHaveBeenCalledTimes(1);

    maxBtn.focus();
    await user.keyboard("{Enter}");
    expect(onMaximize).toHaveBeenCalledTimes(1);

    closeBtn.focus();
    await user.keyboard(" ");
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <HelpraLabelsProvider labels={{ closeDialog: "Close dialog" }}>
        <Card>
          <SetupWindowCard
            actions={<Button variant="secondary">Back</Button>}
            onClose={onClose}
            surface="panel-strong"
            title="Nested Partial Desktop"
            windowControls="desktop"
          />
        </Card>
      </HelpraLabelsProvider>
    );

    region = screen.getByRole("region", { name: "Nested Partial Desktop" });
    expect(region).toHaveClass("helpra-setup__window--panel-strong");
    expect(within(region).getByRole("button", { name: "Close dialog" })).toBeVisible();
    expect(region.querySelectorAll(".helpra-setup__control--static")).toHaveLength(2);
  });

  it("renders SetupWindowCard cleanly in SSR for panel surface and desktop controls", () => {
    const html = renderToStaticMarkup(
      <SetupWindowCard
        closeLabel="Close"
        maximizeLabel="Maximize"
        minimizeLabel="Minimize"
        onClose={() => {}}
        surface="panel"
        title="SSR Setup"
        windowControls="desktop"
      >
        <AdvancedSection activeSummaries={["proxy active"]} label="Advanced">
          <Input label="Endpoint" />
        </AdvancedSection>
      </SetupWindowCard>
    );

    expect(html).toContain("helpra-setup__window--panel");
    expect(html).toContain('data-surface="panel"');
    expect(html).toContain('data-window-controls="desktop"');
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain("helpra-advanced-section");
  });
});

describe("resolveHostSurface and AdvancedSection auto-surface synchronization", () => {
  it("resolves background-only tokens ignoring border-color, supports spaced var( --token ), stops at library hosts, and matches computed RGB", () => {
    const mixedHost = document.createElement("div");
    mixedHost.setAttribute("style", "background: var(--panel); border-color: var(--panel-strong);");
    const childA = document.createElement("div");
    mixedHost.appendChild(childA);
    document.body.appendChild(mixedHost);
    expect(resolveHostSurface(childA)).toBe("panel");

    const spacedHost = document.createElement("div");
    spacedHost.setAttribute("style", "background: var( --card-bg );");
    const childB = document.createElement("div");
    spacedHost.appendChild(childB);
    document.body.appendChild(spacedHost);
    expect(resolveHostSurface(childB)).toBe("card-bg");

    const bgColorHost = document.createElement("div");
    bgColorHost.setAttribute("style", "background-color: var(  --panel-strong  ); border-color: var(--panel);");
    const childC = document.createElement("div");
    bgColorHost.appendChild(childC);
    document.body.appendChild(bgColorHost);
    expect(resolveHostSurface(childC)).toBe("panel-strong");

    // Library surface container stops resolution so component cascade (including legacy SetupWindowCard) wins
    const libCard = document.createElement("section");
    libCard.className = "helpra-card";
    const childD = document.createElement("div");
    libCard.appendChild(childD);
    mixedHost.appendChild(libCard);
    expect(resolveHostSurface(childD)).toBeNull();

    // Flat transparent card passes through to painted parent
    const flatCard = document.createElement("section");
    flatCard.className = "helpra-card helpra-card--flat";
    const childE = document.createElement("div");
    flatCard.appendChild(childE);
    spacedHost.appendChild(flatCard);
    expect(resolveHostSurface(childE)).toBe("card-bg");

    // Computed RGB fallback when background comes from external CSS class (no inline var)
    const computedHost = document.createElement("div");
    computedHost.style.setProperty("--card-bg", "#3a3a3a");
    computedHost.style.backgroundColor = "rgb(58, 58, 58)";
    const childF = document.createElement("div");
    computedHost.appendChild(childF);
    document.body.appendChild(computedHost);
    expect(resolveHostSurface(childF)).toBe("card-bg");

    mixedHost.remove();
    spacedHost.remove();
    bgColorHost.remove();
    computedHost.remove();
  });

  it("auto-annotates AdvancedSection post-mount for spaced/mixed inline hosts without SSR drift and preserves library/explicit hosts", async () => {
    const ssrHtml = renderToStaticMarkup(
      <div style={{ background: "var( --card-bg )" }}>
        <AdvancedSection id="ssr-auto" label="Advanced">
          <div>Body</div>
        </AdvancedSection>
      </div>
    );
    expect(ssrHtml).not.toContain("data-helpra-auto-surface");
    expect(ssrHtml).not.toContain('data-surface="card-bg"');

    const { container } = render(
      <div>
        <div
          data-testid="mix-host"
          style={{ background: "var(--panel)", borderColor: "var(--panel-strong)" }}
        >
          <AdvancedSection id="adv-mix" label="Mix">
            <div>Body</div>
          </AdvancedSection>
        </div>
        <div data-testid="spaced-host" style={{ background: "var( --card-bg )" }}>
          <AdvancedSection id="adv-spaced" label="Spaced">
            <div>Body</div>
          </AdvancedSection>
        </div>
        <Card>
          <AdvancedSection id="adv-in-card" label="InCard">
            <div>Body</div>
          </AdvancedSection>
        </Card>
        <div style={{ background: "var( --card-bg )" }}>
          <AdvancedSection data-surface="panel" id="adv-explicit" label="Explicit">
            <div>Body</div>
          </AdvancedSection>
        </div>
      </div>
    );

    const mixSec = container.querySelector("#adv-mix") as HTMLElement;
    expect(mixSec).toHaveAttribute("data-surface", "panel");
    expect(mixSec).toHaveAttribute("data-helpra-auto-surface", "true");

    const spacedSec = container.querySelector("#adv-spaced") as HTMLElement;
    expect(spacedSec).toHaveAttribute("data-surface", "card-bg");
    expect(spacedSec).toHaveAttribute("data-helpra-auto-surface", "true");

    const inCardSec = container.querySelector("#adv-in-card") as HTMLElement;
    expect(inCardSec).not.toHaveAttribute("data-surface");
    expect(inCardSec).not.toHaveAttribute("data-helpra-auto-surface");

    const explicitSec = container.querySelector("#adv-explicit") as HTMLElement;
    expect(explicitSec).toHaveAttribute("data-surface", "panel");
    expect(explicitSec).not.toHaveAttribute("data-helpra-auto-surface");

    // Dynamic style mutation on host updates auto-surface via MutationObserver
    const spacedHostEl = container.querySelector('[data-testid="spaced-host"]') as HTMLElement;
    spacedHostEl.setAttribute("style", "background-color: var(  --panel-strong  ); border-color: var(--panel);");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(spacedSec).toHaveAttribute("data-surface", "panel-strong");
  });

  it("tracks mutations on 9+ distant ancestors without an 8-hop cap and disconnects all MutationObservers on unmount", async () => {
    const NativeMO = globalThis.MutationObserver;
    let created = 0;
    let disconnected = 0;
    class TrackingMO extends NativeMO {
      constructor(cb: MutationCallback) {
        super(cb);
        created += 1;
      }
      override disconnect(): void {
        disconnected += 1;
        super.disconnect();
      }
    }
    globalThis.MutationObserver = TrackingMO;

    try {
      const wrap = (depth: number, child: ReactNode): ReactNode =>
        depth <= 0 ? child : <div data-wrap={depth}>{wrap(depth - 1, child)}</div>;

      const { container, unmount } = render(
        <div data-testid="deep-host" style={{ background: "var( --card-bg )" }}>
          {wrap(
            10,
            <div>
              <AdvancedSection defaultOpen id="adv-deep" label="Deep">
                <div>Body</div>
              </AdvancedSection>
              <Notice className="deep-notice" title="Deep Notice">
                Info
              </Notice>
            </div>
          )}
        </div>
      );

      const adv = container.querySelector("#adv-deep") as HTMLElement;
      const notice = container.querySelector(".deep-notice") as HTMLElement;
      expect(adv).toHaveAttribute("data-surface", "card-bg");
      expect(notice).toHaveAttribute("data-helpra-host-surface", "card-bg");

      const deepHost = container.querySelector('[data-testid="deep-host"]') as HTMLElement;
      deepHost.setAttribute("style", "background: var( --card-in );");
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(adv).toHaveAttribute("data-surface", "card-in");
      expect(notice).toHaveAttribute("data-helpra-host-surface", "card-in");

      expect(created).toBeGreaterThanOrEqual(2);
      unmount();
      expect(disconnected).toBe(created);
    } finally {
      globalThis.MutationObserver = NativeMO;
    }
  });

  it("preserves React 19 callback ref cleanup (attach -> cleanup) and ordinary callback ref (attach -> null) across AdvancedSection and controls", () => {
    const cleanupLog: Record<string, string[]> = {};
    const makeCleanupRef = (name: string) => {
      cleanupLog[name] = [];
      return (node: HTMLElement | null) => {
        cleanupLog[name]?.push(node ? "attach" : "null");
        if (node) {
          return () => {
            cleanupLog[name]?.push("cleanup");
          };
        }
        return undefined;
      };
    };

    const nullLog: Record<string, string[]> = {};
    const makeNullRef = (name: string) => {
      nullLog[name] = [];
      return (node: HTMLElement | null) => {
        nullLog[name]?.push(node ? "attach" : "null");
      };
    };

    const { unmount } = render(
      <div>
        <AdvancedSection label="Ref cleanup" ref={makeCleanupRef("adv")}>
          <div>Body</div>
        </AdvancedSection>
        <Notice ref={makeCleanupRef("notice")} title="N" />
        <Checkbox label="C" ref={makeCleanupRef("checkbox")} />
        <ChoiceList
          appearance="cards"
          items={[{ id: "a", title: "A" }]}
          mode="single"
          onChange={() => {}}
          ref={makeCleanupRef("choice")}
          value="a"
        />
        <Input label="I" ref={makeCleanupRef("input")} />
        <Select label="S" ref={makeCleanupRef("select")}>
          <option value="a">A</option>
        </Select>
        <Button ref={makeCleanupRef("button")} variant="secondary">
          B
        </Button>
        <Card ref={makeCleanupRef("card")}>Card body</Card>

        <AdvancedSection label="Ref null" ref={makeNullRef("adv")}>
          <div>Body</div>
        </AdvancedSection>
        <Notice ref={makeNullRef("notice")} title="N2" />
        <Checkbox label="C2" ref={makeNullRef("checkbox")} />
        <ChoiceList
          appearance="cards"
          items={[{ id: "a", title: "A" }]}
          mode="single"
          onChange={() => {}}
          ref={makeNullRef("choice")}
          value="a"
        />
        <Input label="I2" ref={makeNullRef("input")} />
        <Select label="S2" ref={makeNullRef("select")}>
          <option value="a">A</option>
        </Select>
        <Button ref={makeNullRef("button")} variant="secondary">
          B2
        </Button>
        <Card ref={makeNullRef("card")}>Card body 2</Card>
      </div>
    );

    unmount();

    for (const key of ["adv", "notice", "checkbox", "choice", "input", "select", "button", "card"]) {
      expect(cleanupLog[key], `${key} cleanup ref`).toEqual(["attach", "cleanup"]);
      expect(nullLog[key], `${key} null ref`).toEqual(["attach", "null"]);
    }
  });

  it("resolves effective background/background-color overrides in both orders for direct controls without SSR drift or library-container leakage", () => {
    const ssrHtml = renderToStaticMarkup(
      <div style={{ background: "var(--card-bg)", backgroundColor: "var(--panel)" }}>
        <Notice title="SSR">Body</Notice>
        <Checkbox label="Check" />
        <Input label="In" />
        <Select label="Sel">
          <option value="a">A</option>
        </Select>
        <Button variant="secondary">Btn</Button>
        <ChoiceList
          appearance="cards"
          items={[{ id: "a", title: "A" }]}
          mode="single"
          onChange={() => {}}
          value="a"
        />
      </div>
    );
    expect(ssrHtml).not.toContain("data-helpra-host-surface");

    // Check resolveHostSurface directly on both shorthand/longhand override orders
    const hostA = document.createElement("div");
    hostA.setAttribute("style", "background: var(--card-bg); background-color: var(--panel);");
    const probeA = document.createElement("div");
    hostA.appendChild(probeA);
    document.body.appendChild(hostA);
    expect(resolveHostSurface(probeA)).toBe("panel");

    const hostB = document.createElement("div");
    hostB.setAttribute("style", "background-color: var(--card-bg); background: var(--panel);");
    const probeB = document.createElement("div");
    hostB.appendChild(probeB);
    document.body.appendChild(hostB);
    expect(resolveHostSurface(probeB)).toBe("panel");

    hostA.remove();
    hostB.remove();

    const { container } = render(
      <div>
        <div
          data-testid="direct-layered"
          style={{ background: "var(--card-bg)", backgroundColor: "var(--panel)" }}
        >
          <Notice className="dl-notice" title="N">
            Body
          </Notice>
          <Checkbox className="dl-cb" label="Check" />
          <Input containerClassName="dl-in" label="In" />
          <Select containerClassName="dl-sel" label="Sel">
            <option value="a">A</option>
          </Select>
          <Button className="dl-btn" variant="secondary">
            Btn
          </Button>
          <ChoiceList
            appearance="cards"
            className="dl-choice"
            items={[{ id: "a", title: "A" }]}
            mode="single"
            onChange={() => {}}
            value="a"
          />
        </div>
        <div style={{ background: "var(--card-bg)" }}>
          <SetupWindowCard title="Legacy" trafficLights>
            <Notice className="leg-notice" title="N">
              Body
            </Notice>
            <Checkbox className="leg-cb" label="Check" />
            <Input containerClassName="leg-in" label="In" />
            <Select containerClassName="leg-sel" label="Sel">
              <option value="a">A</option>
            </Select>
            <Button className="leg-btn" variant="secondary">
              Btn
            </Button>
            <ChoiceList
              appearance="cards"
              className="leg-choice"
              items={[{ id: "a", title: "A" }]}
              mode="single"
              onChange={() => {}}
              value="a"
            />
          </SetupWindowCard>
        </div>
      </div>
    );

    expect(container.querySelector(".helpra-setup__window")).not.toHaveAttribute("data-helpra-host-surface");
    for (const cls of [".dl-notice", ".dl-cb", ".dl-in", ".dl-sel", ".dl-btn", ".dl-choice"]) {
      expect(container.querySelector(cls), cls).toHaveAttribute("data-helpra-host-surface", "panel");
    }
    for (const cls of [".leg-notice", ".leg-cb", ".leg-in", ".leg-sel", ".leg-btn", ".leg-choice"]) {
      expect(container.querySelector(cls), cls).not.toHaveAttribute("data-helpra-host-surface");
    }
  });

  it("re-attaches auto host surface observer when polymorphic Card changes `as` (section -> article), keeps ref cleanup, and disconnects all observers on unmount", async () => {
    const NativeMO = globalThis.MutationObserver;
    let created = 0;
    let disconnected = 0;
    class TrackingMO extends NativeMO {
      constructor(cb: MutationCallback) {
        super(cb);
        created += 1;
      }
      override disconnect(): void {
        disconnected += 1;
        super.disconnect();
      }
    }
    globalThis.MutationObserver = TrackingMO;

    try {
      const refEvents: string[] = [];
      const cardRef = (node: HTMLElement | null) => {
        if (!node) {
          refEvents.push("null");
          return undefined;
        }
        const tag = node.tagName.toLowerCase();
        refEvents.push(`attach:${tag}`);
        return () => {
          refEvents.push(`cleanup:${tag}`);
        };
      };

      function PolymorphicCardHarness({ tag }: { readonly tag: "section" | "article" }) {
        return (
          <div data-testid="poly-host" style={{ background: "var( --card-bg )" }}>
            <Card as={tag} className="poly-card" ref={cardRef}>
              Swapping card
            </Card>
            <Card className="control-card">Control card</Card>
          </div>
        );
      }

      const { container, rerender, unmount } = render(<PolymorphicCardHarness tag="section" />);
      expect(container.querySelector("section.poly-card")).toHaveAttribute("data-helpra-host-surface", "card-bg");
      expect(container.querySelector("section.control-card")).toHaveAttribute("data-helpra-host-surface", "card-bg");

      rerender(<PolymorphicCardHarness tag="article" />);
      const articleCard = container.querySelector("article.poly-card") as HTMLElement;
      expect(articleCard).not.toBeNull();
      expect(articleCard).toHaveAttribute("data-helpra-host-surface", "card-bg");

      // Mutate host background var( --card-bg ) -> var( --panel-strong ): both cards must update!
      const hostEl = container.querySelector('[data-testid="poly-host"]') as HTMLElement;
      hostEl.setAttribute("style", "background: var( --panel-strong );");
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(articleCard).toHaveAttribute("data-helpra-host-surface", "panel-strong");
      expect(container.querySelector("section.control-card")).toHaveAttribute("data-helpra-host-surface", "panel-strong");

      unmount();
      expect(disconnected).toBe(created);
      expect(refEvents).toEqual(["attach:section", "cleanup:section", "attach:article", "cleanup:article"]);
    } finally {
      globalThis.MutationObserver = NativeMO;
    }
  });

  it("keeps Card MutationObserver active during a suspended startTransition to flat and disconnects only after commit", async () => {
    const NativeMO = globalThis.MutationObserver;
    let created = 0;
    let disconnected = 0;
    class TrackingMO extends NativeMO {
      constructor(cb: MutationCallback) {
        super(cb);
        created += 1;
      }
      override disconnect(): void {
        disconnected += 1;
        super.disconnect();
      }
    }
    globalThis.MutationObserver = TrackingMO;

    try {
      const deferred: { promise: Promise<void> | null; resolve: (() => void) | null } = {
        promise: null,
        resolve: null
      };
      let flatRenderAttempts = 0;

      function SuspendWhen({ when }: { readonly when: boolean }) {
        if (when && deferred.promise !== null) {
          throw deferred.promise;
        }
        return null;
      }

      function PendingCardHarness() {
        const [elevation, setElevation] = useState<"surface" | "flat">("surface");
        const [suspending, setSuspending] = useState(false);
        if (elevation === "flat") {
          flatRenderAttempts += 1;
        }
        return (
          <div data-testid="pending-host" style={{ background: "var( --card-bg )" }}>
            <Card className="pending-card" elevation={elevation}>
              Primary card
            </Card>
            <Card className="pending-ctrl-card">Control card</Card>
            <Suspense fallback={<span>Loading</span>}>
              <SuspendWhen when={suspending} />
            </Suspense>
            <button
              onClick={() => {
                deferred.promise = new Promise<void>((resolve) => {
                  deferred.resolve = resolve;
                });
                startTransition(() => {
                  setElevation("flat");
                  setSuspending(true);
                });
              }}
              type="button"
            >
              Start pending flat
            </button>
          </div>
        );
      }

      const user = userEvent.setup();
      const { container, unmount } = render(<PendingCardHarness />);
      const primary = container.querySelector(".pending-card") as HTMLElement;
      const ctrl = container.querySelector(".pending-ctrl-card") as HTMLElement;
      expect(primary).toHaveAttribute("data-elevation", "surface");
      expect(primary).toHaveAttribute("data-helpra-host-surface", "card-bg");
      expect(ctrl).toHaveAttribute("data-helpra-host-surface", "card-bg");
      expect(created).toBe(2);
      expect(disconnected).toBe(0);

      // Start suspended transition attempting to switch Card to elevation="flat"
      await user.click(screen.getByRole("button", { name: "Start pending flat" }));
      expect(flatRenderAttempts).toBeGreaterThanOrEqual(1);
      expect(primary).toHaveAttribute("data-elevation", "surface");
      expect(disconnected).toBe(0);

      // Mutate host background while transition is suspended -> BOTH cards must still update!
      const host = container.querySelector('[data-testid="pending-host"]') as HTMLElement;
      host.setAttribute("style", "background: var( --card-in );");
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(primary).toHaveAttribute("data-elevation", "surface");
      expect(primary).toHaveAttribute("data-helpra-host-surface", "card-in");
      expect(ctrl).toHaveAttribute("data-helpra-host-surface", "card-in");
      expect(disconnected).toBe(0);

      // Resolve Suspense promise -> elevation="flat" commits, attribute clears, observer disconnects!
      deferred.promise = null;
      deferred.resolve?.();
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(primary).toHaveAttribute("data-elevation", "flat");
      expect(primary).not.toHaveAttribute("data-helpra-host-surface");
      expect(disconnected).toBe(1);

      unmount();
      expect(disconnected).toBe(created);
    } finally {
      globalThis.MutationObserver = NativeMO;
    }
  });
});
