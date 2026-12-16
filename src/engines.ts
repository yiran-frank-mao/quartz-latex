import type { Root } from "hast";
import type { Processor } from "unified";
import type { VFile } from "vfile";
import { containsMath } from "./obsidian-math";

type EngineTransformer = (tree: Root, file: VFile) => unknown;
type EngineAttacher = (
  this: Processor,
  options: unknown,
) => EngineTransformer | void | Promise<EngineTransformer>;

/**
 * A render engine as a rehype plugin that imports the engine the first time a page has maths.
 * Importing all of them up front (MathJax sets itself up as it loads) took about 170ms of every
 * Quartz build and of each of its worker threads, even with another engine or no maths at all.
 * @internal Exported for testing.
 */
export const lazyEngine = (load: () => Promise<{ default: unknown }>) =>
  function (this: Processor, options: unknown) {
    let transformer: Promise<EngineTransformer | void> | undefined;
    return async (tree: Root, file: VFile): Promise<Root | undefined> => {
      if (!containsMath(tree)) return undefined;
      transformer ??= load().then((engine) =>
        (engine.default as EngineAttacher).call(this, options),
      );
      const transform = await transformer;
      const result = await transform?.(tree, file);
      // an engine may return a new tree instead of changing this one
      return result && typeof result === "object" && "type" in result
        ? (result as Root)
        : undefined;
    };
  };

export const katexEngine = lazyEngine(() => import("rehype-katex"));
export const mathjaxEngine = lazyEngine(() => import("./mathjax"));
export const typstEngine = lazyEngine(() => import("@myriaddreamin/rehype-typst"));
