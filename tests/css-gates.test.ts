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

describe("CSS Gate Reduced-Motion Value & Selector Grammar", () => {
  it("enforces cascade order, specificity, !important, and selector coverage for prefers-reduced-motion", async () => {
    const auditComponentCss = await loadAuditComponentCss();

    const forcedColorsGatedCss = `
      .demo-spin { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) and (forced-colors: active) {
        .demo-spin { animation: none; }
      }
    `;
    expect(auditComponentCss(forcedColorsGatedCss, "forced-colors.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    const earlierOrderCss = `
      @media (prefers-reduced-motion: reduce) {
        .demo-spin { animation: none; }
      }
      .demo-spin { animation: helpra-spin 1s linear infinite; }
    `;
    expect(auditComponentCss(earlierOrderCss, "earlier-order.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    const validLaterOrderCss = `
      .demo-spin { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .demo-spin { animation: none; }
      }
    `;
    expect(auditComponentCss(validLaterOrderCss, "valid-later.css")).toEqual([]);

    const validImportantEarlierCss = `
      @media (prefers-reduced-motion: reduce) {
        .demo-spin { animation: none !important; }
      }
      .demo-spin { animation: helpra-spin 1s linear infinite; }
    `;
    expect(auditComponentCss(validImportantEarlierCss, "valid-important.css")).toEqual([]);

    const higherSpecificityEarlierCss = `
      @media (prefers-reduced-motion: reduce) {
        .probe.probe { animation: none; }
      }
      .probe { animation: helpra-spin 1s linear infinite; }
    `;
    expect(auditComponentCss(higherSpecificityEarlierCss, "higher-spec-earlier.css")).toEqual([]);

    const reduceReenablesCss = `
      .probe { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .probe { animation: none; animation: helpra-spin 1s linear infinite; }
      }
    `;
    expect(auditComponentCss(reduceReenablesCss, "reduce-reenables.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    const baseImportantAnimCss = `
      .probe { animation: helpra-spin 1s linear infinite; animation-name: helpra-spin !important; }
      @media (prefers-reduced-motion: reduce) {
        .probe { animation: none; }
      }
    `;
    expect(auditComponentCss(baseImportantAnimCss, "base-important.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    const pseudoElementUniversalCss = `
      .probe::before { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        * { animation: none !important; }
      }
    `;
    expect(auditComponentCss(pseudoElementUniversalCss, "pseudo-universal.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    const escapedImportantBaseCss = `
      .probe { animation: 1s spin !\\69mportant; }
      @media (prefers-reduced-motion: reduce) {
        .probe { animation: none; }
      }
    `;
    expect(auditComponentCss(escapedImportantBaseCss, "escaped-important-base.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    const customPropQuotedSemicolonCss = `
      .probe { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .probe { --sample: "; animation: none;"; }
      }
    `;
    expect(auditComponentCss(customPropQuotedSemicolonCss, "quoted-semicolon.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    // Quoted whitespace in ordinary attribute selectors is preserved (`"a  b"` !== `"a b"`)
    const selectorQuotedWhitespaceCss = `
      .probe[data-x="a  b"] { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .probe[data-x="a b"] { animation: none; }
      }
    `;
    expect(auditComponentCss(selectorQuotedWhitespaceCss, "selector-quoted-ws.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );
  });

  it("enforces CSS Syntax 3 tokenization, Animations Level 1 slot grammar, range validity, and Easing Level 2 validation", async () => {
    const auditComponentCss = await loadAuditComponentCss();

    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) { .probe { animation: helpra-spin 1s linear none; } }
    `,
        "fill-mode-none.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) { .probe { animation: 3s none backwards; } }
    `,
        "slot-fill-mode-none.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    expect(auditComponentCss(`.probe { animation: 1s linear linear infinite; }`, "slot-duplicate-linear.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) { .probe { animation: 1s +2 none; } }
    `,
        "signed-iter-none.css"
      )
    ).toEqual([]);

    expect(auditComponentCss(`.probe { animation: 1s +2 spin; }`, "signed-iter-active.css")).toEqual(
      expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")])
    );

    expect(
      auditComponentCss(
        `
      .probe { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) { .probe { animation: -1e0s none; } }
    `,
        "negative-duration-discard.css"
      )
    ).toEqual(expect.arrayContaining([expect.stringContaining("[prefers-reduced-motion]")]));

    expect(
      auditComponentCss(
        `
      .probe-adj { animation: helpra-spin 1s linear infinite; }
      .probe-exp { animation: helpra-spin 1s linear infinite; }
      .probe-delay { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .probe-adj { animation: 1s+2 none; }
        .probe-exp { animation: 1e0s none; }
        .probe-delay { animation: 1s -200ms none; }
      }
    `,
        "valid-tokens-and-neg-delay.css"
      )
    ).toEqual([]);

    expect(
      auditComponentCss(
        `
      .probe-neg-iter { animation: helpra-spin 1s linear infinite; }
      .probe-three-times { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .probe-neg-iter { animation: 1s -2 none; }
        .probe-three-times { animation: 1s 2s 3s none; }
      }
    `,
        "invalid-range-reduce.css"
      )
    ).toHaveLength(2);

    expect(
      auditComponentCss(
        `
      .a { animation: 1s пульс infinite; }
      .b { animation: calc(1s) spin infinite; }
      .c { animation: 1\\73  spin; }
      .d { animation: 1s st\\65 ps(2) spin; }
      .e { animation: calc(var(--duration)) 2 spin; }
      .f { animation: 1s cubic-bezier(var(--ease-x), 0, 0, 1) spin; }
      .g { animation: 1s sp\\,in infinite; }
      .h { animation: 1s steps(calc(5 / 2), start) spin infinite; }
      .i { animation: 1s linear(0% 0, 100% 1) spin infinite; }
    `,
        "active-syntax-matrix.css"
      )
    ).toHaveLength(9);

    expect(
      auditComponentCss(
        `
      .p-steps0 { animation: helpra-spin 1s linear infinite; }
      .p-bezier { animation: helpra-spin 1s linear infinite; }
      .p-lin1 { animation: helpra-spin 1s linear infinite; }
      .p-linsplit { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .p-steps0 { animation: 1s steps(0) none; }
        .p-bezier { animation: 1s cubic-bezier(1.2, 0, 0, 1) none; }
        .p-lin1 { animation: 1s linear(0) none; }
        .p-linsplit { animation: 1s linear(0% 0 50%, 1) none; }
      }
    `,
        "invalid-easing-reduce.css"
      )
    ).toHaveLength(4);

    expect(
      auditComponentCss(
        `
      .p-steps2 { animation: helpra-spin 1s linear infinite; }
      .p-bezier { animation: helpra-spin 1s linear infinite; }
      .p-lin2 { animation: helpra-spin 1s linear infinite; }
      .p-linpctfirst { animation: helpra-spin 1s linear infinite; }
      @media (prefers-reduced-motion: reduce) {
        .p-steps2 { animation: 1s steps(2) none; }
        .p-bezier { animation: 1s cubic-bezier(0.2, 0, 0, 1) none; }
        .p-lin2 { animation: 1s linear(0, 1) none; }
        .p-linpctfirst { animation: 1s linear(0% 0, 100% 1) none; }
      }
    `,
        "valid-easing-reduce.css"
      )
    ).toEqual([]);
  });
});
