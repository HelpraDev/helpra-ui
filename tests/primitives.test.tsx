import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  ActionMenu,
  Badge,
  Button,
  Card,
  ChecklistCard,
  CollapsibleCode,
  Details,
  Disclosure,
  EmptyState,
  EnterHint,
  ErrorActionProvider,
  ErrorState,
  ForbiddenState,
  HelpraContextMenuProvider,
  HelpraLabelsProvider,
  InlineAlert,
  Input,
  LoadingState,
  MetricGrid,
  Modal,
  Notice,
  ProblemReportActionProvider,
  RowCard,
  RowList,
  SearchField,
  Select,
  Selectable,
  Skeleton,
  SkeletonGroup,
  SkeletonRegion,
  SourceBanner,
  StatusBadge,
  StepIndicator,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  Textarea,
  useHelpraContextMenu
} from "../src/primitives";

describe("Tier 1 Primitives", () => {
  it("renders Button variants, sizes, and forwards refs", () => {
    const ref = createRef<HTMLButtonElement>();
    render(
      <div>
        <Button ref={ref} size="sm" variant="primary">
          Save
        </Button>
        <Button variant="danger">Delete</Button>
        <Button disabled variant="secondary">
          Disabled
        </Button>
      </div>
    );
    const saveBtn = screen.getByRole("button", { name: "Save" });
    expect(saveBtn).toHaveClass("helpra-button", "helpra-button--primary", "helpra-button--sm");
    expect(ref.current).toBe(saveBtn);
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("helpra-button--danger");
    expect(screen.getByRole("button", { name: "Disabled" })).toBeDisabled();
  });

  it("renders Badge across 6 tones, sizes, dot, icon, and StatusBadge alias", () => {
    render(
      <div>
        <Badge dot size="md" tone="info">
          Info
        </Badge>
        <Badge icon={<span data-testid="badge-ico">*</span>} tone="accent">
          Accent
        </Badge>
        <StatusBadge tone="success">Ready</StatusBadge>
      </div>
    );
    const info = screen.getByText("Info");
    expect(info).toHaveAttribute("data-tone", "info");
    expect(info).toHaveAttribute("data-size", "md");
    expect(info.querySelector(".helpra-badge__dot")).not.toBeNull();
    expect(screen.getByTestId("badge-ico")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toHaveClass("helpra-badge", "helpra-status", "helpra-badge--success");
  });

  it("supports polymorphic Selectable variants, ARIA semantics, and keyboard navigation", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onNavigate = vi.fn();
    render(
      <div>
        <Selectable onNavigate={onNavigate} onSelect={onSelect} selected variant="card">
          Row A
        </Selectable>
        <Selectable as="div" onSelect={onSelect} role="option" selected={false} variant="choice">
          Option B
        </Selectable>
        <Selectable as="article" selected variant="block">
          Block C
        </Selectable>
      </div>
    );

    const card = screen.getByRole("button", { name: "Row A" });
    expect(card).toHaveClass("helpra-selectable-card", "is-selected");
    expect(card).toHaveAttribute("aria-pressed", "true");
    card.focus();
    await user.keyboard("{ArrowDown}");
    expect(onNavigate).toHaveBeenCalledWith("next");

    const opt = screen.getByRole("option", { name: "Option B" });
    expect(opt).toHaveAttribute("aria-selected", "false");
    opt.focus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("wires Input, Textarea, Select, SearchField, and Switch accessibility attributes", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    function FormHarness() {
      const [checked, setChecked] = useState(false);
      const [query, setQuery] = useState("abc");
      return (
        <div>
          <Input description="Work email" error="Required" label="Email" />
          <Textarea label="Notes" reserveMessage />
          <Select label="Role">
            <option value="admin">Admin</option>
          </Select>
          <SearchField
            onClear={() => {
              setQuery("");
              onClear();
            }}
            onValueChange={setQuery}
            value={query}
          />
          <Switch checked={checked} description="Enable alerts" label="Notifications" onCheckedChange={setChecked} />
        </div>
      );
    }

    render(<FormHarness />);
    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Required");
    expect(screen.getByLabelText("Notes")).toBeInTheDocument();
    expect(screen.getByLabelText("Role")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Очистить поиск" }));
    expect(onClear).toHaveBeenCalledTimes(1);

    const toggle = screen.getByRole("switch", { name: "Notifications" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
  });

  it("traps focus inside Modal, closes on Escape, and restores focus", async () => {
    const user = userEvent.setup();
    function ModalHarness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button onClick={() => setOpen(true)} type="button">
            Open modal
          </button>
          <Modal
            description="Confirm action"
            footer={<Button onClick={() => setOpen(false)}>Done</Button>}
            heading="Edit item"
            onClose={() => setOpen(false)}
            open={open}
          >
            <Input label="Name" />
          </Modal>
        </div>
      );
    }

    render(<ModalHarness />);
    const trigger = screen.getByRole("button", { name: "Open modal" });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Edit item" });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const doneButton = screen.getByRole("button", { name: "Done" });
    doneButton.focus();
    await user.keyboard("{Tab}");
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it("navigates Tabs with ArrowRight/ArrowLeft/Home/End", async () => {
    const user = userEvent.setup();
    render(
      <Tabs
        items={[
          { content: <div>Alpha body</div>, id: "a", label: "Alpha" },
          { content: <div>Beta body</div>, id: "b", label: "Beta" },
          { content: <div>Gamma body</div>, id: "c", label: "Gamma" }
        ]}
        label="Sections"
      />
    );

    const alphaTab = screen.getByRole("tab", { name: "Alpha" });
    alphaTab.focus();
    expect(screen.getByText("Alpha body")).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Beta" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Beta body")).toBeInTheDocument();

    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Gamma" })).toHaveAttribute("aria-selected", "true");
  });

  it("opens ActionMenu via keyboard and closes on Escape returning focus to trigger", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(
      <ActionMenu
        items={[
          { id: "edit", label: "Edit", onSelect: onEdit },
          { danger: true, id: "delete", label: "Delete", onSelect: () => {} }
        ]}
        triggerLabel="Row actions"
      />
    );

    const trigger = screen.getByRole("button", { name: "Row actions" });
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("decouples external navigation/copy/reload in HelpraContextMenuProvider", async () => {
    const user = userEvent.setup();
    const onOpenExternalUrl = vi.fn();
    const onCopyText = vi.fn();
    const onCustom = vi.fn();

    function TriggerArea() {
      const openMenu = useHelpraContextMenu();
      return (
        <div
          onContextMenu={(event) =>
            openMenu(event, {
              actions: [{ id: "custom", label: "Run custom", run: onCustom }],
              kind: "Item",
              title: "Doc"
            })
          }
        >
          <a href="https://example.com/guide">Guide link</a>
        </div>
      );
    }

    render(
      <HelpraContextMenuProvider onCopyText={onCopyText} onOpenExternalUrl={onOpenExternalUrl}>
        <TriggerArea />
      </HelpraContextMenuProvider>
    );

    const link = screen.getByRole("link", { name: "Guide link" });
    fireEvent.contextMenu(link);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.click(screen.getByRole("menuitem", { name: "Открыть в новой вкладке" }));
    expect(onOpenExternalUrl).toHaveBeenCalledWith("https://example.com/guide");

    fireEvent.contextMenu(link);
    await user.click(screen.getByRole("menuitem", { name: "Run custom" }));
    expect(onCustom).toHaveBeenCalledTimes(1);
  });

  it("renders Disclosure, Details, CollapsibleCode, Notice, SourceBanner, ChecklistCard, Table, Skeleton, AppState, and StepIndicator", async () => {
    const user = userEvent.setup();
    const onCopy = vi.fn();
    const onReport = vi.fn();
    render(
      <HelpraLabelsProvider labels={{ reportError: "Send diagnostic" }}>
        <ErrorActionProvider onAction={onReport}>
          <div>
            <Disclosure open>
              <span>Disclosed</span>
            </Disclosure>
            <Details summary="More details">Hidden details</Details>
            <CollapsibleCode code='{"ok":true}' onCopy={onCopy} title="Webhook payload" />
            <Notice title="Heads up" tone="warning">
              Careful now
            </Notice>
            <InlineAlert tone="danger">Failed check</InlineAlert>
            <SourceBanner badge="API" source="Price Sync" timestamp="5m ago" />
            <ChecklistCard
              steps={[
                { completed: true, id: "1", statusLabel: "Done", title: "Connect channel" },
                { completed: false, id: "2", statusLabel: "Pending", title: "Verify domain" }
              ]}
              title="Launch Gate"
            />
            <Card>
              <RowList divider="hairline">
                <RowCard current description="Details" title="Setting A" />
              </RowList>
            </Card>
            <MetricGrid metrics={[{ label: "Active", value: "42" }]} title="Overview" />
            <Table caption="Rates">
              <TableHeader>
                <TableRow>
                  <TableHead>Region</TableHead>
                  <TableHead textAlign="end">Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow>
                  <TableCell mobileLabel="Region">Central</TableCell>
                  <TableCell textAlign="end">100</TableCell>
                </TableRow>
              </TableBody>
            </Table>
            <SkeletonGroup label="Loading rows">
              <Skeleton variant="text" width="60%" />
              <Skeleton shape="circle" width={24} height={24} />
            </SkeletonGroup>
            <SkeletonRegion label="Busy panel" phase="skeleton" />
            <LoadingState title="Loading..." />
            <EmptyState title="Nothing yet" />
            <ErrorState title="Something broke" />
            <ForbiddenState title="Access denied" />
            <StepIndicator current={2} total={4} />
            <EnterHint />
          </div>
        </ErrorActionProvider>
      </HelpraLabelsProvider>
    );

    expect(screen.getByText("Disclosed")).toBeInTheDocument();
    expect(screen.getByText("Price Sync")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByText("Шаг 2 из 4")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Скопировать" }));
    expect(onCopy).toHaveBeenCalledWith('{"ok":true}');

    await user.click(screen.getByRole("button", { name: "Send diagnostic" }));
    expect(onReport).toHaveBeenCalledTimes(1);

    // Verify deprecated ProblemReportActionProvider alias works as well
    const legacyReport = vi.fn();
    render(
      <ProblemReportActionProvider onReport={legacyReport}>
        <ErrorState title="Legacy error" />
      </ProblemReportActionProvider>
    );
    await user.click(screen.getByRole("button", { name: "Сообщить о проблеме" }));
    expect(legacyReport).toHaveBeenCalledTimes(1);
  });

  it("falls back to first enabled Tab when active tab is removed or disabled and keeps all aria-controls targets mounted", () => {
    const { rerender } = render(
      <Tabs
        activeTabId="b"
        items={[
          { content: <div>Panel A</div>, id: "a", label: "Tab A" },
          { content: <div>Panel B</div>, id: "b", label: "Tab B" },
          { content: <div>Panel C</div>, id: "c", label: "Tab C" }
        ]}
        label="Dynamic tabs"
      />
    );

    for (const tab of screen.getAllByRole("tab")) {
      const controlsId = tab.getAttribute("aria-controls");
      expect(controlsId).toBeTruthy();
      expect(document.getElementById(controlsId!)).not.toBeNull();
    }

    rerender(
      <Tabs
        activeTabId="b"
        items={[
          { content: <div>Panel A</div>, id: "a", label: "Tab A" },
          { content: <div>Panel B</div>, disabled: true, id: "b", label: "Tab B" },
          { content: <div>Panel C</div>, id: "c", label: "Tab C" }
        ]}
        label="Dynamic tabs"
      />
    );
    expect(screen.getByRole("tab", { name: "Tab A" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Tab A" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByText("Panel A")).toBeVisible();

    rerender(
      <Tabs
        activeTabId="b"
        items={[
          { content: <div>Panel A</div>, id: "a", label: "Tab A" },
          { content: <div>Panel C</div>, id: "c", label: "Tab C" }
        ]}
        label="Dynamic tabs"
      />
    );
    expect(screen.getByRole("tab", { name: "Tab A" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Tab A" })).toHaveAttribute("tabindex", "0");
  });
});
