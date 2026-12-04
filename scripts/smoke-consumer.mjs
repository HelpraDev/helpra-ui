#!/usr/bin/env node
/**
 * Consumer smoke verification for @helpra/ui:
 * 1. Packs the package via `pnpm pack` and unpacks into a clean temporary consumer directory
 * 2. Enumerates EVERY declared `exports` entry in package.json and asserts every target file exists in tarball
 * 3. Verifies EVERY `url(...)` font asset referenced in dist/tokens.css & dist/bundle.css exists in tarball
 * 4. Verifies ESM imports (., ./primitives, ./workspace, ./patterns, ./tokens)
 * 5. Runs BOTH Bundler AND strict NodeNext (`--strict --module nodenext --moduleResolution nodenext --skipLibCheck false --noEmit`) consumer TS checks
 * 6. Bundles `import "@helpra/ui/bundle"` with esbuild --bundle (verifying sideEffects preservation & window.Helpra registration)
 * 7. ALWAYS executes dist/bundle.js under React 18.3.1 UMD in JSDOM (never silently skips!) with exact version check & 0 console errors
 * 8. Cleans up temp directory and tarball
 */

import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { JSDOM } from "jsdom";
import { auditSelectShadowCss } from "./check-css-gates.mjs";
import { assertCompleteLucideFeatherLicense, normalizeLicenseText } from "./verify-third-party-license.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");

function checkPatternLinks(window, bundleLabel) {
  const { React, ReactDOM, Helpra, document } = window;
  const h = React.createElement;
  const noop = () => {};
  const cases = [
    ["  https://example.org/guide  ", "https://example.org/guide"], ["../notes", "../notes"], ["#intro", "#intro"],
    ["javascript:alert(1)", null], ["DATA:text/plain,sample", null], [" \tjava\nscript:example", null],
    ["\u0000//example.org", null]
  ];
  const host = document.createElement("div");
  const root = ReactDOM.createRoot(host);
  for (const [href, expected] of cases) {
    ReactDOM.flushSync(() => root.render(h("div", null,
      h(Helpra.QuestionChoiceCard, { question: "Question", choices: [], links: [{ label: "Source", href }], onAnswer: noop }),
      h(Helpra.ExpandableProjectList, { projects: [{ id: "p", title: "Project", summary: "", canvases: [],
        system: { label: "System", href } }], onOpenCanvas: noop }),
      h(Helpra.ContextRefStack, { refs: [{ id: "r", actor: "Editor", title: "Reference", href, onClick: noop }] })
    )));
    for (const label of ["Source", "System", "Reference"]) {
      const text = Array.from(host.querySelectorAll("a, span")).find(el => el.textContent === label);
      assert.ok(text, bundleLabel + ": missing " + label);
      assert.equal(text.closest("a[href]")?.getAttribute("href") ?? null, expected, bundleLabel + ": " + label);
      if (expected === null) assert.equal(text.closest("button, a"), null, bundleLabel + ": interactive " + label);
    }
  }
  root.unmount();
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "helpra-ui-smoke-"));

