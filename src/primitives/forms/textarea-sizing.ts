export interface TextareaRows {
  readonly minRows: number;
  readonly maxRows: number;
}

export function resizeTextarea(textarea: HTMLTextAreaElement, { minRows, maxRows }: TextareaRows): void {
  const styles = textarea.ownerDocument.defaultView?.getComputedStyle(textarea);
  if (!styles) return;
  const pixels = (value: string) => Number.parseFloat(value) || 0;
  const padding = pixels(styles.paddingTop) + pixels(styles.paddingBottom);
  const border = pixels(styles.borderTopWidth) + pixels(styles.borderBottomWidth);
  const lineHeight = pixels(styles.lineHeight) || pixels(styles.fontSize) * 1.36;
  const box = styles.boxSizing === "border-box" ? padding + border : 0;
  const minHeight = Math.max(pixels(styles.minHeight), minRows * lineHeight + box);
  const cssMaxHeight = styles.maxHeight.endsWith("px") ? pixels(styles.maxHeight) : Infinity;
  const rowMaxHeight = Number.isFinite(maxRows) ? maxRows * lineHeight + box : Infinity;
  const maxHeight = Math.min(cssMaxHeight, rowMaxHeight);
  const scrollTop = textarea.scrollTop;
  textarea.style.height = "0px";
  textarea.style.overflowY = "hidden";
  const naturalHeight = textarea.scrollHeight - padding + box;
  const height = Math.max(minHeight, Math.min(maxHeight, naturalHeight));
  textarea.style.height = `${Math.ceil(height)}px`;
  textarea.style.overflowY = naturalHeight > height ? "auto" : "hidden";
  textarea.scrollTop = scrollTop;
}
