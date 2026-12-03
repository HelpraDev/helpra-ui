# `@helpra/ui`

Unified open-source React 19 UI component library, design tokens, and workspace primitives for Helpra applications and design mockups.

## Installation

Build and pack the library from source:

```bash
git clone https://github.com/HelpraDev/helpra-ui.git
cd helpra-ui
pnpm install --frozen-lockfile
pnpm build
pnpm pack
```

From a consumer project next to the cloned repository, install the tarball:

```bash
pnpm add ../helpra-ui/helpra-ui-0.1.0.tgz lucide-react
```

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

## Architecture & Stage 2 Extension Guide

The library is organized into clean, browser-only layers with zero Node.js, Electron, router, or API client dependencies:

- `src/tokens/` — Canonical Light ("Гибрид") and Dark ("Графит") color, surface, typography, spacing, radius, shadow, and motion tokens.
- `src/primitives/` — Tier 1 accessible foundation controls (`Button`, `Badge`, `Selectable`, `Input`, `Textarea`, `Select`, `SearchField`, `Switch`, `Modal`, `Tabs`, `Table`, `ActionMenu`, `HelpraContextMenuProvider`, `Disclosure`, `Details`, `CollapsibleCode`, `Notice`, `SourceBanner`, `ChecklistCard`, `StepList`, `StepIndicator`, `EnterHint`, `MetricGrid`, `Card`, `RowCard`, `RowList`, `Skeleton`, `SkeletonRegion`, `AppState`).
- `src/workspace/` — Tier 2 pure presentational workspace shell & chat/document primitives (`AppShell`, `MobileStack`, `Window`, `WindowBar`, `PanelResizeHandle`, `Composer`, `ComposerShell`, `ChatMessage`, `ChatThreadDate`, `MessageReactions`, `JumpToLatestButton`, `MessageContextRef`, `ScrollArea`, `FileAttachmentCard`, `EntityAttachmentCard`, `DiffCard`, `DiffLine`, `ObjectInfoPanel`, `ObjectHeaderTools`, `WindowBarSliceMenu`, `CompactRailControls`, `WorkspaceRailHeader`, `HelpraLogo`, `HelpraMascot`, `ProfileAvatar`).
- `src/patterns/` — Reusable Works and Design patterns. Put `ComposerPlanDrawer` in `Composer.chips` and `AgentMessageHeader` in `ChatMessage.author`. Pass primary-first references through `ContextRefStack`. Give `SecureCredentialCard` a trusted provider’s HTTPS `privateEntryUrl` or supply `onOpenSecureInput` to open the host’s private credential window. After private entry, the host enables `ready` and receives a parameterless continuation.

## Design System Invariants

- Primary buttons use `--works-primary-bg` and `--works-primary-ink` with `--shadow-lift`.
- `Select` (`.helpra-select__control`), `WindowBarSliceMenu` (`.helpra-slice-menu__trigger`), and selection-mode `ActionMenu` (`.helpra-action-menu__trigger--select`) always carry `box-shadow: var(--shadow-lift)` (composed with a 1px `var(--field-focus-ring)` on `:focus-visible`, flat only when `:disabled`) on a nearest-surface-aware fill (`--helpra-select-bg`), with elevation owned strictly by the component.
- `ActionMenu`, `WindowBarTitleMenu`, `WindowBarSliceMenu`, and `ProviderUsagePopover` attach their overlays to the trigger document's `body` and follow the trigger's nearest `data-theme`. Use `portalContainer` for a viewport-level host outside the modal and any clipping or stacking context.
- `Badge` renders calm translucent fills across 6 semantic tones (`neutral`, `accent`, `info`, `success`, `warning`, `danger`) with neutral base ink, `border-radius: var(--radius-pill)`, zero border, zero shadow, and zero uppercase text transforms.
- `Selectable` enforces zero borders at rest (`no-selection-border`), using `--selectable-selected-bg` for selection and `:focus-visible` exclusively for keyboard focus rings.
- Surfaces and controls use distinct fills and compact black shadows. A CSS gate rejects decorative borders, outlines, and shadow rings. Internal separators, control glyphs, focus indicators, and system-color borders in forced-colors mode are allowed.
- All animations and transitions honor `@media (prefers-reduced-motion: reduce)`.

## Development & Verification

```bash
NODE_OPTIONS=--max-old-space-size=4096 pnpm typecheck
NODE_OPTIONS=--max-old-space-size=4096 pnpm build
NODE_OPTIONS=--max-old-space-size=4096 pnpm test --maxWorkers=3
NODE_OPTIONS=--max-old-space-size=4096 pnpm run check:css
NODE_OPTIONS=--max-old-space-size=4096 pnpm run check:ds-strict
NODE_OPTIONS=--max-old-space-size=4096 pnpm run check:oss
```

The consumer smoke test also runs the browser bundle against React 18.3.1 UMD in JSDOM. Extract the UMD files from the npm tarballs into a temporary directory:

```bash
react18_dir=$(mktemp -d)
npm pack --ignore-scripts --pack-destination="$react18_dir" react@18.3.1 react-dom@18.3.1
tar -xOf "$react18_dir/react-18.3.1.tgz" package/umd/react.production.min.js > "$react18_dir/react.production.min.js"
tar -xOf "$react18_dir/react-dom-18.3.1.tgz" package/umd/react-dom.production.min.js > "$react18_dir/react-dom.production.min.js"
HELPRA_REACT18_UMD_DIR="$react18_dir" NODE_OPTIONS=--max-old-space-size=4096 pnpm run smoke:consumer
```

## Typography & Fonts

`@helpra/ui/tokens.css` bundles Latin and Cyrillic subsets of the variable **Inter** font under a unified `font-family: "Inter"` with explicit `unicode-range` blocks (eliminating dual-family weight mismatches while retaining `"Inter Cyrillic"` in the `--font-ui` fallback stack for mockup compatibility).

## License

Apache-2.0. See [LICENSE](./LICENSE) and [NOTICE](./NOTICE). Third-party notices for bundled `lucide-react` / Feather icons (ISC / MIT) and Inter variable font subsets (SIL OFL 1.1, `fonts/OFL.txt`) are provided in [THIRD-PARTY-LICENSES.md](./THIRD-PARTY-LICENSES.md).
