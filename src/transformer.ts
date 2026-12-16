import remarkMath from "remark-math";
import type { QuartzTransformerPlugin } from "@quartz-community/types";
import type { KatexOptions } from "katex";
import { Fragment, h } from "preact";
import { katexEngine, mathjaxEngine, typstEngine } from "./engines";
import type { MathjaxOptions } from "./mathjax";
import { markMath, obsidianMathClasses } from "./obsidian-math";

export const KATEX_CSS = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css";

/** The `<head>` link(s) for KaTeX's stylesheet; see `externalResources` below. */
export const katexStylesheet = (fileData: { hasMath?: boolean }) =>
  fileData?.hasMath
    ? h("link", { rel: "stylesheet", href: KATEX_CSS, "data-persist": true })
    : h(
        Fragment,
        null,
        h("link", { rel: "preload", as: "style", href: KATEX_CSS, "data-persist": true }),
        h(
          "noscript",
          { "data-persist": true },
          h("link", { rel: "stylesheet", href: KATEX_CSS, "data-persist": true }),
        ),
      );

/**
 * Applies KaTeX's stylesheet on pages without maths of their own, once per full page load.
 * A stylesheet added by a script does not block rendering; `data-persist` keeps it through
 * SPA navigation.
 */
export const applyKatexStylesheet = `(() => {
  const href = ${JSON.stringify(KATEX_CSS)};
  const linked = [...document.head.querySelectorAll('link[rel="stylesheet"]')].some(
    (link) => link.getAttribute("href") === href,
  );
  if (linked) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.setAttribute("data-persist", "");
  document.head.appendChild(link);
})();`;

interface TypstOptions {
  [key: string]: unknown;
}

export type Args = boolean | number | string | null;

interface MacroType {
  [key: string]: string | Args[];
}

export interface LatexOptions {
  renderEngine: "katex" | "mathjax" | "typst";
  customMacros: MacroType;
  katexOptions: Omit<KatexOptions, "macros" | "output">;
  mathJaxOptions: MathjaxOptions;
  typstOptions: TypstOptions;
}

/**
 * MathJax's `tex.macros` names have no backslash, KaTeX's do: `customMacros` are written in
 * KaTeX's form (`{"\\R": "\\mathbb{R}"}`), so strip one leading backslash for MathJax. Names
 * without one are kept as they are.
 */
const mathJaxMacros = (macros: MacroType): MacroType =>
  Object.fromEntries(
    Object.entries(macros).map(([name, value]) => [
      name.startsWith("\\") ? name.slice(1) : name,
      value,
    ]),
  );

export const Latex: QuartzTransformerPlugin<Partial<LatexOptions>> = (opts) => {
  const engine = opts?.renderEngine ?? "katex";
  const macros = opts?.customMacros ?? {};
  const renderer = (): ReturnType<
    NonNullable<ReturnType<QuartzTransformerPlugin>["htmlPlugins"]>
  > => {
    switch (engine) {
      case "katex": {
        return [[katexEngine, { output: "html", macros, ...(opts?.katexOptions ?? {}) }]];
      }
      case "typst": {
        return [[typstEngine, opts?.typstOptions ?? {}]];
      }
      default:
      case "mathjax": {
        return [
          [
            mathjaxEngine,
            {
              ...(opts?.mathJaxOptions ?? {}),
              tex: {
                ...(opts?.mathJaxOptions?.tex ?? {}),
                macros: { ...opts?.mathJaxOptions?.tex?.macros, ...mathJaxMacros(macros) },
              },
            },
          ],
        ];
      }
    }
  };
  return {
    name: "Latex",
    markdownPlugins() {
      return [remarkMath];
    },
    htmlPlugins() {
      // Obsidian's maths elements around each rendered formula (obsidian-math.ts).
      return [markMath, ...renderer(), obsidianMathClasses];
    },
    externalResources() {
      switch (engine) {
        case "katex":
          return {
            // KaTeX's stylesheet blocks rendering only on pages with maths of their own.
            // Elsewhere it is preloaded and applied by a small script (Preact drops `on*`
            // attributes, so the `media="print"` + `onload` trick cannot be used), with a
            // `<noscript>` link for transclusions when scripts are off. Both stylesheets
            // are `data-persist`, so they survive SPA navigation and also style maths that
            // arrives later: in popovers, transclusions, or pages opened with SPA navigation.
            css: [],
            additionalHead: [katexStylesheet],
            js: [
              {
                script: applyKatexStylesheet,
                loadTime: "afterDOMReady",
                contentType: "inline",
              },
              {
                src: "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/copy-tex.min.js",
                loadTime: "afterDOMReady",
                contentType: "external",
              },
            ],
          };
      }
    },
  };
};
