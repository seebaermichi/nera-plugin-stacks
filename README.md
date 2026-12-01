# @nera-static/plugin-stacks

[![Test](https://github.com/seebaermichi/nera-plugin-stacks/actions/workflows/test.yml/badge.svg)](https://github.com/seebaermichi/nera-plugin-stacks/actions/workflows/test.yml)
[![npm version](https://img.shields.io/npm/v/@nera-static/plugin-stacks)](https://www.npmjs.com/package/@nera-static/plugin-stacks)

A plugin for the [Nera](https://github.com/seebaermichi/nera) static site generator that turns Markdown pages into reusable content blocks ("stacks"). A stack can be placed in any view, alone or as part of an ordered group, and rendered through a template of its own.

📖 **Documentation:** [nera.js.org](https://nera.js.org)

## ✨ Features

-   Reusable blocks written as Markdown pages in `pages/`
-   Every stack available in every view as `app.stacks[<key>]`
-   Ordered lists of stacks, also per language, as `app.stackGroups` and `app.stackGroupsByLang`
-   An optional Pug template per stack (`stack_layout`), with the whole frontmatter at hand
-   A default template to publish into your site, with BEM class names
-   No config file: a stack is set up in its own frontmatter
-   One bad stack never stops the build: it is named in a warning

## 🚀 Installation

```bash
nera add stacks
```

`nera add` installs the package and publishes the default template (see [Template Publishing](#️-template-publishing)). There is no config file to copy. By hand:

```bash
npm install @nera-static/plugin-stacks
npx nera-stacks
```

Nera detects the plugin and applies it during `nera build`.

## 🧩 Usage

### What makes a page a stack

A stack is any Markdown file in `pages/` whose frontmatter sets **`type: stack`** and gives a `slug`, a `title` or a `stack_group`. The marker is an exact match: a page without it is invisible to this plugin, which is the usual reason `app.stacks` comes back empty.

```markdown
---
title: Reusable Stack
slug: basic_stack
type: stack
---
Some content that will be reused in various templates.
```

Place it in any view:

```pug
!= app.stacks.basic_stack.content
```

Two consequences worth knowing:

-   **Give stack pages no `layout`.** Nera renders a page to `public/` only if its frontmatter has one, so a stack without `layout` stays a fragment and is not also published as a page of its own. Add a `layout` only if you want both. `nera validate` and `nera build --check` (`@nera-static/validate` 1.6.1 or later) know this: they do not warn `layout-missing` for a page with `type: stack`.
-   **Stack pages are still ordinary pages.** They stay in the page list every other plugin sees, so they can be counted by `plugin-statistics`, indexed by `plugin-search` or listed by a navigation plugin. Exclude them there if fragments should not show up in menus or search results.

### Stack with a layout

```markdown
---
title: Stack with layout
description: A reusable section
slug: stack_with_template
type: stack
stack_layout: theme/views/stacks/stack-layout.pug
---

### Hello Stack

This will be rendered with a layout.
```

`stack_layout` is a file path from your **project root** (where you run `nera build`), not from the views folder. On a site scaffolded with `nera new`, whose views live in `theme/views/`, it starts with `theme/`; on an older site that renders from a root `views/` folder, drop the `theme/` prefix.

The layout is a Pug file that gets one variable, `stack`, with the page's frontmatter as `stack.meta` and its rendered Markdown as `stack.content`:

```pug
section.stack
  header.stack__header
    h2.stack__title #{ stack.meta.title }
    p.stack__description #{ stack.meta.description }
  article.stack__content
    | !{ stack.content }
```

If a `stack_layout` is missing or fails to render, the plugin warns with the path and uses the stack's own content, so the build goes on.

## ⚙️ Configuration

None. The plugin has no config file and reads nothing from `config/`: a stack is set up in the frontmatter of its page only.

| Frontmatter key | Value | Meaning |
|---|---|---|
| `type` | `stack` | Marks the page as a stack. Required. |
| `slug` | text | The key in `app.stacks`, used as written. |
| `title` | text | The key in `app.stacks` when there is no `slug`: lowercased, spaces to underscores. |
| `stack_layout` | path from the project root | A Pug file the stack is rendered through. |
| `stack_group` | text | The group the stack belongs to (see [Stack groups](#stack-groups)). |
| `stack_order` | number | The stack's position in its group. |
| `lang` | text | The language a grouped stack is filed under; the site's `lang` when missing. |

Every other key (`description`, your own) is kept and reaches the views and the layout as `meta`.

## Stack keys

Each stack is `app.stacks[<key>]`. The key is the `slug` from the frontmatter when there is one; otherwise it comes from the title, lowercased and with spaces replaced by **underscores**: `title: My Great Stack` becomes `app.stacks.my_great_stack`.

This key is a data contract you reference from your own layouts, not an HTML anchor, so the underscore convention is deliberate and will not change. Set an explicit `slug` if you want something else.

Four details that are easy to trip over:

-   **Only spaces are replaced.** Punctuation and accents survive, lowercased, so `title: Hero: Big! Block` becomes the key `hero:_big!_block`. That is a valid object key but no identifier, so it can only be read as `app.stacks['hero:_big!_block']`. Set an explicit `slug` for a title with punctuation.
-   **An explicit `slug` is used exactly as written**: no lowercasing, no space replacement. `slug: my slug` gives the key `my slug`.
-   **Keys are one namespace for the whole site.** Two stacks with the same key become one: the later page in build order wins, and the plugin warns. Set an explicit `slug` to keep both.
-   **A title that is no text.** Frontmatter is YAML, so `title: 2024` is a number and an unquoted `title: 2024-05-01` is a date. Numbers and booleans are used as keys (`2024`, `true`). A date, a list or a mapping gives no sensible key, so the stack is left out with a warning: quote the value or set an explicit `slug`.

## Stack groups

Some sections are a list of blocks: the feature grid on a homepage, a row of testimonials, a pricing table. Give each block its own stack page and put them into the same **`stack_group`**; **`stack_order`** sets their order:

```markdown
---
type: stack
stack_group: home_features
stack_order: 1
lang: en
title: Markdown in, HTML out
---
Author content in Markdown. Inline `code` and [links](/docs/) work as usual.
```

The plugin then writes two more keys:

-   **`app.stackGroups[<group>]`**: every stack of the group, ordered.
-   **`app.stackGroupsByLang[<group>][<lang>]`**: the same, split by language. A stack without `lang` belongs to the site's language (`lang` in `config/app.yaml`), or to `default` when the site sets none. A language is trimmed, and a `lang` that is blank or no text counts as missing.

Each entry has the same `{ content, meta }` shape as an `app.stacks` entry, so a template loops over it directly:

```pug
- const features = app.stackGroupsByLang.home_features?.[meta.lang || app.lang] || []
each feature, i in features
  .feature
    h2.feature__title #{ feature.meta.title }
    .feature__body!= feature.content
```

On a site with one language, `each feature in app.stackGroups.home_features || []` is enough.

The rules:

-   **Order.** Stacks with a numeric `stack_order` come first, ascending; stacks without one follow in build order, as do ties. A `stack_order` that is no number (also a quoted one, `"2"`) is ignored with a warning.
-   **Grouped stacks stay out of `app.stacks`** unless they set an explicit `slug`. They are addressed through their group, and the same section in three languages would otherwise give three times the same title-derived key. For the same reason a grouped stack needs neither `slug` nor `title`.
-   **The group name is used as written** as the key, like an explicit `slug`. Use an identifier (`home_features`) if you want dot access. A `stack_group` that is no string is ignored with a warning, and the stack is treated as ungrouped.
-   `stack_layout` works on grouped stacks exactly as on single ones.

## 🛠️ Template Publishing

```bash
npx nera-stacks
```

copies one file:

```
theme/views/vendor/plugin-stacks/
└── stack-template.pug
```

The destination is **theme-aware**: with a `theme/` folder (what `nera new` scaffolds) it is under `theme/views/`, and on an older site without one it is the root `views/vendor/plugin-stacks/`.

Publishing **skips** when `…/vendor/plugin-stacks/` already exists, also when you deleted the file inside it, so your edits are never overwritten, and so **upgrading the plugin never updates your published template**. To pull in the current one, discarding your changes to it:

```bash
npx nera-stacks --force
```

Name it in a stack's frontmatter by its path from the project root:

```yaml
stack_layout: theme/views/vendor/plugin-stacks/stack-template.pug
```

## 🎨 Styling

The template uses BEM class names and ships no CSS:

```css
.stack { }               /* the <section> */
.stack__header { }       /* the <header> */
.stack__title { }        /* the <h2> with the title */
.stack__description { }  /* the <p> with the description */
.stack__content { }      /* the <article> with the content */
```

These class names are a **public contract**. You style them from your own CSS, so renaming one is a breaking change that only ships in a major version.

`.stack__description` is always written, so a stack without `description` gets an empty `<p class="stack__description">`. Set a description, style the empty case, or guard the line in your published copy of the template.

## 📊 Generated Output

`getAppData` adds three keys to `app` and keeps everything else of it. `app.stacks` holds each stack by its key, with its `content` and its whole frontmatter as `meta`:

```js
app.stacks = {
    basic_stack: {
        // the stack_layout's output when the stack names one, otherwise the
        // page's own Markdown as HTML
        content: '<section class="stack">…</section>',
        // every frontmatter key, your own included
        meta: { type: 'stack', title: 'Reusable Stack', slug: 'basic_stack', … },
    },
}
```

Grouped stacks (see [Stack groups](#stack-groups)) are in two more keys, as the same entries, ordered:

```js
app.stackGroups = { home_features: [{ content, meta }, …] }
app.stackGroupsByLang = { home_features: { en: [ … ], de: [ … ] } }
```

All three are `{}` when no page fills them.

Rendering a stack through the shipped template produces:

```html
<section class="stack">
  <header class="stack__header">
    <h2 class="stack__title">T</h2>
    <p class="stack__description">D</p>
  </header>
  <article class="stack__content">
    <p>hi</p>
  </article>
</section>
```

Without a `stack_layout`, `content` is the page's rendered Markdown and carries no `.stack` markup at all.

### Plugin order

A stack is a copy taken at the moment this plugin runs. Plugins run in alphabetical order by default, so the stack has what the plugins before `plugin-stacks` did to its page, and lacks the work of every plugin whose name sorts after it. When a stack should carry such a plugin's work too, let this one run last, with its package name minus the `@nera-static/` scope in `config/plugin-order.yaml`:

```yaml
plugin-order:
    - end:
          - plugin-stacks
```

A name the build does not know, `stacks` for instance, is skipped without a warning, and the order stays alphabetical. Where `end:` already has entries, their sequence is the run order: put `plugin-stacks` after the plugins whose work the stacks need.

## ⚠️ Warnings

Each problem prints one line and the build goes on:

```text
⚠️ plugin-stacks: stack layout not found: /path/to/site/theme/views/stacks/box.pug
⚠️ plugin-stacks: failed to render stack layout /path/to/site/theme/views/stacks/box.pug: …
⚠️ plugin-stacks: ignoring a stack whose title is a date — set an explicit string `slug`, or quote the title, to include it.
⚠️ plugin-stacks: ignoring a non-string `stack_group` on stack "Pricing" — use a plain string.
⚠️ plugin-stacks: ignoring a non-numeric `stack_order` on stack "Pricing".
⚠️ plugin-stacks: duplicate stack slug "intro" — the later page overwrites the earlier one. Set an explicit `slug` to keep both.
```

The first two keep the stack, with its own content instead of the layout's; the second ends with Pug's message. The third leaves the stack out of `app.stacks`. A stack is named by its `slug`, else its `title`, else its `href`.

## 🧩 Compatibility

-   **Nera**: v4.1.0 or later (the engine is `@nera-static/core` since 4.9; before that it was the cloned generator). The plugin reads page frontmatter only and needs no particular 4.x release. The `theme/` folder layout of the examples, what `nera new` scaffolds, needs v4.6.0 or later.
-   **Node.js**: 22.12.0 or later, whichever Nera version runs the plugin. `@nera-static/core` declares the same floor since 4.17.0. On Node 22 before 22.22.2, `npm install` prints `npm warn EBADENGINE` for `nopt` and `abbrev`, which `js-beautify` 2 brings for its command-line tool; the plugin never uses them.
-   **`@nera-static/plugin-utils`**: `^1.10.0`, which brings the shared logger and language helpers.
-   **Plugin API**: `getAppData()` writes `app.stacks`, `app.stackGroups` and `app.stackGroupsByLang`. A stack holds its page's content and frontmatter as they are when the plugin runs: what a plugin earlier in the order did to the page is in the stack, what a later one does is not. See [Plugin order](#plugin-order).
-   **Stack groups**: since 2.4.0.

## 🧪 Development

```bash
npm install
npm test
npm run lint
```

`npm test` runs the suite once, `npm run test:watch` in watch mode. `npm run lint` runs [`nera-stan`](https://www.npmjs.com/package/@nera-static/stan), the Nera style check. The tests cover the keys, groups and order, the rendering through a layout (with the exact formatted output), the hook, the publish command and a throwaway site built with the real `@nera-static/core` in a temp directory.

## 🤝 Contributing

See the [Nera contributing guide](https://github.com/seebaermichi/nera/blob/main/CONTRIBUTING.md) and the [style guide](https://nera.js.org/docs/style-guide/). For this repo: bump the version and update `CHANGELOG.md` in the same commit as the change, and treat the frontmatter keys, the three `app.stack…` keys, the key convention (lowercase, spaces to underscores), the template markup and its BEM class names as public contract, so changing any of them is a major release. Releases publish from CI on a pushed `v*` tag.

## 📦 License

MIT, see [LICENSE](LICENSE).
