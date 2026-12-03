const allowedSchemes = new Set(["http:", "https:", "mailto:", "tel:"]);

/** Preserve relative destinations without allowing a scheme or authority to hide in whitespace. */
export function sanitizeSafeHref(href?: string): string | undefined {
  const value = href?.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim();
  if (!value || value.startsWith("\\") || /^\/[\\/]/.test(value)) return undefined;

  try {
    // A fixed base validates relative links during SSR without changing their destination.
    const { protocol } = new URL(value, "https://example.invalid/");
    return allowedSchemes.has(protocol) ? value : undefined;
  } catch {
    return undefined;
  }
}
