import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeMathjax, {
  type Options as RehypeMathjaxOptions,
} from "@jajaperson/rehype-mathjax/svg";
import { mathjax } from "@mathjax/src/js/mathjax.js";
import type { MathJaxConfig } from "@mathjax/src/js/components/loader.js";
import { insert } from "@mathjax/src/js/util/Options.js";
import { TeX } from "@mathjax/src/js/input/tex.js";
import rehypeTypst from "@myriaddreamin/rehype-typst";
import type { QuartzTransformerPlugin } from "@quartz-community/types";
import type { KatexOptions } from "katex";
import { Fragment, h } from "preact";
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

interface MathjaxTexOptions {
  formatError?: NonNullable<RehypeMathjaxOptions["tex"]>["formatError"];
  packages?: string[] | { "[+]"?: string[]; "[-]"?: string[] };
  macros?: Record<string, string | unknown[]>;
  [key: string]: unknown;
}

interface MathjaxOptions {
  loader?: MathJaxConfig["loader"];
  tex?: MathjaxTexOptions;
  [key: string]: unknown;
}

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

async function prepareMathJax({ loader, tex, ...options }: MathjaxOptions) {
  const { packages, ...texOptions } = tex ?? {};

  // The source entry point shares the TeX and SVG registries used by rehype.
  // Load components without starting a global typesetting document.
  const { default: MathJax } = await import("@mathjax/src/source");
  const { combineConfig } = await import("@mathjax/src/js/components/global.js");
  const { load = [], ...config } = loader ?? {};
  combineConfig(MathJax.config.loader, config);
  MathJax.config.startup.output = "svg";
  await MathJax.loader.load("input/tex", "output/svg");
  await MathJax.loader.load(...load);

  // rehype replaces its package list, so apply [+] and [-] to MathJax's
  // standard TeX packages before handing it the options for each page.
  if (packages && !Array.isArray(packages)) {
    const defaults = { packages: MathJax.config.tex.packages as string[] };
    insert(defaults, { packages });
    return { ...options, tex: { ...texOptions, ...defaults } };
  }
  return { ...options, tex: packages ? { ...texOptions, packages } : texOptions };
}

const mathJaxPerPage = (options: MathjaxOptions) => {
  let ready: ReturnType<typeof prepareMathJax>;
  const transform: ReturnType<typeof rehypeMathjax> = async (tree, file) => {
    const prepared = await (ready ??= prepareMathJax(options));
    // The rehype plugin creates its TeX parser at setup. Start fresh for each page so
    // equation labels and numbering stay local when Quartz reuses the processor.
    const previousHandlers = new Set(mathjax.handlers);
    try {
      return rehypeMathjax(prepared)(tree, file);
    } finally {
      // The plugin registers an HTML handler and creates its document synchronously.
      // The document retains the handler's adaptor during asynchronous rendering.
      for (const handler of [...mathjax.handlers]) {
        if (!previousHandlers.has(handler)) mathjax.handlers.unregister(handler.item);
      }
    }
  };
  return transform;
};

export const Latex: QuartzTransformerPlugin<Partial<LatexOptions>> = (opts) => {
  const engine = opts?.renderEngine ?? "katex";
  const macros = opts?.customMacros ?? {};
  const renderer = (): ReturnType<
    NonNullable<ReturnType<QuartzTransformerPlugin>["htmlPlugins"]>
  > => {
    switch (engine) {
      case "katex": {
        return [[rehypeKatex, { output: "html", macros, ...(opts?.katexOptions ?? {}) }]];
      }
      case "typst": {
        return [[rehypeTypst, opts?.typstOptions ?? {}]];
      }
      default:
      case "mathjax": {
        return [
          [
            mathJaxPerPage,
            {
              ...(opts?.mathJaxOptions ?? {}),
              tex: {
                // Keep MathJax's SVG error output and allow callers to override it.
                formatError: TeX.OPTIONS.formatError,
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
