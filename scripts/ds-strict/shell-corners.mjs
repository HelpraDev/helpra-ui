/**
 * Reusable Playwright helper verifying Helpra AppShell desktop stage corner rounding,
 * canonical shadow token fidelity, and right-panel surface geometry across all
 * leftPanel x rightPanel states.
 *
 * Contract (desktop viewport >= 900px):
 * - At least one visible shell root matching `rootSelector` must exist (unless `allowMissingRoot: true`).
 * - Visible left sidebar on --bg (data-left-panel="open" or default with visible sidebar):
 *     .helpra-stage has borderTopLeftRadius >= 16, borderBottomLeftRadius >= 16,
 *     overflow !== "visible", boxShadow === resolved var(--shadow-panel-edge).
 * - data-left-panel="closed":
 *     .helpra-stage has borderTopLeftRadius === 0, borderBottomLeftRadius === 0.
 * - Right panel data-surface="canvas":
 *     .helpra-stage right corners >= 16, overflow !== "visible", boxShadow === resolved var(--shadow-panel-edge);
 *     panel itself has 0px corners and boxShadow === "none".
 * - Right panel data-surface="floating":
 *     .helpra-stage right corners === 0;
 *     floating panel itself has all 4 corners >= 16 and boxShadow === resolved var(--shadow-lift).
 * - Both left="closed" and right="closed":
 *     .helpra-stage has all 4 corners === 0 and boxShadow === "none".
 */

