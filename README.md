# `@helpra/ui`

Unified open-source React 19 UI component library, design tokens, and workspace primitives for Helpra applications and design mockups.

## Installation

```bash
pnpm add @helpra/ui lucide-react
```

For installations pinned to a Git revision, use npm with Node.js 22.12+:

```bash
npm install "git+https://github.com/HelpraDev/helpra-ui.git#<sha>"
```

npm installs the build dependencies from the repository lockfile and runs `prepare`, which calls `npm run build`. The packed dependency includes ES modules, TypeScript declarations, styles, fonts, and the standalone browser bundle.

Peer dependencies:

- `react` `^19.0.0`
- `react-dom` `^19.0.0`
- `lucide-react` `^0.555.0`

## Usage

Import the canonical tokens and component stylesheet once at your application entrypoint:

```tsx
import "@helpra/ui/tokens.css";
import "@helpra/ui/styles.css";

import { Badge, Button, Selectable } from "@helpra/ui";
```

When migrating incrementally from legacy CSS variable names, also import the compatibility aliases after `tokens.css`:

```tsx
import "@helpra/ui/tokens.css";
import "@helpra/ui/tokens-compat.css";
import "@helpra/ui/styles.css";
```

### Subpath Exports

| Export | Description |
| --- | --- |
| `@helpra/ui` | Unified barrel re-exporting tokens, primitives, workspace, and patterns |
| `@helpra/ui/primitives` | Tier 1 core UI primitives (`Button`, `Badge`, `Selectable`, forms, `Modal`, `Tabs`, `Table`, `ActionMenu`, `Notice`, `ChecklistCard`, `CollapsibleCode`, etc.) |
| `@helpra/ui/workspace` | Tier 2 pure presentational workspace shell, window bar, chat composer, messages, attachments, diff cards, and inspector components |
| `@helpra/ui/patterns` | Task and waiting queues, chat cards, knowledge workspaces, setup and project browsing |
| `@helpra/ui/tokens` | Typed token names and theme helpers (`applyHelpraTheme`, `readHelpraTheme`, `cssVar`) |
| `@helpra/ui/tokens.css` | Light ("Гибрид") and Dark ("Графит") CSS custom properties + self-hosted Inter variable `@font-face` |
| `@helpra/ui/tokens-compat.css` | 1-line migration aliases for legacy variable names |
| `@helpra/ui/styles.css` | Plain `.helpra-*` component CSS (no CSS Modules hashes) |
| `@helpra/ui/bundle` | Browser IIFE bundle (`@ds-bundle` format 4) attaching components to `window.Helpra` |
| `@helpra/ui/bundle.css` | Combined `tokens.css` + `styles.css` for standalone design mockups |

## Themes

Set `data-theme="light"` or `data-theme="dark"` on `<html>` (or any scoped preview container), or use the typed helpers:

```ts
import { applyHelpraTheme, readHelpraTheme } from "@helpra/ui/tokens";

applyHelpraTheme("dark");
const active = readHelpraTheme();
```

## Forms and overlays

- Use `Select` with `options`, `value` or `defaultValue`, and `onValueChange(value)` or `onChange(event)`. Both callbacks receive changes from selection, custom entry, and accepted form resets. `SelectChangeEvent` exposes `value` and `name` on `target` and `currentTarget`. Existing `<option>` children remain supported. The ref points to the combobox button, or the text input in editable mode. `searchable` filters options, `suggestions` adds candidates, and `allowCustomValue` commits typed text as it changes. Use `name`, `form`, and `required` for native form submission and validation.
- Set `Modal.initialFocus` to a ref or a selector inside the dialog, or set `autoFocus` on a field. Closing the dialog restores the opener. Escape and a press on the backdrop dismiss an open child overlay before dismissing the dialog. Custom overlays can opt into this behavior with `useAnchoredOverlay` and `useOverlayDismissal`.
- Use `ActionMenu.disabled`, `triggerProps` and `renderTrigger` to customize the button. Forward the supplied button props and ref when rendering your own trigger.
- Open a context menu with `useHelpraContextMenu`, or return a request from `HelpraContextMenuProvider.resolveItems(target, event)`. A resolver result of `null` preserves the browser menu. `undefined` falls back to the provider's default actions. Requests can supply `items` with `action`, `radio`, `submenu` and `separator` entries. `loadItems(signal)` replaces the request's items in the open menu and is aborted on dismissal or when a newer request replaces it.
- Use `Textarea autoGrow minRows={1} maxRows={5}` for measured sizing. The textarea scrolls internally once it reaches its maximum and forwards its native ref in all modes.

## Floating surfaces and tooltips

- Use `surface="float" elevation="fab"` on `FloatingBar` or `FloatingPill` for canvas controls.
- Use `Toast variant="compact"` for text and inline actions. Set `surface="panel"` or `elevation="lift"` when that fits the surrounding surface. `Toast` and `ToastRegion` accept a caller-owned `portalContainer`.
- Install DOM tooltips with `installHelpraTooltips(document, { elevation: "tight", surface: "float" })` for `data-tooltip` or `title` targets. Set `passive: false` for hoverable labels. Elements marked `data-tooltip-passive` still let pointer events pass through. For sandboxed previews, call `installHelpraTooltipBridge(iframe, options)` in the host and `installHelpraTooltipPreview(document, { targetOrigin })` inside the frame. Pass the host's origin as `targetOrigin`. The host accepts messages from the given frame's opaque origin by default. For a non-opaque frame pass its exact origin as `previewOrigin`. Every installer returns a cleanup function.
- `.helpra-scroll-edges` fades the top and bottom over 18px and 28px by default. Override `--helpra-fade-top-depth`, `--helpra-fade-bottom-depth`, and `--helpra-scrollbar-gutter-width` on the scroller or an ancestor. The scrollbar occupies the unfaded edge.