try {
  // 1. Pack tarball
  const packOut = execFileSync("pnpm", ["pack", "--pack-destination", tmpDir], {
    cwd: rootDir,
    encoding: "utf8",
    env: { ...process.env, pnpm_config_manage_package_manager_versions: "false" }
  }).trim();

  const tgzCandidate = packOut
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.endsWith(".tgz"))
    .at(-1);
  if (!tgzCandidate) {
    throw new Error(`Could not determine tarball path from pnpm pack output: ${packOut}`);
  }
  const tarballPath = path.isAbsolute(tgzCandidate) ? tgzCandidate : path.resolve(tmpDir, tgzCandidate);

  const consumerDir = path.join(tmpDir, "consumer");
  const consumerNodeModules = path.join(consumerDir, "node_modules");
  const installedPkgDir = path.join(consumerNodeModules, "@helpra", "ui");
  fs.mkdirSync(installedPkgDir, { recursive: true });
  execFileSync("tar", ["-xzf", tarballPath, "-C", installedPkgDir, "--strip-components=1"]);

  for (const dep of ["react", "react-dom", "lucide-react", "typescript", "@types"]) {
    const srcDep = path.join(rootDir, "node_modules", dep);
    const dstDep = path.join(consumerNodeModules, dep);
    if (fs.existsSync(srcDep) && !fs.existsSync(dstDep)) {
      fs.symlinkSync(srcDep, dstDep, "dir");
    }
  }

  fs.writeFileSync(
    path.join(consumerDir, "package.json"),
    JSON.stringify({ name: "helpra-ui-consumer-smoke", private: true, type: "module" }, null, 2)
  );

  // 2. Enumerate EVERY declared export target in installed package.json & verify file exists
  const installedPkg = JSON.parse(fs.readFileSync(path.join(installedPkgDir, "package.json"), "utf8"));
  const declaredExportTargets = [];
  for (const [subpath, target] of Object.entries(installedPkg.exports ?? {})) {
    if (typeof target === "string") {
      declaredExportTargets.push({ subpath, file: target });
    } else if (target && typeof target === "object") {
      for (const [condition, condFile] of Object.entries(target)) {
        if (typeof condFile === "string") {
          declaredExportTargets.push({ subpath: `${subpath}[${condition}]`, file: condFile });
        }
      }
    }
  }
  for (const { subpath, file } of declaredExportTargets) {
    const abs = path.resolve(installedPkgDir, file);
    if (!fs.existsSync(abs)) {
      throw new Error(`Declared export ${subpath} -> ${file} missing from packed tarball!`);
    }
  }
  // Verify THIRD-PARTY-LICENSES.md and LICENSE exist in tarball and contain COMPLETE Lucide ISC + Feather MIT clauses
  for (const requiredMeta of ["LICENSE", "THIRD-PARTY-LICENSES.md", "README.md", "fonts/OFL.txt"]) {
    if (!fs.existsSync(path.join(installedPkgDir, requiredMeta))) {
      throw new Error(`Required license/doc file missing from tarball: ${requiredMeta}`);
    }
  }
  const sourceLucideLicensePath = path.join(rootDir, "node_modules", "lucide-react", "LICENSE");
  if (!fs.existsSync(sourceLucideLicensePath)) {
    throw new Error(`Missing source lucide-react LICENSE at ${sourceLucideLicensePath}`);
  }
  const sourceLucideRaw = fs.readFileSync(sourceLucideLicensePath, "utf8");
  assertCompleteLucideFeatherLicense(sourceLucideRaw, sourceLucideLicensePath);

  const sourceLucideParagraphs = sourceLucideRaw
    .split(/\n\s*\n/)
    .map((para) => normalizeLicenseText(para))
    .filter((para) => para.length > 20 && !/^ISC License$/i.test(para) && !/^The MIT License/i.test(para));

  const thirdPartyRaw = fs.readFileSync(path.join(installedPkgDir, "THIRD-PARTY-LICENSES.md"), "utf8");
  assertCompleteLucideFeatherLicense(thirdPartyRaw, "THIRD-PARTY-LICENSES.md");
  const thirdPartyNorm = normalizeLicenseText(thirdPartyRaw);
  for (const para of sourceLucideParagraphs) {
    if (!thirdPartyNorm.includes(para)) {
      throw new Error(`THIRD-PARTY-LICENSES.md diverges from node_modules/lucide-react/LICENSE paragraph: "${para}"`);
    }
  }

  // 3. Verify EVERY url(...) font asset referenced in dist/tokens.css & dist/bundle.css exists in tarball
  const checkedFontUrls = new Set();
  for (const cssRel of ["dist/tokens.css", "dist/bundle.css"]) {
    const cssPath = path.join(installedPkgDir, cssRel);
    const cssText = fs.readFileSync(cssPath, "utf8");
    for (const match of cssText.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
      const urlRef = (match[1] ?? "").trim();
      if (!urlRef || urlRef.startsWith("data:")) continue;
      const resolvedFont = path.resolve(path.dirname(cssPath), urlRef);
      if (!fs.existsSync(resolvedFont)) {
        throw new Error(`Missing font asset referenced by ${cssRel}: ${urlRef} (resolved: ${resolvedFont})`);
      }
      checkedFontUrls.add(urlRef);
    }
  }
  if (checkedFontUrls.size < 2) {
    throw new Error(`Expected >= 2 font url() references in dist CSS, found ${checkedFontUrls.size}`);
  }
  const tarballTokensPrefix = fs.readFileSync(path.join(installedPkgDir, "dist", "tokens.css"), "utf8").trimEnd();
  for (const cssRel of ["dist/styles.css", "dist/bundle.css"]) {
    const rawCss = fs.readFileSync(path.join(installedPkgDir, cssRel), "utf8");
    const componentCss =
      cssRel === "dist/bundle.css" && rawCss.startsWith(tarballTokensPrefix)
        ? rawCss.slice(tarballTokensPrefix.length)
        : rawCss;
    const selectViolations = auditSelectShadowCss(componentCss, `tarball:${cssRel}`, { requireBaseRule: true });
    if (selectViolations.length > 0) {
      throw new Error(`Tarball Select shadow gate failed: ${selectViolations.join("; ")}`);
    }
  }
  console.log(
    `Tarball manifest PASS (${declaredExportTargets.length} export targets + ${checkedFontUrls.size} font URLs + Select shadow CSS verified)`
  );

  const patternComponents = [
    "StatusRing", "ComposerPlanDrawer", "TaskQueuePanel", "WaitingQueueList", "AgentMessageHeader",
    "ContextRefStack", "ProviderUsagePopover", "KnowledgeTree", "KnowledgeWorkspace", "QuestionChoiceCard",
    "ApprovalActionCard", "AutomationRuleCard", "MigrationPlanCard", "SecureCredentialCard", "FeedbackCard",
    "SetupWindowCard", "RecentPreviewGrid", "ExpandableProjectList"
  ];

  // 4. Verify ESM runtime imports across all JS subpaths
  const smokeMjs = `
    import * as root from "@helpra/ui";
    import * as patterns from "@helpra/ui/patterns";
    import * as primitives from "@helpra/ui/primitives";
    import * as workspace from "@helpra/ui/workspace";
    import * as tokens from "@helpra/ui/tokens";

    const isComp = (v) => typeof v === "function" || (typeof v === "object" && v !== null);
    for (const name of ${JSON.stringify(patternComponents)}) {
      if (!isComp(patterns[name]) || patterns[name] !== root[name]) throw new Error("Missing pattern " + name);
    }
    if (!isComp(root.Button)) throw new Error("Missing root.Button");
    if (!isComp(primitives.Badge)) throw new Error("Missing primitives.Badge");
    if (!isComp(primitives.Select)) throw new Error("Missing primitives.Select");
    if (!isComp(primitives.Selectable)) throw new Error("Missing primitives.Selectable");
    if (!isComp(workspace.AppShell)) throw new Error("Missing workspace.AppShell");
    if (!isComp(workspace.DiffCard)) throw new Error("Missing workspace.DiffCard");
    if (typeof tokens.applyHelpraTheme !== "function") throw new Error("Missing tokens.applyHelpraTheme");
    console.log("ESM runtime import PASS");
  `;
  fs.writeFileSync(path.join(consumerDir, "smoke.mjs"), smokeMjs);
  execFileSync("node", ["smoke.mjs"], { cwd: consumerDir, stdio: "inherit" });

  // 5. Verify BOTH Bundler AND NodeNext strict TypeScript checks (--skipLibCheck false!)
  const smokeTsx = `
    import type { ReactElement } from "react";
    import { createRef, useState } from "react";
    import { AppShell, Badge, Button, Card, CardHeader, CardList, CardListItem, Composer, DiffCard, DiffLine, FileAttachmentCard, MessageContextRef, Select, Selectable, Switch, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@helpra/ui";
    import { ActionMenu, ChecklistCard, CollapsibleCode, Modal, Notice, SourceBanner } from "@helpra/ui/primitives";
    import { AgentMessageHeader, ComposerPlanDrawer, ContextRefStack, StatusRing } from "@helpra/ui/patterns";
    import { EntityAttachmentCard, HelpraMascot, Window, WindowBarSliceMenu } from "@helpra/ui/workspace";
    import { applyHelpraTheme, helpraTokenNames } from "@helpra/ui/tokens";

    export function ConsumerSmoke(): ReactElement {
      applyHelpraTheme("dark");
      const token: string = helpraTokenNames.action.primaryBg;
      const btnRef = createRef<HTMLButtonElement>();
      const divRef = createRef<HTMLDivElement>();
      const [role, setRole] = useState("a");
      return (
        <AppShell
          activeItemId="home"
          leftPanel="open"
          navItems={[{ icon: "home", id: "home", label: "Home" }]}
          onNavItemSelect={() => {}}
          profileCaption="Admin"
          profileName="Alex"
          rightPanel="floating"
          rightPanelContent={<div>Floating panel</div>}
          rightPanelWidth={320}
          title={token}
        >
          <Window edges="left" title="Workspace">
            <Button ref={btnRef} size="lg" style={{ width: 180 }} variant="primary">Save</Button>
            <Card elevation="surface" padding="none">
              <CardHeader title="Section" />
              <CardList>
                <CardListItem>Row 1</CardListItem>
              </CardList>
            </Card>
            <Table variant="embedded">
              <TableHeader><TableRow><TableHead>Col</TableHead></TableRow></TableHeader>
              <TableBody><TableRow><TableCell>Val</TableCell></TableRow></TableBody>
            </Table>
            <Badge dot size="md" tone="info">Beta</Badge>
            <Selectable ref={btnRef} selected variant="card">Selected row</Selectable>
            <Selectable as="div" onClick={() => {}} ref={divRef} selected={false} variant="choice">Div row</Selectable>
            <Select defaultValue="a" value={role} name="role" label="Role" style={{ width: 200 }} onChange={(event) => {
              const name: string = event.currentTarget.name;
              const value: string = event.target.value;
              if (event.target.name === name && event.currentTarget.value === value) setRole(value);
            }}>
              <option value="a">Admin</option>
              <option value="b">Editor</option>
            </Select>
            <Switch checked onCheckedChange={() => {}} label="Enabled" />
            <Notice tone="warning" title="Notice">Details</Notice>
            <SourceBanner source="API" timestamp="2m ago" />
            <ChecklistCard steps={[{ id: "1", title: "Step 1", completed: true }]} title="Checklist" />
            <CollapsibleCode code='{"ok":true}' title="Payload" />
            <ActionMenu items={[{ id: "a", label: "Edit", onSelect: () => {} }]} />
            <ActionMenu items={[{ checked: true, id: "all", label: "All", onSelect: () => {} }]} trigger="All" />
            <WindowBarSliceMenu
              activeSliceLabel="Open"
              baseLabel="Inbox"
              menuLabel="Filter"
              onSelect={() => {}}
              options={[{ id: "open", label: "Open" }]}
              selectedId="open"
              triggerLabel="Filter"
            />
            <Modal heading="Title" onClose={() => {}} open={false}>Body</Modal>
            <Composer onSend={() => {}} chips={<ComposerPlanDrawer active={{ title: "Draft", status: "running" }} count={1} steps={[]} />} />
            <AgentMessageHeader name="Editor" icon={<StatusRing status="done" />} context={<ContextRefStack refs={[]} />} />
            <MessageContextRef actor="Alice" inline title="Order #42" />
            <FileAttachmentCard meta="12 KB" name="report.csv" status="done" />
            <EntityAttachmentCard kindLabel="Note" title="Summary" />
            <DiffCard title="Pricing">
              <DiffLine kind="removed">Old</DiffLine>
              <DiffLine kind="added">New</DiffLine>
            </DiffCard>
            <HelpraMascot flap loading />
          </Window>
        </AppShell>
      );
    }
  `;
  fs.writeFileSync(path.join(consumerDir, "smoke.tsx"), smokeTsx);

  const tscBin = path.join(consumerNodeModules, "typescript", "bin", "tsc");

  // 5a. Bundler resolution
  fs.writeFileSync(
    path.join(consumerDir, "tsconfig.bundler.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "Bundler",
          jsx: "react-jsx",
          strict: true,
          exactOptionalPropertyTypes: true,
          noUncheckedIndexedAccess: true,
          skipLibCheck: true,
          noEmit: true
        },
        include: ["smoke.tsx"]
      },
      null,
      2
    )
  );
  execFileSync(tscBin, ["-p", "tsconfig.bundler.json"], { cwd: consumerDir, stdio: "inherit" });

  // 5b. NodeNext resolution with --skipLibCheck false!
  fs.writeFileSync(
    path.join(consumerDir, "tsconfig.nodenext.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "NodeNext",
          moduleResolution: "NodeNext",
          jsx: "react-jsx",
          strict: true,
          exactOptionalPropertyTypes: true,
          noUncheckedIndexedAccess: true,
          skipLibCheck: false,
          noEmit: true
        },
        include: ["smoke.tsx"]
      },
      null,
      2
    )
  );
  execFileSync(tscBin, ["-p", "tsconfig.nodenext.json"], { cwd: consumerDir, stdio: "inherit" });
  console.log("Consumer TypeScript strict check PASS (Bundler + NodeNext --skipLibCheck false)");

  // 6. Verify esbuild --bundle preserves side-effectful `import "@helpra/ui/bundle"`
  const sideEffectEntry = path.join(consumerDir, "bundle-entry.js");
  fs.writeFileSync(sideEffectEntry, 'import "@helpra/ui/bundle";\n');
  const esbuildRes = await esbuild.build({
    entryPoints: [sideEffectEntry],
    bundle: true,
    format: "iife",
    platform: "browser",
    write: false,
    absWorkingDir: consumerDir
  });
  const bundledSideEffectJs = esbuildRes.outputFiles[0]?.text ?? "";
  if (bundledSideEffectJs.trim().length < 5000 || !bundledSideEffectJs.includes("window.Helpra")) {
    throw new Error(
      `esbuild --bundle tree-shook @helpra/ui/bundle (size=${bundledSideEffectJs.length} bytes)! Check package.json sideEffects.`
    );
  }
  console.log(`Side-effect preservation PASS (esbuild --bundle emitted ${bundledSideEffectJs.length} bytes for @helpra/ui/bundle)`);

  // 7. ALWAYS execute dist/bundle.js AND esbuild-bundled output under React 18.3.1 UMD (NEVER silently skip!)
  const installedBundleJs = fs.readFileSync(path.join(installedPkgDir, "dist", "bundle.js"), "utf8");
  const lines = installedBundleJs.split("\n");
  const firstLine = lines[0] ?? "";
  const headerMatch = /^\/\* @ds-bundle: (\{.*\}) \*\/$/.exec(firstLine);
  if (!headerMatch) {
    throw new Error(`Invalid @ds-bundle banner on line 1: ${firstLine}`);
  }
  assertCompleteLucideFeatherLicense(installedBundleJs, "dist/bundle.js");
  const bundleNorm = normalizeLicenseText(installedBundleJs);
  for (const para of sourceLucideParagraphs) {
    if (!bundleNorm.includes(para)) {
      throw new Error(`dist/bundle.js diverges from node_modules/lucide-react/LICENSE paragraph: "${para}"`);
    }
  }
  const meta = JSON.parse(headerMatch[1]);
  if (meta.format !== 4 || meta.namespace !== "Helpra" || !Array.isArray(meta.components) || meta.components.length < 20) {
    throw new Error(`Unexpected @ds-bundle metadata: ${headerMatch[1]}`);
  }

  const react18Dir =
    process.env.HELPRA_REACT18_UMD_DIR ??
    path.resolve(rootDir, "..", "..", "design", "systems", "helpra", "components", "lib");
  const react18Path = path.join(react18Dir, "react.production.min.js");
  const reactDom18Path = path.join(react18Dir, "react-dom.production.min.js");

  if (!fs.existsSync(react18Path) || !fs.existsSync(reactDom18Path)) {
    throw new Error(
      `React 18.3.1 UMD runtime files are required for smoke verification (expected at ${react18Dir}, or set HELPRA_REACT18_UMD_DIR).`
    );
  }

  const react18Src = fs.readFileSync(react18Path, "utf8");
  const reactDom18Src = fs.readFileSync(reactDom18Path, "utf8");

  function runUmdSmoke(bundleSource, label) {
    const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
      runScripts: "outside-only",
      url: "http://localhost/"
    });
    const errors = [];
    dom.window.console.error = (...args) => errors.push(args.join(" "));
    const ctx = dom.getInternalVMContext();
    vm.runInContext(react18Src, ctx);
    vm.runInContext(reactDom18Src, ctx);
    vm.runInContext(bundleSource, ctx);

    const result = vm.runInContext(
      `
        (function () {
          var React = window.React;
          var ReactDOM = window.ReactDOM;
          var H = window.Helpra;
          var isComp = function (v) { return typeof v === "function" || (typeof v === "object" && v !== null); };
          if (!H || !isComp(H.Button) || !isComp(H.Badge)) {
            throw new Error("window.Helpra missing expected components");
          }
          for (var name of ${JSON.stringify(patternComponents)}) {
            if (!isComp(H[name])) throw new Error("Missing browser pattern " + name);
          }
          var rootEl = document.getElementById("root");
          var tree = React.createElement(
            "div",
            null,
            React.createElement(H.Button, { size: "lg", variant: "primary" }, "Primary"),
            React.createElement(
              H.Card,
              { elevation: "surface", padding: "none" },
              React.createElement(H.CardHeader, { title: "Card Head" }),
              React.createElement(H.CardList, null, React.createElement(H.CardListItem, null, "Item 1"))
            ),
            React.createElement(H.StatusRing, { status: "running", label: "Running" }),
            React.createElement(H.Badge, { tone: "info", dot: true }, "Info"),
            React.createElement(H.Selectable, { selected: true, variant: "card" }, "Chosen"),
            React.createElement(
              H.Select,
              { defaultValue: "a", label: "Role" },
              React.createElement("option", { value: "a" }, "Admin")
            ),
            React.createElement(H.ActionMenu, {
              items: [{ checked: true, id: "all", label: "All", onSelect: function () {} }],
              trigger: "All"
            }),
            React.createElement(H.WindowBarSliceMenu, {
              activeSliceLabel: "Open",
              baseLabel: "Inbox",
              menuLabel: "Filter",
              onSelect: function () {},
              options: [{ id: "open", label: "Open" }],
              selectedId: "open",
              triggerLabel: "Filter"
            }),
            React.createElement(H.Switch, { checked: true, onCheckedChange: function () {}, label: "Toggle" }),
            React.createElement(H.Composer, { placeholder: "Write..." }),
            React.createElement(H.MessageContextRef, { actor: "Alex", title: "Thread", inline: true }),
            React.createElement(H.FileAttachmentCard, { name: "data.csv", meta: "12 KB", status: "done" }),
            React.createElement(
              H.DiffCard,
              { title: "Catalog" },
              React.createElement(H.DiffLine, { kind: "removed" }, "Before"),
              React.createElement(H.DiffLine, { kind: "added" }, "After")
            ),
            React.createElement(H.HelpraMascot, { flap: true, loading: true })
          );
          ReactDOM.flushSync(function () {
            ReactDOM.createRoot(rootEl).render(tree);
          });
          return { html: rootEl.innerHTML, reactVersion: React.version };
        })();
      `,
      ctx
    );

    if (result.reactVersion !== "18.3.1") {
      throw new Error(`${label}: expected React 18.3.1 UMD, got ${result.reactVersion}`);
    }
    checkPatternLinks(dom.window, label);
    if (errors.length > 0) {
      throw new Error(`${label}: console.error during render: ${errors.join(" | ")}`);
    }
    if (
      !result.html.includes("helpra-status-ring__arc") ||
      !result.html.includes("helpra-button--primary") ||
      !result.html.includes("helpra-card__header") ||
      !result.html.includes("helpra-card__list-item") ||
      !result.html.includes("helpra-badge--info") ||
      !result.html.includes("helpra-selectable-card") ||
      !result.html.includes("helpra-select__control") ||
      !result.html.includes("helpra-slice-menu__trigger") ||
      !result.html.includes("helpra-action-menu__trigger--select") ||
      !result.html.includes("hq-ref__curve") ||
      !result.html.includes("helpra-file-card") ||
      !result.html.includes("helpra-diff-card")
    ) {
      throw new Error(`${label}: React 18.3.1 UMD render missing expected markup: ${result.html}`);
    }
    return result.reactVersion;
  }

  const verDirect = runUmdSmoke(installedBundleJs, "dist/bundle.js");
  const verBundled = runUmdSmoke(bundledSideEffectJs, "esbuild(@helpra/ui/bundle)");
  console.log(
    `React ${verDirect} UMD smoke PASS (direct dist/bundle.js + esbuild-bundled @helpra/ui/bundle @ React ${verBundled}, ${meta.components.length} components, 0 console errors)`
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
