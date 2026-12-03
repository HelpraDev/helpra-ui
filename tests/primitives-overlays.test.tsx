import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ProviderUsagePopover } from "../src/patterns";
import {
  ActionMenu,
  Card,
  HelpraContextMenuProvider,
  Modal,
  Selectable,
  Table,
  useHelpraContextMenu
} from "../src/primitives";

describe("Tier 1 Primitives — Overlays, Focus Traps & Keyboard Isolation", () => {
  it("keeps an ActionMenu outside the modal body and preserves keyboard focus and selection", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSelect = vi.fn();
    render(
      <Modal heading="Account" onClose={onClose} open>
        <button type="button">Before</button>
        <ActionMenu triggerLabel="Provider" items={[
          { id: "a", label: "First provider", checked: true, onSelect },
          { id: "b", label: "Second provider", checked: false, onSelect }
        ]} />
        <button type="button">After</button>
      </Modal>
    );

    const dialog = screen.getByRole("dialog", { name: "Account" });
    const trigger = within(dialog).getByRole("button", { name: "Provider" });
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    const menu = screen.getByRole("menu", { name: "Provider" });
    expect(menu.parentElement).toBe(document.body);
    expect(dialog).not.toContainElement(menu);
    expect(trigger).toHaveAttribute("aria-controls", menu.id);
    await waitFor(() => expect(within(menu).getByRole("menuitemradio", { checked: true })).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    const second = within(menu).getByRole("menuitemradio", { name: "Second provider" });
    expect(second).toHaveFocus();
    await user.keyboard("{Tab}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "After" })).toHaveFocus();

    await user.click(trigger);
    await user.keyboard("{End}{Shift>}{Tab}{/Shift}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Before" })).toHaveFocus();

    await user.click(trigger);
    await user.click(screen.getByRole("menuitemradio", { name: "Second provider" }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();

    await user.click(trigger);
    await user.click(within(dialog).getByRole("button", { name: "After" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("carries the nearest artboard theme into the portal and updates it while open", async () => {
    const user = userEvent.setup();
    const { getByTestId } = render(
      <div data-theme="dark" data-helpra-portal-root="">
        <div data-testid="light-artboard" data-theme="light">
          <ActionMenu triggerLabel="Light" items={[{ id: "item", label: "Option", onSelect: vi.fn() }]} />
        </div>
        <ActionMenu triggerLabel="Dark" items={[{ id: "item", label: "Option", onSelect: vi.fn() }]} />
      </div>
    );

    await user.click(screen.getByRole("button", { name: "Light" }));
    const menu = screen.getByRole("menu", { name: "Light" });
    expect(menu).toHaveAttribute("data-theme", "light");
    getByTestId("light-artboard").setAttribute("data-theme", "dark");
    await waitFor(() => expect(menu).toHaveAttribute("data-theme", "dark"));

    await user.click(screen.getByRole("button", { name: "Dark" }));
    expect(screen.queryByRole("menu", { name: "Light" })).toBeNull();
    expect(screen.getByRole("menu", { name: "Dark" })).toHaveAttribute("data-theme", "dark");
  });

  it("carries the nested card surface into the light portal and clears it when the artboard turns dark", async () => {
    const user = userEvent.setup();
    render(
      <div data-theme="dark">
        <style>{".helpra-card--nested { --card-in: #ffffff; background-color: white; }"}</style>
        <Card data-testid="artboard" elevation="nested" data-theme="light">
          <ActionMenu triggerLabel="Role" items={[{ id: "member", label: "Member", onSelect: vi.fn() }]} />
        </Card>
      </div>
    );

    await user.click(screen.getByRole("button", { name: "Role" }));
    const menu = screen.getByRole("menu", { name: "Role" });
    expect(menu.parentElement).toBe(document.body);
    expect(menu).toHaveAttribute("data-helpra-menu-on-card-in");
    screen.getByTestId("artboard").setAttribute("data-theme", "dark");
    await waitFor(() => expect(menu).not.toHaveAttribute("data-helpra-menu-on-card-in"));
    expect(menu).toHaveAttribute("data-theme", "dark");
  });

  it("uses the nearest opaque backdrop for menus and popovers in an embedded table", async () => {
    const user = userEvent.setup();
    render(
      <Card className="overlay-test-card" data-theme="light">
        <style>{`
          .overlay-test-card { --card-in: #ffffff; background-color: #f7f5f1; }
          .overlay-test-card > [data-variant="embedded"] { --card-in: #ffffff; background-color: #ffffff; }
          .overlay-test-trigger-host { background-color: rgba(255, 255, 255, 0.5); }
          .overlay-test-trigger-host button { background-color: #ffffff; }
        `}</style>
        <Table variant="embedded">
          <tbody><tr><td>
            <div className="overlay-test-trigger-host" data-testid="trigger-host">
              <ActionMenu triggerLabel="Role" items={[{ id: "member", label: "Member", onSelect: vi.fn() }]} />
              <ProviderUsagePopover label="Usage" providers={[]} />
            </div>
          </td></tr></tbody>
        </Table>
      </Card>
    );

    const host = screen.getByTestId("trigger-host");
    for (const [role, name] of [["menu", "Role"], ["region", "Usage"]] as const) {
      await user.click(screen.getByRole("button", { name }));
      const popup = screen.getByRole(role, { name });
      expect(popup.parentElement).toBe(document.body);
      expect(popup).toHaveAttribute("data-helpra-menu-on-card-in");

      host.style.backgroundColor = "#f7f5f1";
      await waitFor(() => expect(popup).not.toHaveAttribute("data-helpra-menu-on-card-in"));
      await user.keyboard("{Escape}");
      host.style.removeProperty("background-color");
    }
  });

  it("uses a custom portal host and falls back to body from a clipped host", () => {
    const outsideHost = createRef<HTMLDivElement>();
    const insideHost = createRef<HTMLDivElement>();

    function example(portalContainer: HTMLElement | null, transform?: string) {
      return <>
        <div style={{ transform }}>
          <div data-helpra-portal-root="" ref={outsideHost} />
        </div>
        <Modal heading="Account" onClose={vi.fn()} open>
          <div ref={insideHost} />
          <ActionMenu portalContainer={portalContainer} triggerLabel="Provider" />
        </Modal>
      </>;
    }

    const { rerender, unmount } = render(example(null));
    rerender(example(outsideHost.current));
    const trigger = screen.getByRole("button", { name: "Provider" });
    fireEvent.click(trigger);
    expect(screen.getByRole("menu").parentElement).toBe(outsideHost.current);

    rerender(example(insideHost.current));
    expect(screen.getByRole("menu").parentElement).toBe(document.body);
    rerender(example(outsideHost.current));
    expect(screen.getByRole("menu").parentElement).toBe(outsideHost.current);
    // Placement reads the host's styles when the menu opens.
    fireEvent.click(trigger);
    rerender(example(outsideHost.current, "translateX(10px)"));
    fireEvent.click(trigger);
    expect(screen.getByRole("menu").parentElement).toBe(document.body);

    unmount();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("aligns an ActionMenu to the trigger and flips on scroll and resize", () => {
    let top = 100;
    let left = 240;
    const height = 30;
    const width = 100;
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.getAttribute("role") === "menu"
        ? new DOMRect(0, 0, 200, 160)
        : new DOMRect(left, top, width, height);
    });

    try {
      render(<div data-testid="scroller"><ActionMenu triggerLabel="Provider" /></div>);
      fireEvent.click(screen.getByRole("button", { name: "Provider" }));
      const menu = screen.getByRole("menu");
      expect(menu).toHaveStyle({ left: "140px", top: "134px" });

      top = window.innerHeight - 70;
      left = 20;
      fireEvent.scroll(screen.getByTestId("scroller"));
      expect(menu).toHaveStyle({ left: "8px", top: `${top - 164}px` });

      top = 150;
      fireEvent.resize(window);
      expect(menu).toHaveStyle({ left: "8px", top: "184px" });
    } finally {
      rect.mockRestore();
    }
  });

  it("maintains reference-counted scroll-lock across stacked Modals and skips hidden/inert/collapsed-details ancestors in focus trap", async () => {
    const user = userEvent.setup();
    document.body.style.overflow = "auto";

    function StackedModalsHarness() {
      const [firstOpen, setFirstOpen] = useState(true);
      const [secondOpen, setSecondOpen] = useState(true);
      return (
        <div>
          <Modal heading="First Modal" onClose={() => setFirstOpen(false)} open={firstOpen}>
            <button onClick={() => setFirstOpen(false)} type="button">
              Close First
            </button>
          </Modal>
          <Modal dismissible={false} heading="Second Modal" onClose={() => setSecondOpen(false)} open={secondOpen}>
            <button type="button">Visible First</button>
            <div hidden>
              <button type="button">Inside Hidden</button>
            </div>
            <div aria-hidden="true">
              <button type="button">Inside AriaHidden</button>
            </div>
            <details>
              <summary>Summary Stop</summary>
              <button type="button">Inside Collapsed Details</button>
            </details>
            <button onClick={() => setSecondOpen(false)} type="button">
              Close Second
            </button>
          </Modal>
        </div>
      );
    }

    render(<StackedModalsHarness />);
    expect(document.body.style.overflow).toBe("hidden");

    const closeSecond = screen.getByRole("button", { name: "Close Second" });
    closeSecond.focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Visible First" }));

    await user.tab();
    expect(document.activeElement).toBe(screen.getByText("Summary Stop"));

    await user.tab();
    expect(document.activeElement).toBe(closeSecond);

    await user.click(closeSecond);
    expect(document.body.style.overflow).toBe("hidden");

    await user.click(screen.getByRole("button", { name: "Close First" }));
    expect(document.body.style.overflow).toBe("auto");
  });

  it("follows standard HTML sequential focus navigation order for positive tabIndex inside Modal", async () => {
    const user = userEvent.setup();

    render(
      <Modal dismissible={false} heading="TabIndex Order Modal" onClose={() => {}} open>
        <button tabIndex={2} type="button">
          Order Two
        </button>
        <button tabIndex={1} type="button">
          Order One
        </button>
        <button type="button">Order Default</button>
      </Modal>
    );

    const one = screen.getByRole("button", { name: "Order One" });
    const two = screen.getByRole("button", { name: "Order Two" });
    const def = screen.getByRole("button", { name: "Order Default" });

    one.focus();
    await user.tab();
    expect(document.activeElement).toBe(two);

    await user.tab();
    expect(document.activeElement).toBe(def);

    await user.tab();
    expect(document.activeElement).toBe(one);
  });

  it("keeps Tab trapped inside Modal when focus is on the last context-menu item or an owned modal portal", async () => {
    const user = userEvent.setup();

    function ModalWithContextMenuAndPortal() {
      const openContextMenu = useHelpraContextMenu();
      return (
        <div>
          <button type="button">Background Outside Button</button>
          <Modal dismissible={false} heading="Owned Portal Modal" onClose={() => {}} open>
            <button type="button">Modal First Button</button>
            <div
              onContextMenu={(event) =>
                openContextMenu(event, {
                  actions: [
                    { id: "first", label: "Menu First", run: () => {} },
                    { id: "last", label: "Menu Last", run: () => {} }
                  ],
                  title: "Menu"
                })
              }
            >
              Modal Context Target
            </div>
          </Modal>
        </div>
      );
    }

    render(
      <HelpraContextMenuProvider>
        <ModalWithContextMenuAndPortal />
      </HelpraContextMenuProvider>
    );

    const backgroundBtn = screen.getByRole("button", { name: "Background Outside Button" });
    const modalFirstBtn = screen.getByRole("button", { name: "Modal First Button" });
    const dialog = screen.getByRole("dialog", { name: "Owned Portal Modal" });
    const modalId = dialog.getAttribute("data-modal-id");
    expect(modalId).toBeTruthy();

    fireEvent.contextMenu(screen.getByText("Modal Context Target"));
    const menu = screen.getByRole("menu");
    expect(menu).toHaveAttribute("data-modal-portal", "true");
    expect(menu).toHaveAttribute("data-modal-owner", modalId!);

    const lastMenuItem = screen.getByRole("menuitem", { name: "Menu Last" });
    lastMenuItem.focus();
    await user.tab();
    expect(document.activeElement).not.toBe(backgroundBtn);
    expect(document.activeElement).toBe(modalFirstBtn);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    const ownedPortal = document.createElement("div");
    ownedPortal.setAttribute("data-modal-portal", "true");
    ownedPortal.setAttribute("data-modal-owner", modalId!);
    const portalBtn = document.createElement("button");
    portalBtn.type = "button";
    portalBtn.textContent = "Owned Portal Action";
    ownedPortal.appendChild(portalBtn);
    document.body.appendChild(ownedPortal);

    try {
      portalBtn.focus();
      await user.tab();
      expect(document.activeElement).not.toBe(backgroundBtn);
      expect(document.activeElement).toBe(modalFirstBtn);
    } finally {
      ownedPortal.remove();
    }
  });

  it("resolves modal owner from an external owned [data-modal-portal] and steps Tab cleanly through all 3 context-menu items", async () => {
    const user = userEvent.setup();

    function ExternalPortalTrigger() {
      const openContextMenu = useHelpraContextMenu();
      return (
        <div
          onContextMenu={(event) =>
            openContextMenu(event, {
              actions: [
                { id: "item-1", label: "Portal Menu 1", run: () => {} },
                { id: "item-2", label: "Portal Menu 2", run: () => {} },
                { id: "item-3", label: "Portal Menu 3", run: () => {} }
              ],
              title: "Portal Actions"
            })
          }
        >
          <a href="#portal-anchor">External Portal Anchor</a>
        </div>
      );
    }

    function Harness() {
      return (
        <HelpraContextMenuProvider>
          <button type="button">Outside Background</button>
          <Modal dismissible={false} heading="Owner Modal" onClose={() => {}} open>
            <button type="button">Modal Inner Button</button>
          </Modal>
          <div data-modal-owner="placeholder" data-modal-portal="true" data-testid="external-portal">
            <ExternalPortalTrigger />
          </div>
        </HelpraContextMenuProvider>
      );
    }

    render(<Harness />);

    const dialog = screen.getByRole("dialog", { name: "Owner Modal" });
    const modalId = dialog.getAttribute("data-modal-id")!;
    const externalPortal = screen.getByTestId("external-portal");
    externalPortal.setAttribute("data-modal-owner", modalId);

    fireEvent.contextMenu(screen.getByRole("link", { name: "External Portal Anchor" }));

    const menu = screen.getByRole("menu");
    expect(menu).toHaveAttribute("data-modal-portal", "true");
    expect(menu).toHaveAttribute("data-modal-owner", modalId);

    const item1 = screen.getByRole("menuitem", { name: "Portal Menu 1" });
    const item2 = screen.getByRole("menuitem", { name: "Portal Menu 2" });
    const item3 = screen.getByRole("menuitem", { name: "Portal Menu 3" });
    const outsideBtn = screen.getByRole("button", { name: "Outside Background" });

    item1.focus();
    await user.tab();
    expect(document.activeElement).toBe(item2);

    await user.tab();
    expect(document.activeElement).toBe(item3);

    await user.tab();
    expect(document.activeElement).not.toBe(outsideBtn);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Modal Inner Button" }));
  });

  it("prefers nearest [data-modal-portal][data-modal-owner] over an enclosing outer Modal and steps Tab 1->2->3 inside the child Modal", async () => {
    const user = userEvent.setup();

    function HostedPortalAnchor() {
      const openContextMenu = useHelpraContextMenu();
      return (
        <div
          onContextMenu={(event) =>
            openContextMenu(event, {
              actions: [
                { id: "c1", label: "Child Menu 1", run: () => {} },
                { id: "c2", label: "Child Menu 2", run: () => {} },
                { id: "c3", label: "Child Menu 3", run: () => {} }
              ],
              title: "Child Portal Menu"
            })
          }
        >
          <a href="#nested-portal">Hosted Portal Anchor</a>
        </div>
      );
    }

    render(
      <HelpraContextMenuProvider>
        <button type="button">Outside Page Button</button>
        <Modal dismissible={false} heading="Outer Modal" onClose={() => {}} open>
          <button type="button">Outer Modal Button</button>
          <div data-modal-owner="pending" data-modal-portal="true" data-testid="hosted-child-portal">
            <HostedPortalAnchor />
          </div>
        </Modal>
        <Modal dismissible={false} heading="Child Top Modal" onClose={() => {}} open>
          <button type="button">Child Modal Button</button>
        </Modal>
      </HelpraContextMenuProvider>
    );

    const outerDialog = screen.getByRole("dialog", { name: "Outer Modal" });
    const childDialog = screen.getByRole("dialog", { name: "Child Top Modal" });
    const outerModalId = outerDialog.getAttribute("data-modal-id")!;
    const childModalId = childDialog.getAttribute("data-modal-id")!;
    expect(childModalId).not.toBe(outerModalId);

    const hostedPortal = screen.getByTestId("hosted-child-portal");
    hostedPortal.setAttribute("data-modal-owner", childModalId);

    const anchor = screen.getByRole("link", { name: "Hosted Portal Anchor" });
    fireEvent.contextMenu(anchor);

    const menu = screen.getByRole("menu");
    expect(menu).toHaveAttribute("data-modal-portal", "true");
    expect(menu).toHaveAttribute("data-modal-owner", childModalId);

    const item1 = screen.getByRole("menuitem", { name: "Child Menu 1" });
    const item2 = screen.getByRole("menuitem", { name: "Child Menu 2" });
    const item3 = screen.getByRole("menuitem", { name: "Child Menu 3" });

    item1.focus();
    await user.tab();
    expect(document.activeElement).toBe(item2);

    await user.tab();
    expect(document.activeElement).toBe(item3);

    await user.tab();
    expect(document.activeElement).not.toBe(anchor);
    expect(document.activeElement).not.toBe(screen.getByRole("button", { name: "Outside Page Button" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Child Modal Button" }));
  });

  it("closes only ContextMenu or ActionMenu on Escape without dismissing an underlying Modal", async () => {
    const user = userEvent.setup();
    const onModalClose = vi.fn();

    function ModalWithMenus() {
      const openContextMenu = useHelpraContextMenu();
      return (
        <Modal data-theme="dark" heading="Dialog Host" onClose={onModalClose} open>
          <div
            onContextMenu={(event) =>
              openContextMenu(event, {
                actions: [{ id: "a", label: "Menu Action", run: () => {} }],
                title: "Context"
              })
            }
          >
            Right click target
          </div>
          <ActionMenu
            items={[{ id: "b", label: "Dropdown Action", onSelect: () => {} }]}
            triggerLabel="Open dropdown"
          />
        </Modal>
      );
    }

    render(
      <HelpraContextMenuProvider>
        <ModalWithMenus />
      </HelpraContextMenuProvider>
    );

    fireEvent.contextMenu(screen.getByText("Right click target"));
    expect(screen.getByRole("menu")).toHaveAttribute("data-theme", "dark");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Dialog Host" })).toBeInTheDocument();
    expect(onModalClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Open dropdown" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Dialog Host" })).toBeInTheDocument();
    expect(onModalClose).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onModalClose).toHaveBeenCalledTimes(1);
  });

  it("activates non-button onClick-only Selectable on Enter and Space, forwards explicit tabIndex, and preserves polymorphic refs", async () => {
    const user = userEvent.setup();
    const onDivClick = vi.fn();
    const buttonRef = createRef<HTMLButtonElement>();
    const divRef = createRef<HTMLDivElement>();
    const liRef = createRef<HTMLLIElement>();

    render(
      <ul>
        <Selectable ref={buttonRef} selected={false} tabIndex={-1} variant="card">
          Negative Tab Button
        </Selectable>
        <Selectable as="div" onClick={onDivClick} ref={divRef} selected={false} variant="choice">
          Click Only Div
        </Selectable>
        <Selectable as="li" onSelect={() => {}} ref={liRef} selected={false} tabIndex={-1} variant="block">
          List Item
        </Selectable>
      </ul>
    );

    const btn = screen.getByRole("button", { name: "Negative Tab Button" });
    expect(btn).toHaveAttribute("tabindex", "-1");
    expect(buttonRef.current).toBe(btn);

    const divBtn = screen.getByRole("button", { name: "Click Only Div" });
    expect(divRef.current).toBe(divBtn);
    expect(divBtn).toHaveAttribute("tabindex", "0");
    expect(liRef.current).toHaveAttribute("tabindex", "-1");

    divBtn.focus();
    await user.keyboard("{Enter}");
    expect(onDivClick).toHaveBeenCalledTimes(1);

    await user.keyboard(" ");
    expect(onDivClick).toHaveBeenCalledTimes(2);
  });

  it("does not trigger parent non-button Selectable onClick when typing Space or Enter inside a nested textarea", async () => {
    const user = userEvent.setup();
    const onCardClick = vi.fn();

    render(
      <Selectable as="div" onClick={onCardClick} selected={false} variant="card">
        <textarea aria-label="Nested editor" />
      </Selectable>
    );

    const textarea = screen.getByLabelText("Nested editor");
    textarea.focus();

    await user.type(textarea, "hello world{Enter}line 2", { skipClick: true });
    expect(textarea).toHaveValue("hello world\nline 2");
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it("does not invoke parent non-button Selectable onClick when clicking or activating a nested button, while direct card activation still works", async () => {
    const user = userEvent.setup();
    const parentClick = vi.fn();
    const childClick = vi.fn();

    render(
      <Selectable as="div" data-testid="card-root" onClick={parentClick} selected={false} variant="card">
        <span>Card label</span>
        <button onClick={childClick} type="button">
          Nested Action
        </button>
      </Selectable>
    );

    const childBtn = screen.getByRole("button", { name: "Nested Action" });
    await user.click(childBtn);
    childBtn.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");

    expect(childClick).toHaveBeenCalledTimes(3);
    expect(parentClick).not.toHaveBeenCalled();

    const card = screen.getByTestId("card-root");
    await user.click(screen.getByText("Card label"));
    card.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(parentClick).toHaveBeenCalledTimes(3);
  });
});