function evaluateShellCornersInBrowser(opts) {
  const { allowMissingRoot, minRadius, minViewportWidth, rootSelector } = opts;
  const viewportWidth = window.innerWidth;
  if (viewportWidth < minViewportWidth) {
    return { checked: 0, skipped: true, snapshots: [], viewportWidth, violations: [] };
  }

  const px = (val) => {
    const parsed = Number.parseFloat(val || "0");
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const resolveTokenShadow = (host, tokenName) => {
    const probe = document.createElement("div");
    probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;box-shadow:var(${tokenName});`;
    host.appendChild(probe);
    const computed = window.getComputedStyle(probe).boxShadow;
    probe.remove();
    return computed;
  };

  const shells = Array.from(document.querySelectorAll(rootSelector)).filter(isVisible);
  const violations = [];
  const snapshots = [];

  if (shells.length === 0) {
    if (!allowMissingRoot) {
      violations.push(`${rootSelector}: no visible shell root found on desktop viewport (${viewportWidth}px)`);
    }
    return { checked: 0, skipped: false, snapshots, viewportWidth, violations };
  }

  shells.forEach((shell, idx) => {
    const label = `${rootSelector}[${idx}]`;
    const stage = shell.querySelector(":scope > .helpra-stage");
    if (!stage) {
      violations.push(`${label}: missing direct child .helpra-stage`);
      return;
    }

    const expectedPanelEdge = resolveTokenShadow(shell, "--shadow-panel-edge");
    const expectedLift = resolveTokenShadow(shell, "--shadow-lift");
    if (!expectedPanelEdge || expectedPanelEdge === "none") {
      violations.push(`${label}: --shadow-panel-edge token resolved to "${expectedPanelEdge}"`);
    }
    if (!expectedLift || expectedLift === "none") {
      violations.push(`${label}: --shadow-lift token resolved to "${expectedLift}"`);
    }

    const sidebar = shell.querySelector(":scope > .helpra-sidebar");
    const leftAttr = shell.getAttribute("data-left-panel");
    const leftState = leftAttr === "closed" ? "closed" : leftAttr === "open" ? "open" : isVisible(sidebar) ? "open" : "closed";

    const rightPanel =
      shell.querySelector(":scope > .helpra-right-panel") ||
      stage.querySelector(":scope > .helpra-right-panel");
    const rightAttr = shell.getAttribute("data-right-panel");
    const panelSurface = rightPanel?.getAttribute("data-surface") ?? null;
    const rightState =
      rightAttr === "canvas" || rightAttr === "floating" || rightAttr === "closed"
        ? rightAttr
        : panelSurface === "canvas" || panelSurface === "floating"
          ? panelSurface
          : "closed";

    const st = window.getComputedStyle(stage);
    const stageMetrics = {
      boxShadow: st.boxShadow,
      overflow: st.overflow,
      overflowX: st.overflowX,
      overflowY: st.overflowY,
      radii: {
        bl: px(st.borderBottomLeftRadius),
        br: px(st.borderBottomRightRadius),
        tl: px(st.borderTopLeftRadius),
        tr: px(st.borderTopRightRadius)
      }
    };

    const isOverflowClipped = stageMetrics.overflowX !== "visible" && stageMetrics.overflowY !== "visible";
    const hasStageShadow = stageMetrics.boxShadow !== "none" && stageMetrics.boxShadow !== "";
    const matchesPanelEdge = expectedPanelEdge && expectedPanelEdge !== "none" && stageMetrics.boxShadow === expectedPanelEdge;

    if (leftState === "open") {
      if (!isVisible(sidebar)) {
        violations.push(`${label}: data-left-panel="open" requires a visible .helpra-sidebar`);
      }
      if (stageMetrics.radii.tl < minRadius || stageMetrics.radii.bl < minRadius) {
        violations.push(
          `${label}: open left sidebar requires .helpra-stage left radii >= ${minRadius}px (got tl=${stageMetrics.radii.tl}px, bl=${stageMetrics.radii.bl}px)`
        );
      }
      if (!isOverflowClipped) {
        violations.push(`${label}: open left sidebar requires .helpra-stage overflow !== "visible" (got ${stageMetrics.overflow})`);
      }
      if (!matchesPanelEdge) {
        violations.push(
          `${label}: open left sidebar requires .helpra-stage boxShadow === --shadow-panel-edge (expected "${expectedPanelEdge}", got "${stageMetrics.boxShadow}")`
        );
      }
    } else {
      if (isVisible(sidebar)) {
        violations.push(`${label}: data-left-panel="closed" must hide .helpra-sidebar`);
      }
      if (stageMetrics.radii.tl !== 0 || stageMetrics.radii.bl !== 0) {
        violations.push(
          `${label}: data-left-panel="closed" requires .helpra-stage left radii === 0px (got tl=${stageMetrics.radii.tl}px, bl=${stageMetrics.radii.bl}px)`
        );
      }
    }

    let rightPanelMetrics = null;
    if (rightState === "canvas") {
      if (stageMetrics.radii.tr < minRadius || stageMetrics.radii.br < minRadius) {
        violations.push(
          `${label}: canvas right panel requires .helpra-stage right radii >= ${minRadius}px (got tr=${stageMetrics.radii.tr}px, br=${stageMetrics.radii.br}px)`
        );
      }
      if (!isOverflowClipped) {
        violations.push(`${label}: canvas right panel requires .helpra-stage overflow !== "visible"`);
      }
      if (!matchesPanelEdge) {
        violations.push(
          `${label}: canvas right panel requires .helpra-stage boxShadow === --shadow-panel-edge (expected "${expectedPanelEdge}", got "${stageMetrics.boxShadow}")`
        );
      }
      if (!rightPanel || !isVisible(rightPanel) || panelSurface !== "canvas") {
        violations.push(`${label}: data-right-panel="canvas" requires visible .helpra-right-panel[data-surface="canvas"]`);
      } else {
        const rp = window.getComputedStyle(rightPanel);
        rightPanelMetrics = {
          boxShadow: rp.boxShadow,
          radii: {
            bl: px(rp.borderBottomLeftRadius),
            br: px(rp.borderBottomRightRadius),
            tl: px(rp.borderTopLeftRadius),
            tr: px(rp.borderTopRightRadius)
          },
          surface: panelSurface
        };
        const { tl, tr, br, bl } = rightPanelMetrics.radii;
        if (tl !== 0 || tr !== 0 || br !== 0 || bl !== 0) {
          violations.push(`${label}: canvas .helpra-right-panel must have 0px radii (got ${JSON.stringify(rightPanelMetrics.radii)})`);
        }
        if (rp.boxShadow !== "none") {
          violations.push(`${label}: canvas .helpra-right-panel must have boxShadow === "none" (got "${rp.boxShadow}")`);
        }
      }
    } else if (rightState === "floating") {
      if (stageMetrics.radii.tr !== 0 || stageMetrics.radii.br !== 0) {
        violations.push(
          `${label}: floating right panel requires .helpra-stage right radii === 0px (got tr=${stageMetrics.radii.tr}px, br=${stageMetrics.radii.br}px)`
        );
      }
      if (!rightPanel || !isVisible(rightPanel) || panelSurface !== "floating") {
        violations.push(`${label}: data-right-panel="floating" requires visible .helpra-right-panel[data-surface="floating"]`);
      } else {
        const rp = window.getComputedStyle(rightPanel);
        rightPanelMetrics = {
          boxShadow: rp.boxShadow,
          radii: {
            bl: px(rp.borderBottomLeftRadius),
            br: px(rp.borderBottomRightRadius),
            tl: px(rp.borderTopLeftRadius),
            tr: px(rp.borderTopRightRadius)
          },
          surface: panelSurface
        };
        const { tl, tr, br, bl } = rightPanelMetrics.radii;
        if (tl < minRadius || tr < minRadius || br < minRadius || bl < minRadius) {
          violations.push(`${label}: floating .helpra-right-panel requires all 4 radii >= ${minRadius}px (got ${JSON.stringify(rightPanelMetrics.radii)})`);
        }
        if (!expectedLift || expectedLift === "none" || rp.boxShadow !== expectedLift) {
          violations.push(
            `${label}: floating .helpra-right-panel requires boxShadow === --shadow-lift (expected "${expectedLift}", got "${rp.boxShadow}")`
          );
        }
      }
    } else {
      if (stageMetrics.radii.tr !== 0 || stageMetrics.radii.br !== 0) {
        violations.push(
          `${label}: closed right panel requires .helpra-stage right radii === 0px (got tr=${stageMetrics.radii.tr}px, br=${stageMetrics.radii.br}px)`
        );
      }
      if (leftState === "closed" && hasStageShadow) {
        violations.push(`${label}: left="closed" + right="closed" requires .helpra-stage boxShadow === "none" (got "${stageMetrics.boxShadow}")`);
      }
    }

    snapshots.push({ label, leftState, rightPanel: rightPanelMetrics, rightState, stage: stageMetrics });
  });

  return { checked: shells.length, skipped: false, snapshots, viewportWidth, violations };
}

export async function checkShellCorners(page, options = {}) {
  const {
    allowMissingRoot = false,
    minRadius = 16,
    minViewportWidth = 900,
    rootSelector = ".helpra-shell",
    throwOnError = false
  } = options;

  const result = await page.evaluate(evaluateShellCornersInBrowser, {
    allowMissingRoot,
    minRadius,
    minViewportWidth,
    rootSelector
  });

  const payload = { ...result, ok: result.violations.length === 0 };
  if (throwOnError && !payload.ok) {
    throw new Error(`checkShellCorners failed (${payload.violations.length}):\n  - ${payload.violations.join("\n  - ")}`);
  }
  return payload;
}
