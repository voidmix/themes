import { COLOR_SCHEME_MEDIA } from "./server.js";
import type { ObserveThemeOptions } from "./types.js";

const DEFAULT_OBSERVED_ATTRIBUTES = ["class", "data-theme", "style"];

/**
 * Observe theme changes affecting `element` — including ancestor attribute mutations
 * (crossing ShadowRoot boundaries) as well as OS `prefers-color-scheme` changes.
 * Useful for redrawing Canvas, WebGL, SVG, or chart components when the effective palette changes.
 */
export function observeTheme(
  element: Element,
  onChange: () => void,
  options?: ObserveThemeOptions,
): () => void {
  const attributeFilter = options?.attributes ?? DEFAULT_OBSERVED_ATTRIBUTES;
  const observer = new MutationObserver(onChange);
  for (let node: Element | null = element; node; ) {
    observer.observe(node, { attributes: true, attributeFilter });
    const root: Node = node.getRootNode();
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  const media = element.ownerDocument.defaultView?.matchMedia(COLOR_SCHEME_MEDIA);
  media?.addEventListener("change", onChange);
  return () => {
    media?.removeEventListener("change", onChange);
    observer.disconnect();
  };
}
