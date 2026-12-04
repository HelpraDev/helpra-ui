import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense, createRef, startTransition, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  ActionChip,
  ActionMenu,
  Breadcrumbs,
  Button,
  Checkbox,
  ChoiceList,
  FilterChip,
  FloatingBar,
  FloatingBarDivider,
  FloatingPill,
  IconButton,
  Notice,
  SegmentedControl,
  SettingRow,
  Switch,
  Toast,
  ToastRegion,
  WindowBar,
  WindowBarTitleMenu,
  chipShapes,
  chipSizes,
  choiceListAppearances,
  choiceListModes,
  floatingBarElevations,
  floatingBarOrientations,
  floatingBarSurfaces,
  iconButtonSizes,
  iconButtonVariants,
  noticeTones,
  segmentedControlSizes,
  toastTones
} from "../src/index.js";

function createHostileStyle<T>(): T {
  return {
    all: "unset",
    background: "red",
    backgroundColor: "#ff00ff",
    border: "2px solid blue",
    borderRadius: "0px",
    boxShadow: "none",
    color: "green",
    marginTop: "6px",
    width: "160px",
    "--shadow-lift": "none",
    "--helpra-chip-bg": "transparent",
    paddingLeft: "10px;box-shadow:none"
  } as unknown as T;
}

function createToctouStyle() {
  let reads = 0;
  const style: Record<string, unknown> = {};
  Object.defineProperty(style, "width", {
    enumerable: true,
    get() {
      reads += 1;
      return reads === 1 ? "140px" : "140px;box-shadow:none";
    }
  });
  return { getReads: () => reads, style };
}

