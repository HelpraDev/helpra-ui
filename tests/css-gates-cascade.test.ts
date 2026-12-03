import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(testsDir, "..");

async function loadAuditComponentCss() {
  const gateModulePath = path.join(rootDir, "scripts/check-css-gates.mjs");
  const { auditComponentCss } = (await import(`file://${gateModulePath}`)) as {
    auditComponentCss: (raw: string, rel?: string) => string[];
  };
  return auditComponentCss;
}

describe("CSS Gate Cascade Layers, @scope Proximity, Media Types & Partial-Order Soundness", () => {
  it("enforces CSS Cascade Level 5 hierarchical @layer order, escapes, anonymous symbols, and reserved keywords", async () => {
    const auditComponentCss = await loadAuditComponentCss();

    // Layered normal reduce override vs unlayered base -> rejected
    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      @layer low {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "layer-low-reduce.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    // Nested parent-vs-child @layer: parent beats child for normal, reverses for !important
    expect(
      auditComponentCss(
        `
      @layer a {
        .probe { animation: helpra-spin 1s linear infinite; }
        @layer b {
          @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
        }
      }
    `,
        "layer-parent-vs-child-normal.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    expect(
      auditComponentCss(
        `
      @layer a {
        .probe { animation: helpra-spin 1s linear infinite !important; }
        @layer b {
          @media (prefers-reduced-motion: reduce) { .probe { animation: none !important; } }
        }
      }
    `,
        "layer-parent-vs-child-important.css"
      )
    ).toEqual([]);

    // Sibling sublayers: @layer a.second beats @layer a.first
    expect(
      auditComponentCss(
        `
      @layer a.first, a.second;
      @layer a.second { .probe { animation: helpra-spin 1s linear infinite; } }
      @layer a.first {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "layer-sibling-sublayers-fail.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    expect(
      auditComponentCss(
        `
      @layer a.first, a.second;
      @layer a.first { .probe { animation: helpra-spin 1s linear infinite; } }
      @layer a.second {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "layer-sibling-sublayers-pass.css"
      )
    ).toEqual([]);

    // Escaped @layer name `l\6f w` decodes to `low`
    expect(
      auditComponentCss(
        `
      @layer l\\6f w { .probe { animation: helpra-spin 1s linear infinite; } }
      @layer low {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "layer-escaped-name.css"
      )
    ).toEqual([]);

    // Anonymous @layer uses unique Symbol and NEVER collides with author `@layer __anon_0`
    expect(
      auditComponentCss(
        `
      @layer __anon_0;
      @layer { .probe { animation: helpra-spin 1s linear infinite; } }
      @layer __anon_0 {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "layer-anon-vs-author-name.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    // CSS-wide reserved keyword `@layer initial` is invalid and discarded completely
    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      @layer initial {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none !important; } }
      }
    `,
        "layer-reserved-initial.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));
  });

  it("enforces sound partial-order dominance (no unknown-layer winner drop) and conditional layer tainting", async () => {
    const auditComponentCss = await loadAuditComponentCss();

    // False @supports / conditional @media layer pre-introduction taints sibling order
    expect(
      auditComponentCss(
        `
      @supports (display: not-a-display-value) { @layer high; }
      @layer low, high;
      @layer high { .probe { animation: helpra-spin 1s linear infinite; } }
      @layer low {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "false-supports-layer-order.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    expect(
      auditComponentCss(
        `
      @media (min-width: 1px) { @layer a; }
      @layer b, a;
      @layer b { .probe { animation: helpra-spin 1s linear infinite; } }
      @layer a {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "conditional-media-layer-taint.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    // Partial-order non-drop: tainted layer `u` active rule MUST NOT let a disable in `u` falsely cover base rule in `a`!
    expect(
      auditComponentCss(
        `
      @media (min-width: 1px) { @layer u; }
      @layer a, u;
      @layer a { .probe { animation: helpra-spin 1s linear infinite; } }
      @layer u { .probe { animation: helpra-bounce 1s linear infinite; } }
      @layer u {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "partial-order-unknown-layer-non-drop.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));
  });

  it("enforces @media branch/type coverage, @supports gating, and @scope proximity without invented nesting advantage", async () => {
    const auditComponentCss = await loadAuditComponentCss();

    // Unconditional base vs @supports-gated reduce -> rejected
    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      @supports (display: not-a-display-value) {
        @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
      }
    `,
        "supports-gated-reduce.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    // Comma-separated @media list with active `screen` branch MUST NOT be skipped
    expect(
      auditComponentCss(
        `
      @media (prefers-reduced-motion: no-preference) and (min-width: 1px), screen {
        .probe { animation: helpra-spin 1s linear infinite; }
      }
    `,
        "media-comma-active-branch.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    // Media type coverage: `screen`-only reduce NEVER covers `all` or `print` base branches
    expect(
      auditComponentCss(
        `
      .probe-all { animation: helpra-spin 1s linear infinite; }
      @media print { .probe-print { animation: helpra-spin 1s linear infinite; } }
      @media screen and (prefers-reduced-motion: reduce) {
        .probe-all, .probe-print { animation: none; }
      }
    `,
        "media-screen-vs-all-print.css"
      )
    ).toHaveLength(2);

    // Omitted/`all` reduce media type DOES cover `screen` and `print`
    expect(
      auditComponentCss(
        `
      @media screen { .probe-screen { animation: helpra-spin 1s linear infinite; } }
      @media print { .probe-print { animation: helpra-spin 1s linear infinite; } }
      @media (prefers-reduced-motion: reduce) {
        .probe-screen, .probe-print { animation: none; }
      }
    `,
        "media-all-covers-screen-print.css"
      )
    ).toEqual([]);

    // Case-distinct @scope (.Section) vs (.section) and quoted whitespace preservation
    expect(
      auditComponentCss(
        `
      @scope (.Section) { .probe-case { animation: helpra-spin 1s linear infinite; } }
      @scope (.section) { @media (prefers-reduced-motion: reduce) { .probe-case { animation: none; } } }
      @scope ([data-a="x  y"]) { .probe-ws { animation: helpra-spin 1s linear infinite; } }
      @scope ([data-a="x y"]) { @media (prefers-reduced-motion: reduce) { .probe-ws { animation: none; } } }
    `,
        "scope-case-and-quoted-ws.css"
      )
    ).toHaveLength(2);

    // @scope proximity: scoped base beats equally specific unscoped normal reduce; !important wins
    expect(
      auditComponentCss(
        `
      @scope (.Card) { .probe { animation: helpra-spin 1s linear infinite; } }
      @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
    `,
        "scope-vs-unscoped-normal.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    expect(
      auditComponentCss(
        `
      @scope (.Card) { .probe { animation: helpra-spin 1s linear infinite; } }
      @media (prefers-reduced-motion: reduce) { .probe { animation: none !important; } }
    `,
        "scope-vs-unscoped-important.css"
      )
    ).toEqual([]);

    // No invented proximity for duplicate nested `@scope`: earlier nested duplicate `@scope` MUST NOT beat later base
    expect(
      auditComponentCss(
        `
      @scope (.Card) {
        @scope (.Card) {
          @media (prefers-reduced-motion: reduce) { .probe { animation: none; } }
        }
        .probe { animation: helpra-spin 1s linear infinite; }
      }
    `,
        "duplicate-nested-scope-no-advantage.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    // 1. Separate valid reductions for `.probe` and `.probe:hover` BOTH pass cleanly
    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      .probe:hover { animation: helpra-bounce 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .probe { animation: none; }
        .probe:hover { animation: none; }
      }
    `,
        "separate-probe-and-hover-reduce.css"
      )
    ).toEqual([]);

    // 2. Exact same opaque media branch (`@media not screen`) + prefers-reduced-motion: reduce matches cleanly
    expect(
      auditComponentCss(
        `
      @media not screen {
        .probe { animation: helpra-spin 1s linear infinite; }
      }
      @media not screen {
        @media (prefers-reduced-motion: reduce) {
          .probe { animation: none; }
        }
      }
    `,
        "exact-opaque-media-branch.css"
      )
    ).toEqual([]);

    // 3. Legacy CSS2 single-colon pseudo-element `:before` is NOT covered by universal `* { animation: none !important }`
    expect(
      auditComponentCss(
        `
      .probe:before { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        * { animation: none !important; }
      }
    `,
        "legacy-single-colon-before.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    // 4. Strict CSS Cascade 5 layer-name adjacency: whitespace around `.` (`@layer extra . nested`) is invalid & discarded
    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      @layer extra . nested {
        @media (prefers-reduced-motion: reduce) {
          .probe { animation: none !important; }
        }
      }
    `,
        "invalid-spaced-dotted-layer.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));
  });
});
