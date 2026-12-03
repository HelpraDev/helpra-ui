import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  AppShell,
  ChatMessage,
  ChatThreadDate,
  CompactRailControls,
  Composer,
  ComposerInput,
  ComposerSendButton,
  ComposerShell,
  createMemorySidebarStorage,
  DiffCard,
  DiffLine,
  EntityAttachmentCard,
  FileAttachmentCard,
  HelpraLogo,
  HelpraMascot,
  HelpraMascotAvatar,
  HelpraThinking,
  JumpToLatestButton,
  MessageContextRef,
  MessageReactions,
  MobileStack,
  ObjectHeaderTools,
  ObjectInfoPanel,
  PanelResizeHandle,
  ProfileAvatar,
  ScrollArea,
  ShellNavIconGraphic,
  useObjectInfoPanel,
  usePanelResizer,
  Window,
  WindowBar,
  WindowBarCount,
  WindowBarCrumb,
  WindowBarSliceMenu,
  WindowBarTool,
  WorkspaceRailHeader,
  avatarInitialsFor
} from "../src/workspace";

describe("Tier 2 Workspace Components", () => {
  it("renders AppShell with injected storage adapter and persists sidebar collapse state", async () => {
    const user = userEvent.setup();
    const storage = createMemorySidebarStorage({ "sidebar.width": "260" });
    const onNavItemSelect = vi.fn();
    const onThemeToggle = vi.fn();

    render(
      <AppShell
        activeItemId="notes"
        navItems={[
          { icon: "home", id: "home", label: "Home" },
          { badge: 3, icon: "notes", id: "notes", label: "Notes" }
        ]}
        onNavItemSelect={onNavItemSelect}
        onThemeToggle={onThemeToggle}
        profileCaption="Owner"
        profileName="Anna Ivanova"
        sidebarStorage={storage}
        title="Notes"
      >
        <div>Stage body</div>
      </AppShell>
    );

    expect(screen.getByText("Stage body")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notes: 3" })).toHaveAttribute("aria-current", "page");

    await user.click(screen.getByRole("button", { name: "Home" }));
    expect(onNavItemSelect).toHaveBeenCalledWith("home");

    const collapseBtn = screen.getByRole("button", { name: "Свернуть боковую панель" });
    await user.click(collapseBtn);
    expect(storage.getItem("sidebar.collapsed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "Включить тёмную тему" }));
    expect(onThemeToggle).toHaveBeenCalledTimes(1);
  });

  it("supports keyboard resizing on PanelResizeHandle", async () => {
    const user = userEvent.setup();
    function ResizerHarness() {
      const [width, setWidth] = useState(240);
      const { isResizing, resizeProps } = usePanelResizer({
        defaultValue: 240,
        max: 360,
        min: 200,
        onChange: setWidth,
        step: 20,
        value: width
      });
      return (
        <PanelResizeHandle
          isResizing={isResizing}
          label="Resize sidebar"
          max={360}
          min={200}
          resizeProps={resizeProps}
          value={width}
        />
      );
    }

    render(<ResizerHarness />);
    const handle = screen.getByRole("separator", { name: "Resize sidebar" });
    handle.focus();
    await user.keyboard("{ArrowRight}");
    expect(handle).toHaveAttribute("aria-valuenow", "260");

    await user.keyboard("{Home}");
    expect(handle).toHaveAttribute("aria-valuenow", "200");

    fireEvent.doubleClick(handle);
    expect(handle).toHaveAttribute("aria-valuenow", "240");
  });

  it("handles Composer Enter send, Shift+Enter newline, and IME composition guard", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<Composer onSend={onSend} placeholder="Write a message" />);

    const input = screen.getByPlaceholderText("Write a message");
    await user.type(input, "Hello world");

    // Shift+Enter should NOT submit
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();

    // IME composing Enter should NOT submit
    fireEvent.keyDown(input, { isComposing: true, key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();

    // Plain Enter submits and clears uncontrolled value
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("Hello world");
    expect(input).toHaveValue("");
  });

  it("renders ChatMessage, MessageReactions, JumpToLatestButton, and MessageContextRef with always-visible .hq-ref__curve", async () => {
    const user = userEvent.setup();
    const onRefClick = vi.fn();
    const onToggleReaction = vi.fn();
    const onJump = vi.fn();

    const { container } = render(
      <ScrollArea>
        <ChatThreadDate dateTime="2026-11-26">Сегодня</ChatThreadDate>
        <ChatMessage
          author="Helpra"
          contextRef={<MessageContextRef actor="Client" inline onClick={onRefClick} state="done" title="Order #123" />}
          time="14:05"
          tone="incoming"
        >
          Updated delivery ETA.
        </ChatMessage>
        <MessageReactions items={[{ count: 2, emoji: "👍", reacted: true }]} onToggle={onToggleReaction} />
        <JumpToLatestButton count={4} onClick={onJump} />
      </ScrollArea>
    );

    // .hq-ref__curve MUST always render even when inline={true}
    const curve = container.querySelector(".hq-ref.is-inline .hq-ref__curve");
    expect(curve).not.toBeNull();

    await user.click(screen.getByText("Order #123"));
    expect(onRefClick).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "👍 (2)" }));
    expect(onToggleReaction).toHaveBeenCalledWith("👍");

    await user.click(screen.getByRole("button", { name: "К последнему: 4" }));
    expect(onJump).toHaveBeenCalledTimes(1);
  });

  it("renders FileAttachmentCard, EntityAttachmentCard, DiffCard/DiffLine, and HelpraMascot compatibility props", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const { container } = render(
      <div>
        <FileAttachmentCard meta="42 KB · Done" name="prices.csv" progress={100} status="done" />
        <EntityAttachmentCard
          kindLabel="Document"
          onRemove={onRemove}
          subtitle="Updated today"
          title="Shipping policy"
        />
        <EntityAttachmentCard denied kindLabel="Restricted" title="Access denied" />
        <DiffCard
          actions={<button type="button">Apply</button>}
          expandedContent={<div>Extra diff context</div>}
          meta="+1 -1"
          title="Delivery rates"
        >
          <DiffLine kind="removed">Old price: 500</DiffLine>
          <DiffLine kind="added">New price: 650</DiffLine>
        </DiffCard>
        <HelpraMascot flap loading label="Thinking butterfly" />
        <HelpraMascotAvatar medallion mood="thinking" size={60} />
        <HelpraThinking />
        <HelpraLogo />
        <ProfileAvatar label="Иван Петров" />
        <ShellNavIconGraphic icon="notes" />
      </div>
    );

    expect(container.querySelector(".helpra-file-card")).not.toBeNull();
    expect(screen.getByText("prices.csv")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Убрать вложение" }));
    expect(onRemove).toHaveBeenCalledTimes(1);

    expect(screen.queryByText("Extra diff context")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Развернуть" }));
    expect(screen.getByText("Extra diff context")).toBeInTheDocument();

    const mascot = screen.getByRole("img", { name: "Thinking butterfly" });
    expect(mascot).toHaveAttribute("data-mood", "thinking");
    expect(mascot).toHaveClass("helpra-mascot--flap", "helpra-mascot--loading");
    expect(avatarInitialsFor("Иван Петров", { fallback: "?" })).toBe("ИП");
  });

  it("renders Window, WindowBar, Inspector, SliceMenu, RailHeader, MobileStack, and ComposerShell", async () => {
    const user = userEvent.setup();
    const onSliceSelect = vi.fn();

    function InspectorHarness() {
      const panel = useObjectInfoPanel(false);
      return (
        <Window
          title="Catalog"
          tools={<ObjectHeaderTools infoLabel="Details" panel={panel} />}
        >
          <WindowBar
            title="Inbox"
            titleAddon={<WindowBarCount count={5} label="5 unread" />}
            titleControl={
              <WindowBarSliceMenu
                activeSliceLabel="Open"
                baseLabel="Inbox"
                menuLabel="Filter"
                onSelect={onSliceSelect}
                options={[
                  { id: "open", label: "Open" },
                  { id: "closed", label: "Closed" }
                ]}
                selectedId="open"
                triggerLabel="Inbox filter"
              />
            }
            tools={<WindowBarTool label="Refresh">R</WindowBarTool>}
          />
          <WindowBarCrumb>Order #99</WindowBarCrumb>
          <WorkspaceRailHeader count={2} title="Items" />
          <CompactRailControls onSearchChange={() => {}} searchValue="" />
          <MobileStack detail={<div>Detail</div>} list={<div>List</div>} showDetail />
          <ComposerShell toolbarEnd={<ComposerSendButton />} toolbarStart={<span>Tools</span>}>
            <ComposerInput placeholder="Draft" />
          </ComposerShell>
          <ObjectInfoPanel panel={panel} title="Object Info">
            <div>Metadata</div>
          </ObjectInfoPanel>
        </Window>
      );
    }

    render(<InspectorHarness />);
    expect(screen.queryByText("Metadata")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Details" }));
    expect(screen.getByText("Metadata")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Inbox filter: Open" }));
    expect(screen.getByRole("menu", { name: "Filter" }).parentElement).toBe(document.body);
    await user.click(screen.getByRole("menuitemradio", { name: "Closed" }));
    expect(onSliceSelect).toHaveBeenCalledWith("closed");
  });

  it("does not clear uncontrolled Composer draft on Enter when onSend is absent and enables vertical scrolling when exceeding maxHeight", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Composer placeholder="Draft without handler" />
        <ComposerInput aria-label="Bounded input" maxHeight={80} />
      </div>
    );

    const draftInput = screen.getByPlaceholderText("Draft without handler");
    await user.type(draftInput, "Keep my draft");
    fireEvent.keyDown(draftInput, { key: "Enter" });
    expect(draftInput).toHaveValue("Keep my draft");

    const bounded = screen.getByLabelText("Bounded input") as HTMLTextAreaElement;
    Object.defineProperty(bounded, "scrollHeight", { configurable: true, value: 180 });
    fireEvent.input(bounded, { target: { value: "Line 1\nLine 2\nLine 3\nLine 4\nLine 5" } });
    expect(bounded.style.height).toBe("80px");
    expect(bounded.style.overflowY).toBe("auto");
  });

  it("writes sidebar collapse state exactly once per click under React StrictMode", async () => {
    const user = userEvent.setup();
    const setItem = vi.fn();
    const store = new Map<string, string>();
    const spyStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
        setItem(key, value);
      }
    };

    render(
      <StrictMode>
        <AppShell
          activeItemId="home"
          navItems={[{ icon: "home", id: "home", label: "Home" }]}
          onNavItemSelect={() => {}}
          profileCaption="Owner"
          profileName="Alex"
          sidebarStorage={spyStorage}
          title="Home"
        >
          <div>Content</div>
        </AppShell>
      </StrictMode>
    );

    await user.click(screen.getByRole("button", { name: "Свернуть боковую панель" }));
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem).toHaveBeenCalledWith("sidebar.collapsed", "true");
  });
});