## Architecture & Stage 2 Extension Guide

The library is organized into clean, browser-only layers with zero Node.js, Electron, router, or API client dependencies:

- `src/tokens/` — Canonical Light ("Гибрид") and Dark ("Графит") color, surface, typography, spacing, radius, shadow, and motion tokens.
- `src/primitives/` — Tier 1 accessible foundation controls (`Button`, `Badge`, `Selectable`, `Input`, `Textarea`, `Select`, `SearchField`, `Switch`, `Modal`, `Tabs`, `Table`, `ActionMenu`, `HelpraContextMenuProvider`, `Disclosure`, `Details`, `CollapsibleCode`, `Notice`, `SourceBanner`, `ChecklistCard`, `StepList`, `StepIndicator`, `EnterHint`, `MetricGrid`, `Card`, `RowCard`, `RowList`, `Skeleton`, `SkeletonRegion`, `AppState`).
- `src/workspace/` — Tier 2 pure presentational workspace shell & chat/document primitives (`AppShell`, `MobileStack`, `Window`, `WindowBar`, `PanelResizeHandle`, `Composer`, `ComposerShell`, `ChatMessage`, `ChatThreadDate`, `MessageReactions`, `JumpToLatestButton`, `MessageContextRef`, `ScrollArea`, `FileAttachmentCard`, `EntityAttachmentCard`, `DiffCard`, `DiffLine`, `ObjectInfoPanel`, `ObjectHeaderTools`, `WindowBarSliceMenu`, `CompactRailControls`, `WorkspaceRailHeader`, `HelpraLogo`, `HelpraMascot`, `ProfileAvatar`).
- `src/patterns/` — Reusable Works and Design patterns. Put `ComposerPlanDrawer` in `Composer.chips` and `AgentMessageHeader` in `ChatMessage.author`. Pass primary-first references through `ContextRefStack`. Give `SecureCredentialCard` a trusted provider’s HTTPS `privateEntryUrl` or supply `onOpenSecureInput` to open the host’s private credential window. After private entry, the host enables `ready` and receives a parameterless continuation.

## Design System Invariants

- Primary buttons use `--works-primary-bg` and `--works-primary-ink` with `--shadow-lift`.
- `Select` (`.helpra-select__control`), `WindowBarSliceMenu` (`.helpra-slice-menu__trigger`), and selection-mode `ActionMenu` (`.helpra-action-menu__trigger--select`) always carry `box-shadow: var(--shadow-lift)` (composed with a 1px `var(--field-focus-ring)` on `:focus-visible`, flat only when `:disabled`) on a nearest-surface-aware fill (`--helpra-select-bg`), with elevation owned strictly by the component.
- Anchored `Select`, `ActionMenu`, and `ProviderUsagePopover` overlays follow the trigger's nearest `data-theme`. They use fixed positioning and the browser top layer when available. The default host is the trigger document's `body`, or the enclosing native dialog. Use `portalContainer` to override the body host with a viewport-level element.
- `Badge` renders calm translucent fills across 6 semantic tones (`neutral`, `accent`, `info`, `success`, `warning`, `danger`) with neutral base ink, `border-radius: var(--radius-pill)`, zero border, zero shadow, and zero uppercase text transforms.
- `Selectable` enforces zero borders at rest (`no-selection-border`), using `--selectable-selected-bg` for selection and `:focus-visible` exclusively for keyboard focus rings.
- Surfaces and controls use distinct fills and compact black shadows. A CSS gate rejects decorative borders, outlines, and shadow rings. Internal separators, control glyphs, focus indicators, and system-color borders in forced-colors mode are allowed.
- All animations and transitions honor `@media (prefers-reduced-motion: reduce)`.

## Development & Verification

```bash
NODE_OPTIONS=--max-old-space-size=4096 pnpm typecheck
NODE_OPTIONS=--max-old-space-size=4096 pnpm build
NODE_OPTIONS=--max-old-space-size=4096 pnpm test
NODE_OPTIONS=--max-old-space-size=4096 pnpm run check:css
NODE_OPTIONS=--max-old-space-size=4096 pnpm run check:oss
NODE_OPTIONS=--max-old-space-size=4096 pnpm run smoke:consumer
```

## Typography & Fonts

`@helpra/ui/tokens.css` bundles Latin and Cyrillic subsets of the variable **Inter** font under a unified `font-family: "Inter"` with explicit `unicode-range` blocks (eliminating dual-family weight mismatches while retaining `"Inter Cyrillic"` in the `--font-ui` fallback stack for mockup compatibility).

## License

Apache-2.0. See [LICENSE](./LICENSE) and [NOTICE](./NOTICE). Third-party notices for bundled `lucide-react` / Feather icons (ISC / MIT) and Inter variable font subsets (SIL OFL 1.1, `fonts/OFL.txt`) are provided in [THIRD-PARTY-LICENSES.md](./THIRD-PARTY-LICENSES.md).
