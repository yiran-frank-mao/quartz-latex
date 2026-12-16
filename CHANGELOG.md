# Changelog

## 1.1.4

### Patch Changes

- 8765360: The render engine (KaTeX, MathJax or Typst) is loaded the first time a page has maths, instead of all three whenever the plugin loads. MathJax sets itself up as it loads, which added about 0.2s to every build and to each of its worker threads, also on sites without maths or with another engine.

## 1.1.3

### Patch Changes

- 1dccf54: `customMacros` written in KaTeX's form, with a leading backslash (`{"\\R": "\\mathbb{R}"}`), now also work with the MathJax renderer.

## 1.1.2

### Patch Changes

- 977e432: KaTeX's stylesheet applies again on pages without maths of their own. Since 1.1.1 such pages linked it with `media="print"` and an `onload` handler that Quartz's renderer drops, so maths in transclusions, popovers and pages opened with SPA navigation was unstyled. The stylesheet is now preloaded there and applied by a small script (with a `<noscript>` link when scripts are off), and still blocks rendering only on pages with maths.

## 1.1.1

### Patch Changes

- b8468b3: KaTeX's stylesheet blocks rendering only on pages with maths of their own. On other pages it loads without blocking, still in time for maths shown in popovers, transclusions or after SPA navigation. It was render-blocking on every page, including the many without maths.

## 1.1.0

### Minor Changes

- f550a15: Rendered maths is in Obsidian's elements, which Obsidian themes style: `span.math.math-inline.is-loaded` around an inline formula and `div.math.math-block.is-loaded` around a display formula, with KaTeX, MathJax and Typst alike. Each formula is wrapped in a marker before rendering (the renderers replace only the formula itself), which gets Obsidian's classes after rendering.

## 1.0.2

### Patch Changes

- 03a8b99: The manifest declares the `customMacros` option, so option checks and Quartz Syncer know it.

## 1.0.1

### Patch Changes

- 3e4162a: Releases are published from GitHub Actions with npm trusted publishing, so each version on npm now carries provenance linking it to the commit and workflow that built it. No changes to the package itself.

## 1.0.0

### Major Changes

- Stable 1.0 release. All `@quartz-community/*` dependencies now use `^1.0.0` ranges.

  Pre-1.0 caret ranges pinned the minor version (`^0.2.1` means `>=0.2.1 <0.3.0`), so
  published fixes to shared packages could never be resolved by dependents. Moving the
  ecosystem to 1.0 makes caret ranges behave conventionally.

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Initial Quartz community plugin template.