describe("Wave 2 Poka-Yoke Primitives", () => {
  it("supports native Checkbox states (controlled, uncontrolled, indeterminate, disabled, standalone) and TOCTOU style sanitization", async () => {
    const user = userEvent.setup();
    const ref = createRef<HTMLInputElement>();
    const onChange = vi.fn();
    const { getReads, style: toctouStyle } = createToctouStyle();

    const ssrHtml = renderToStaticMarkup(
      <Checkbox
        defaultChecked
        indeterminate
        label="Select all"
        style={toctouStyle as Parameters<typeof Checkbox>[0]["style"]}
      />
    );
    expect(getReads()).toBe(1);
    expect(ssrHtml).toContain('type="checkbox"');
    expect(ssrHtml).toContain('aria-checked="mixed"');
    expect(ssrHtml).toContain('data-indeterminate="true"');
    expect(ssrHtml).toContain('style="width:140px"');
    expect(ssrHtml).not.toContain("box-shadow");

    function Harness() {
      const [checked, setChecked] = useState(false);
      return (
        <div>
          <Checkbox
            checked={checked}
            description="Notify on status updates"
            id="cb-notify"
            label="Email alerts"
            name="alerts"
            onChange={(e) => {
              setChecked(e.target.checked);
              onChange(e.target.checked);
            }}
            ref={ref}
            style={createHostileStyle() as Parameters<typeof Checkbox>[0]["style"]}
            value="yes"
          />
          <Checkbox aria-label="Standalone check" indeterminate />
          <Checkbox defaultChecked disabled label="Locked option" />
        </div>
      );
    }

    const { container } = render(<Harness />);
    const mainCb = screen.getByRole("checkbox", { name: "Email alerts" }) as HTMLInputElement;
    expect(ref.current).toBe(mainCb);
    expect(mainCb.name).toBe("alerts");
    expect(mainCb.value).toBe("yes");
    expect(mainCb).toHaveAttribute("aria-describedby", "cb-notify-description");
    expect(mainCb.checked).toBe(false);

    const wrapper = mainCb.closest(".helpra-checkbox") as HTMLElement;
    expect(wrapper.style.boxShadow).toBe("");
    expect(wrapper.style.background).toBe("");
    expect(wrapper.style.width).toBe("160px");
    expect(wrapper.style.marginTop).toBe("6px");

    mainCb.focus();
    await user.keyboard(" ");
    expect(mainCb.checked).toBe(true);
    expect(onChange).toHaveBeenCalledWith(true);

    const standalone = screen.getByRole("checkbox", { name: "Standalone check" }) as HTMLInputElement;
    expect(standalone.indeterminate).toBe(true);
    expect(standalone).toHaveAttribute("aria-checked", "mixed");
    expect(standalone.closest("label")).toBeNull();
    expect(container.querySelector(".helpra-checkbox--standalone")).not.toBeNull();

    const locked = screen.getByRole("checkbox", { name: "Locked option" }) as HTMLInputElement;
    expect(locked).toBeDisabled();
    expect(locked.checked).toBe(true);
  });

  it("navigates SegmentedControl via ArrowLeft/ArrowRight/Home/End skipping disabled options and sanitizes style", async () => {
    expect(segmentedControlSizes).toEqual(["sm", "md"]);
    const user = userEvent.setup();
    const { getReads, style: toctouStyle } = createToctouStyle();

    const ssrHtml = renderToStaticMarkup(
      <SegmentedControl
        aria-label="View"
        onChange={() => {}}
        options={[
          { label: "List", value: "list" },
          { label: "Board", value: "board" }
        ]}
        size={"xl" as unknown as "md"}
        style={toctouStyle as Parameters<typeof SegmentedControl>[0]["style"]}
        value="list"
      />
    );
    expect(getReads()).toBe(1);
    expect(ssrHtml).toContain('role="radiogroup"');
    expect(ssrHtml).toContain("helpra-segmented--md");
    expect(ssrHtml).toContain('style="width:140px"');
    expect(ssrHtml).not.toContain("box-shadow");

    function Harness() {
      const [val, setVal] = useState("all");
      return (
        <SegmentedControl
          aria-label="Ticket filter"
          onChange={setVal}
          options={[
            { count: 12, label: "All", value: "all" },
            { disabled: true, label: "Archived", value: "archived" },
            { count: 4, icon: <span data-testid="seg-ico">*</span>, label: "Open", value: "open" },
            { label: "Closed", value: "closed" }
          ]}
          size="sm"
          style={createHostileStyle() as Parameters<typeof SegmentedControl>[0]["style"]}
          value={val}
        />
      );
    }

    render(<Harness />);
    const group = screen.getByRole("radiogroup", { name: "Ticket filter" });
    expect(group).toHaveClass("helpra-segmented--sm");
    expect(group.style.boxShadow).toBe("");
    expect(group.style.width).toBe("160px");
    expect(screen.getByTestId("seg-ico")).toBeInTheDocument();

    const allRadio = screen.getByRole("radio", { name: /All/ });
    const archivedRadio = screen.getByRole("radio", { name: /Archived/ });
    const openRadio = screen.getByRole("radio", { name: /Open/ });
    const closedRadio = screen.getByRole("radio", { name: /Closed/ });

    expect(allRadio).toHaveAttribute("aria-checked", "true");
    expect(allRadio).toHaveAttribute("tabindex", "0");
    expect(archivedRadio).toBeDisabled();
    expect(openRadio).toHaveAttribute("tabindex", "-1");

    allRadio.focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(openRadio);
    expect(openRadio).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{End}");
    expect(document.activeElement).toBe(closedRadio);
    expect(closedRadio).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(allRadio);
    expect(allRadio).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(closedRadio);

    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(allRadio);
  });

  it("renders FloatingBar, FloatingPill, and FloatingBarDivider with strict enums and TOCTOU style sanitization", () => {
    expect(floatingBarSurfaces).toEqual(["panel", "panel-strong", "float"]);
    expect(floatingBarElevations).toEqual(["lift", "overlay", "fab"]);
    expect(floatingBarOrientations).toEqual(["horizontal", "vertical"]);

    const { getReads, style: toctouStyle } = createToctouStyle();
    const ssrHtml = renderToStaticMarkup(
      <FloatingPill
        elevation={"float" as unknown as "overlay"}
        orientation="vertical"
        style={toctouStyle as Parameters<typeof FloatingPill>[0]["style"]}
        surface={"custom" as unknown as "panel-strong"}
      >
        <span>Zoom 100%</span>
        <FloatingBarDivider orientation="horizontal" />
      </FloatingPill>
    );
    expect(getReads()).toBe(1);
    expect(ssrHtml).toContain("helpra-floating-pill");
    expect(ssrHtml).toContain("helpra-floating-bar--panel-strong");
    expect(ssrHtml).toContain("helpra-floating-bar--overlay");
    expect(ssrHtml).toContain("helpra-floating-bar--vertical");
    expect(ssrHtml).toContain('role="separator"');
    expect(ssrHtml).toContain('style="width:140px"');
    expect(ssrHtml).not.toContain("box-shadow");

    const { container } = render(
      <FloatingBar
        aria-label="Canvas actions"
        elevation="lift"
        role="toolbar"
        style={createHostileStyle() as Parameters<typeof FloatingBar>[0]["style"]}
        surface="panel"
      >
        <Button size="sm" variant="ghost">Undo</Button>
        <FloatingBarDivider />
        <Button size="sm" variant="ghost">Redo</Button>
      </FloatingBar>
    );
    const bar = screen.getByRole("toolbar", { name: "Canvas actions" });
    expect(bar).toHaveClass("helpra-floating-bar--panel", "helpra-floating-bar--lift", "helpra-floating-bar--horizontal");
    expect(bar).toHaveAttribute("aria-orientation", "horizontal");
    expect(bar.style.boxShadow).toBe("");
    expect(bar.style.border).toBe("");
    expect(bar.style.width).toBe("160px");
    expect(container.querySelector(".helpra-floating-bar__divider")).not.toBeNull();
  });

  it("supports all 5 semantic tones on Notice and Toast/ToastRegion with proper live-region roles", async () => {
    expect(noticeTones).toEqual(["neutral", "info", "success", "warning", "danger"]);
    expect(toastTones).toEqual(["neutral", "info", "success", "warning", "danger"]);

    const user = userEvent.setup();
    const onDismiss = vi.fn();

    render(
      <div>
        {noticeTones.map((tone) => (
          <Notice key={tone} title={`Notice ${tone}`} tone={tone}>
            Body for {tone}
          </Notice>
        ))}
        <ToastRegion label="System notifications" position="top-end">
          {toastTones.map((tone) => (
            <Toast
              action={tone === "info" ? <button type="button">Undo</button> : undefined}
              description={`Details ${tone}`}
              key={tone}
              onDismiss={tone === "danger" ? onDismiss : undefined}
              style={createHostileStyle() as Parameters<typeof Toast>[0]["style"]}
              title={`Toast ${tone}`}
              tone={tone}
            />
          ))}
        </ToastRegion>
      </div>
    );

    for (const tone of noticeTones) {
      const notice = screen.getByText(`Notice ${tone}`).closest(".helpra-notice");
      expect(notice).toHaveAttribute("data-tone", tone);
      expect(notice).toHaveAttribute("role", tone === "danger" ? "alert" : "status");
    }

    const region = screen.getByRole("region", { name: "System notifications" });
    expect(region).toHaveClass("helpra-toast-region--top-end");

    for (const tone of toastTones) {
      const toast = screen.getByText(`Toast ${tone}`).closest(".helpra-toast") as HTMLElement;
      expect(toast).toHaveAttribute("data-tone", tone);
      const isAlert = tone === "danger" || tone === "warning";
      expect(toast).toHaveAttribute("role", isAlert ? "alert" : "status");
      expect(toast).toHaveAttribute("aria-live", isAlert ? "assertive" : "polite");
      expect(toast.style.boxShadow).toBe("");
      expect(toast.style.background).toBe("");
    }

    await user.click(screen.getByRole("button", { name: "Закрыть окно" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("enforces mandatory aria-label on IconButton, strict variants/sizes, pressed state, and TOCTOU style sanitization", async () => {
    expect(iconButtonVariants).toEqual(["ghost", "secondary", "danger"]);
    expect(iconButtonSizes).toEqual(["sm", "md"]);

    // Compile-time check: omitting aria-label MUST be a TypeScript error.
    // @ts-expect-error IconButton requires aria-label
    const missingLabelCheck: ReactNode = <IconButton icon={<span>x</span>} />;
    expect(missingLabelCheck).toBeDefined();

    const user = userEvent.setup();
    const onClick = vi.fn();
    const { getReads, style: toctouStyle } = createToctouStyle();

    const ssrHtml = renderToStaticMarkup(
      <IconButton
        aria-label="Pin item"
        icon={<span>*</span>}
        pressed
        size="sm"
        style={toctouStyle as Parameters<typeof IconButton>[0]["style"]}
        variant="secondary"
      />
    );
    expect(getReads()).toBe(1);
    expect(ssrHtml).toContain('aria-label="Pin item"');
    expect(ssrHtml).toContain('aria-pressed="true"');
    expect(ssrHtml).toContain("helpra-icon-button--secondary");
    expect(ssrHtml).toContain("helpra-icon-button--sm");
    expect(ssrHtml).toContain('style="width:140px"');
    expect(ssrHtml).not.toContain("box-shadow");

    render(
      <div>
        <IconButton aria-label="Toggle bold" icon={<span>B</span>} onClick={onClick} pressed variant="ghost" />
        <IconButton
          aria-label="Delete item"
          icon={<span>D</span>}
          style={createHostileStyle() as Parameters<typeof IconButton>[0]["style"]}
          variant="danger"
        />
        <IconButton aria-label="Disabled icon" disabled icon={<span>X</span>} variant="secondary" />
      </div>
    );

    const ghostBtn = screen.getByRole("button", { name: "Toggle bold" });
    expect(ghostBtn).toHaveClass("helpra-icon-button--ghost", "helpra-icon-button--md", "is-pressed");
    expect(ghostBtn).toHaveAttribute("aria-pressed", "true");
    await user.click(ghostBtn);
    expect(onClick).toHaveBeenCalledTimes(1);

    const dangerBtn = screen.getByRole("button", { name: "Delete item" });
    expect(dangerBtn).toHaveClass("helpra-icon-button--danger");
    expect(dangerBtn.style.background).toBe("");
    expect(dangerBtn.style.boxShadow).toBe("");

    expect(screen.getByRole("button", { name: "Disabled icon" })).toBeDisabled();
  });

  it("renders FilterChip and ActionChip as <button type='button'> with strict enums and TOCTOU style sanitization", async () => {
    expect(chipSizes).toEqual(["sm", "md"]);
    expect(chipShapes).toEqual(["pill", "rounded"]);

    const user = userEvent.setup();
    const onFilter = vi.fn();
    const onAction = vi.fn();
    const { getReads, style: toctouStyle } = createToctouStyle();

    const ssrHtml = renderToStaticMarkup(
      <FilterChip
        count={7}
        selected
        shape="rounded"
        size="sm"
        style={toctouStyle as Parameters<typeof FilterChip>[0]["style"]}
      >
        Priority
      </FilterChip>
    );
    expect(getReads()).toBe(1);
    expect(ssrHtml).toContain('type="button"');
    expect(ssrHtml).toContain('aria-pressed="true"');
    expect(ssrHtml).toContain("helpra-chip--sm");
    expect(ssrHtml).toContain("helpra-chip--rounded");
    expect(ssrHtml).toContain('style="width:140px"');
    expect(ssrHtml).not.toContain("box-shadow");

    render(
      <div>
        <FilterChip
          count={3}
          leadingIcon={<span data-testid="chip-ico">#</span>}
          onClick={onFilter}
          selected={false}
          style={createHostileStyle() as Parameters<typeof FilterChip>[0]["style"]}
        >
          Open
        </FilterChip>
        <ActionChip onClick={onAction} shape="pill" size="md">
          Summarize
        </ActionChip>
      </div>
    );

    const filterBtn = screen.getByRole("button", { name: /Open/ });
    expect(filterBtn).toHaveAttribute("type", "button");
    expect(filterBtn).toHaveAttribute("aria-pressed", "false");
    expect(filterBtn).toHaveClass("helpra-chip", "helpra-filter-chip", "helpra-chip--pill", "helpra-chip--md");
    expect(filterBtn.style.boxShadow).toBe("");
    expect(filterBtn.style.background).toBe("");
    expect(screen.getByTestId("chip-ico")).toBeInTheDocument();
    await user.click(filterBtn);
    expect(onFilter).toHaveBeenCalledTimes(1);

    const actionBtn = screen.getByRole("button", { name: "Summarize" });
    expect(actionBtn).toHaveAttribute("type", "button");
    expect(actionBtn).not.toHaveAttribute("aria-pressed");
    await user.click(actionBtn);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("supports ChoiceList single/multiple modes in hairline and cards appearances plus SettingRow", async () => {
    expect(choiceListModes).toEqual(["single", "multiple"]);
    expect(choiceListAppearances).toEqual(["hairline", "cards"]);

    const user = userEvent.setup();
    const items = [
      { description: "Balanced latency", id: "std", title: "Standard" },
      { disabled: true, id: "legacy", title: "Legacy" },
      { description: "Maximum throughput", id: "fast", title: "Fast" }
    ];

    function Harness() {
      const [singleVal, setSingleVal] = useState("std");
      const [multiVal, setMultiVal] = useState<readonly string[]>(["std"]);
      const [enabled, setEnabled] = useState(true);
      return (
        <div>
          <ChoiceList
            appearance="hairline"
            aria-label="Delivery mode"
            items={items}
            mode="single"
            onChange={setSingleVal}
            value={singleVal}
          />
          <ChoiceList
            appearance="cards"
            aria-label="Enabled channels"
            items={items}
            mode="multiple"
            onChange={setMultiVal}
            style={createHostileStyle() as Parameters<typeof ChoiceList>[0]["style"]}
            value={multiVal}
          />
          <SettingRow
            control={<Switch aria-label="Auto sync" checked={enabled} onCheckedChange={setEnabled} />}
            description="Sync workspace items automatically"
            divider
            title="Auto sync"
          />
          <SettingRow
            control={<Button size="sm" variant="secondary">Export</Button>}
            divider={false}
            title="Export data"
          />
        </div>
      );
    }

    const { container } = render(<Harness />);
    const radioGroup = screen.getByRole("radiogroup", { name: "Delivery mode" });
    expect(radioGroup).toHaveClass("helpra-choice-list--hairline");
    expect(radioGroup.querySelectorAll(".helpra-radio-dot")).toHaveLength(3);
    expect(radioGroup.querySelectorAll('[role="switch"]')).toHaveLength(0);

    const stdRadio = screen.getByRole("radio", { name: /Standard/ });
    const fastRadio = screen.getByRole("radio", { name: /Fast/ });
    expect(stdRadio).toHaveAttribute("aria-checked", "true");
    stdRadio.focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(fastRadio);
    expect(fastRadio).toHaveAttribute("aria-checked", "true");
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(stdRadio);

    const multiGroup = screen.getByRole("group", { name: "Enabled channels" });
    expect(multiGroup).toHaveClass("helpra-choice-list--cards");
    expect(multiGroup.querySelectorAll(".helpra-choice-card")).toHaveLength(3);
    expect(multiGroup.querySelectorAll(".helpra-radio-dot")).toHaveLength(0);
    expect(multiGroup.style.boxShadow).toBe("");

    const switches = multiGroup.querySelectorAll<HTMLButtonElement>('[role="switch"]');
    expect(switches).toHaveLength(3);
    expect(switches[0]).toHaveAttribute("aria-checked", "true");
    expect(switches[1]).toBeDisabled();
    expect(switches[2]).toHaveAttribute("aria-checked", "false");

    await user.click(switches[2]!);
    expect(switches[2]).toHaveAttribute("aria-checked", "true");

    const settingRows = container.querySelectorAll(".helpra-setting-row");
    expect(settingRows).toHaveLength(2);
    expect(settingRows[0]).toHaveClass("helpra-setting-row--divider");
    expect(settingRows[1]).not.toHaveClass("helpra-setting-row--divider");
  });

  it("renders Breadcrumbs with ChevronRight separators, sanitized hrefs, click actions, and aria-current='page'", async () => {
    const user = userEvent.setup();
    const onSectionClick = vi.fn();

    const { container } = render(
      <Breadcrumbs
        items={[
          { href: "/workspace", id: "ws", label: "Workspace" },
          { id: "sec", label: "Settings", onClick: onSectionClick },
          { href: "javascript:alert(1)", id: "unsafe", label: "Unsafe" },
          { id: "curr", label: "API Keys" }
        ]}
        label="Page path"
      />
    );

    const nav = screen.getByRole("navigation", { name: "Page path" });
    expect(nav.querySelector("ol.helpra-breadcrumbs")).not.toBeNull();
    expect(container.querySelectorAll(".helpra-breadcrumbs__sep")).toHaveLength(3);

    const link = screen.getByRole("link", { name: "Workspace" });
    expect(link).toHaveAttribute("href", "/workspace");

    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(onSectionClick).toHaveBeenCalledTimes(1);

    const unsafeText = screen.getByText("Unsafe");
    expect(unsafeText.closest("a")).toBeNull();

    const current = screen.getByText("API Keys");
    expect(current).toHaveAttribute("aria-current", "page");
  });

  it("renders shadowless WindowBarTitleMenu atop ActionMenu with grouped sections and full keyboard navigation", async () => {
    const user = userEvent.setup();
    const onSelectBoard = vi.fn();

    render(
      <WindowBar
        title="Projects"
        titleControl={
          <WindowBarTitleMenu
            align="start"
            count={18}
            icon="projects"
            label="Projects"
            sections={[
              {
                id: "views",
                label: "Views",
                items: [
                  { checked: true, id: "all", label: "All projects", onSelect: () => {} },
                  { disabled: true, id: "archived", label: "Archived", onSelect: () => {} },
                  { id: "board", label: "Board", onSelect: onSelectBoard }
                ]
              },
              {
                id: "actions",
                label: "Actions",
                items: [{ id: "new", label: "New project", onSelect: () => {} }]
              }
            ]}
          />
        }
      />
    );

    const trigger = screen.getByRole("button", { name: /Projects/ });
    expect(trigger).toHaveClass("helpra-window-title-menu__trigger");
    expect(trigger).not.toHaveClass("helpra-action-menu__trigger--select");
    expect(trigger.querySelector(".helpra-window-title-menu__icon")).not.toBeNull();
    expect(trigger.querySelector(".helpra-window-bar__count")).toHaveTextContent("18");

    trigger.focus();
    await user.keyboard("{ArrowDown}");
    const menu = screen.getByRole("menu", { name: "Projects" });
    expect(menu).toHaveClass("helpra-window-title-menu__popup");
    expect(screen.getByText("Views")).toBeInTheDocument();
    expect(screen.getByText("Actions")).toBeInTheDocument();

    const allItem = screen.getByRole("menuitemradio", { name: "All projects" });
    const boardItem = screen.getByRole("menuitem", { name: "Board" });
    const newItem = screen.getByRole("menuitem", { name: "New project" });
    await waitFor(() => expect(document.activeElement).toBe(allItem));

    // Skips disabled "Archived"
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(boardItem);

    // End jumps across section to last enabled item
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(newItem);

    // Home jumps back to first enabled item
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(allItem);

    // Escape closes menu and returns focus to trigger
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);

    // Tab closes an open menu
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(screen.getByRole("menu")).toBeInTheDocument());
    await user.keyboard("{Tab}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    // Selecting an item calls onSelect and closes menu
    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Board" }));
    expect(onSelectBoard).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("keeps Checkbox indeterminate synchronized after Space when onChange updates only checked, and supports clearing indeterminate", async () => {
    const user = userEvent.setup();

    function IndeterminateHarness() {
      const [checked, setChecked] = useState(false);
      const [indeterminate, setIndeterminate] = useState(true);
      return (
        <div>
          <Checkbox
            checked={checked}
            indeterminate={indeterminate}
            label="Partial group"
            onChange={(event) => setChecked(event.target.checked)}
          />
          <button onClick={() => setIndeterminate(false)} type="button">
            Clear mixed
          </button>
        </div>
      );
    }

    render(<IndeterminateHarness />);
    const cb = screen.getByRole("checkbox", { name: "Partial group" }) as HTMLInputElement;
    const root = cb.closest(".helpra-checkbox") as HTMLElement;
    expect(cb.indeterminate).toBe(true);
    expect(cb.checked).toBe(false);
    expect(cb).toHaveAttribute("aria-checked", "mixed");
    expect(root).toHaveAttribute("data-indeterminate", "true");

    cb.focus();
    await user.keyboard(" ");
    expect(cb.checked).toBe(true);
    expect(cb.indeterminate).toBe(true);
    expect(cb).toHaveAttribute("aria-checked", "mixed");
    expect(root).toHaveAttribute("data-indeterminate", "true");

    await user.click(screen.getByRole("button", { name: "Clear mixed" }));
    expect(cb.indeterminate).toBe(false);
    expect(cb).not.toHaveAttribute("aria-checked", "mixed");
    expect(root).not.toHaveAttribute("data-indeterminate");
  });

  it("preserves fallback accessible name on decorative ActionMenu triggers without breaking WindowBarTitleMenu", () => {
    render(
      <div>
        <ActionMenu
          items={[{ checked: true, id: "all", label: "All", onSelect: () => {} }]}
          trigger={<span aria-hidden="true">*</span>}
        />
        <WindowBarTitleMenu
          count={5}
          label="Inbox"
          sections={[{ items: [{ id: "open", label: "Open", onSelect: () => {} }] }]}
        />
      </div>
    );

    const decorativeMenuBtn = screen.getByRole("button", { name: "Открыть меню" });
    expect(decorativeMenuBtn).toHaveClass("helpra-action-menu__trigger--select");
    expect(decorativeMenuBtn).toHaveAttribute("title", "Открыть меню");

    const titleBtn = screen.getByRole("button", { name: /Inbox/ });
    expect(titleBtn).toHaveAttribute("title", "Inbox");
  });

  it("wires ActionChip aria-pressed conditionally and syncs FloatingBarDivider orientation via context and explicit override", () => {
    const { container } = render(
      <div>
        <ActionChip>Plain action</ActionChip>
        <ActionChip selected>Selected action</ActionChip>
        <ActionChip selected={false}>Unselected toggle action</ActionChip>
        <ActionChip aria-pressed="mixed" selected>
          Explicit pressed
        </ActionChip>

        <FloatingBar data-testid="hbar" orientation="horizontal">
          <FloatingBarDivider data-testid="div-h-default" />
          <FloatingBarDivider data-testid="div-h-override" orientation="horizontal" />
        </FloatingBar>
        <FloatingBar data-testid="vbar" orientation="vertical">
          <FloatingBarDivider data-testid="div-v-default" />
          <FloatingBarDivider data-testid="div-v-override" orientation="vertical" />
        </FloatingBar>
      </div>
    );

    expect(screen.getByRole("button", { name: "Plain action" })).not.toHaveAttribute("aria-pressed");
    expect(screen.getByRole("button", { name: "Selected action" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Unselected toggle action" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Explicit pressed" })).toHaveAttribute("aria-pressed", "mixed");

    const divHDefault = screen.getByTestId("div-h-default");
    expect(divHDefault).toHaveAttribute("aria-orientation", "vertical");
    expect(divHDefault).toHaveAttribute("data-orientation", "vertical");
    expect(divHDefault).toHaveClass("helpra-floating-bar__divider--vertical");

    const divHOverride = screen.getByTestId("div-h-override");
    expect(divHOverride).toHaveAttribute("aria-orientation", "horizontal");
    expect(divHOverride).toHaveAttribute("data-orientation", "horizontal");
    expect(divHOverride).toHaveClass("helpra-floating-bar__divider--horizontal");

    const divVDefault = screen.getByTestId("div-v-default");
    expect(divVDefault).toHaveAttribute("aria-orientation", "horizontal");
    expect(divVDefault).toHaveAttribute("data-orientation", "horizontal");
    expect(divVDefault).toHaveClass("helpra-floating-bar__divider--horizontal");

    const divVOverride = screen.getByTestId("div-v-override");
    expect(divVOverride).toHaveAttribute("aria-orientation", "vertical");
    expect(divVOverride).toHaveAttribute("data-orientation", "vertical");
    expect(divVOverride).toHaveClass("helpra-floating-bar__divider--vertical");
    expect(container.querySelectorAll('[role="separator"]')).toHaveLength(4);
  });

  it("handles synchronous flushSync clearing and ignores uncommitted Suspense transitions for Checkbox indeterminate, while enforcing FilterChip selected->aria-pressed", async () => {
    const user = userEvent.setup();
    const neverResolving = new Promise<void>(() => {});

    function SuspendWhen({ when }: { readonly when: boolean }) {
      if (when) throw neverResolving;
      return null;
    }

    function FlushSyncCheckboxHarness() {
      const [checked, setChecked] = useState(false);
      const [indeterminate, setIndeterminate] = useState(true);
      return (
        <Checkbox
          checked={checked}
          indeterminate={indeterminate}
          label="FlushSync mixed"
          onChange={(event) => {
            flushSync(() => {
              setChecked(event.target.checked);
              setIndeterminate(false);
            });
          }}
        />
      );
    }

    function SuspendedTransitionCheckboxHarness() {
      const [checked, setChecked] = useState(false);
      const [indeterminate, setIndeterminate] = useState(true);
      const [suspending, setSuspending] = useState(false);
      return (
        <div>
          <Checkbox
            checked={checked}
            indeterminate={indeterminate}
            label="Suspended mixed"
            onChange={(event) => setChecked(event.target.checked)}
          />
          <Suspense fallback={<span>Loading</span>}>
            <SuspendWhen when={suspending} />
          </Suspense>
          <button
            onClick={() => {
              startTransition(() => {
                setIndeterminate(false);
                setSuspending(true);
              });
            }}
            type="button"
          >
            Trigger suspended transition
          </button>
        </div>
      );
    }

    render(
      <div>
        <FlushSyncCheckboxHarness />
        <SuspendedTransitionCheckboxHarness />
        <FilterChip {...({ "aria-pressed": false } as Record<string, unknown>)} selected>
          Forced true
        </FilterChip>
        <FilterChip {...({ "aria-pressed": true } as Record<string, unknown>)} selected={false}>
          Forced false
        </FilterChip>
      </div>
    );

    const cb = screen.getByRole("checkbox", { name: "FlushSync mixed" }) as HTMLInputElement;
    const root = cb.closest(".helpra-checkbox") as HTMLElement;
    expect(cb.indeterminate).toBe(true);
    expect(root).toHaveAttribute("data-indeterminate", "true");

    cb.focus();
    await user.keyboard(" ");
    expect(cb.checked).toBe(true);
    expect(cb.indeterminate).toBe(false);
    expect(cb).not.toHaveAttribute("aria-checked", "mixed");
    expect(root).not.toHaveAttribute("data-indeterminate");

    // Trigger an uncommitted Suspense transition attempting to clear indeterminate -> Space must keep committed indeterminate=true
    const suspCb = screen.getByRole("checkbox", { name: "Suspended mixed" }) as HTMLInputElement;
    const suspRoot = suspCb.closest(".helpra-checkbox") as HTMLElement;
    await user.click(screen.getByRole("button", { name: "Trigger suspended transition" }));
    expect(suspCb.indeterminate).toBe(true);
    expect(suspCb).toHaveAttribute("aria-checked", "mixed");
    expect(suspRoot).toHaveAttribute("data-indeterminate", "true");

    suspCb.focus();
    await user.keyboard(" ");
    expect(suspCb.checked).toBe(true);
    expect(suspCb.indeterminate).toBe(true);
    expect(suspCb).toHaveAttribute("aria-checked", "mixed");
    expect(suspRoot).toHaveAttribute("data-indeterminate", "true");

    const forcedTrue = screen.getByRole("button", { name: "Forced true" });
    expect(forcedTrue).toHaveAttribute("aria-pressed", "true");
    expect(forcedTrue).toHaveClass("is-selected");

    const forcedFalse = screen.getByRole("button", { name: "Forced false" });
    expect(forcedFalse).toHaveAttribute("aria-pressed", "false");
    expect(forcedFalse).not.toHaveClass("is-selected");
  });
});
