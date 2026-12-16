import type { Options as RehypeMathjaxOptions } from "@jajaperson/rehype-mathjax/svg";
import type { MathJaxConfig } from "@mathjax/src/js/components/loader.js";

interface MathjaxTexOptions {
  formatError?: NonNullable<RehypeMathjaxOptions["tex"]>["formatError"];
  packages?: string[] | { "[+]"?: string[]; "[-]"?: string[] };
  macros?: Record<string, string | unknown[]>;
  [key: string]: unknown;
}

export interface MathjaxOptions {
  loader?: MathJaxConfig["loader"];
  tex?: MathjaxTexOptions;
  [key: string]: unknown;
}

async function prepareMathJax({ loader, tex, ...options }: MathjaxOptions) {
  const { TeX } = await import("@mathjax/src/js/input/tex.js");
  // Keep MathJax's SVG error output and allow callers to override it.
  const { packages, ...texOptions } = { formatError: TeX.OPTIONS.formatError, ...tex };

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
    const { insert } = await import("@mathjax/src/js/util/Options.js");
    const defaults = { packages: MathJax.config.tex.packages as string[] };
    insert(defaults, { packages });
    return { ...options, tex: { ...texOptions, ...defaults } };
  }
  return { ...options, tex: packages ? { ...texOptions, packages } : texOptions };
}

// Keep runtime imports dynamic even when tsup bundles this module into dist/index.js.
export default async function mathJaxPerPage(options: MathjaxOptions) {
  const { default: rehypeMathjax } = await import("@jajaperson/rehype-mathjax/svg");
  const { mathjax } = await import("@mathjax/src/js/mathjax.js");
  const prepared = await prepareMathJax(options);
  const transform: ReturnType<typeof rehypeMathjax> = (tree, file) => {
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
}
