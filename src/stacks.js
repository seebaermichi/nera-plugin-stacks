// The feature: every page with `type: stack` in its frontmatter becomes an
// entry `{ content, meta }` of `app.stacks` (by key) and, with a
// `stack_group`, of `app.stackGroups` and `app.stackGroupsByLang`.
import { pageLang } from '@nera-static/plugin-utils/lang'
import { renderStack } from './render.js'

// The language key of a grouped stack on a site that sets no `lang` at all.
const NO_LANG = 'default'

/** How a warning names a stack page: its slug, else its title, else its href. */
const stackName = (meta) => meta.slug || meta.title || meta.href

/**
 * The `app.stacks` key of one stack page.
 *
 * An explicit `slug` wins and is used verbatim: no lowercasing, no space
 * replacement. Otherwise the key comes from the title: lowercased, spaces to
 * underscores, everything else left alone. This key is an object key sites
 * reference from their layouts, not a URL fragment, so it does not go
 * through `slugify()`; hyphenating would move every title-derived stack.
 *
 * Frontmatter is YAML, so a title can be a number, a boolean or (an unquoted
 * `title: 2024-05-01`) a date. Numbers and booleans are used as text. A
 * date, a mapping or a list would give a key nobody wants as public API, so
 * such a stack gets no key and a warning.
 *
 * @param {object} meta the page's frontmatter
 * @param {(msg: string) => void} warn
 * @returns {string | undefined}
 */
export function stackKey(meta, warn) {
    if (meta.slug) return meta.slug

    const { title } = meta
    if (title === null || title === undefined || title === '') return undefined

    if (typeof title === 'string' || typeof title === 'number' || typeof title === 'boolean') {
        return String(title).toLowerCase().replace(/ /g, '_')
    }

    const kind = title instanceof Date ? 'a date' : `an ${typeof title}`
    warn(
        `ignoring a stack whose title is ${kind} — set an explicit string \`slug\`, ` +
        'or quote the title, to include it.',
    )
    return undefined
}

/**
 * A page's `stack_group`. Only a non-empty string counts: the name is a key
 * sites reference from their layouts, so a list or a date is not turned into
 * one. Anything else that is set is reported, and the stack is ungrouped.
 *
 * @param {object} meta
 * @param {(msg: string) => void} warn
 * @returns {string | undefined}
 */
export function stackGroup(meta, warn) {
    const group = meta.stack_group
    if (group === null || group === undefined || group === '') return undefined
    if (typeof group === 'string') return group

    warn(`ignoring a non-string \`stack_group\` on stack "${stackName(meta)}" — use a plain string.`)
    return undefined
}

/**
 * A page's `stack_order`. Only a finite number counts; anything else that is
 * set is reported and sorts like no order.
 *
 * @param {object} meta
 * @param {(msg: string) => void} warn
 * @returns {number | undefined}
 */
export function stackOrder(meta, warn) {
    const order = meta.stack_order
    if (order === null || order === undefined) return undefined
    if (typeof order === 'number' && Number.isFinite(order)) return order

    warn(`ignoring a non-numeric \`stack_order\` on stack "${stackName(meta)}".`)
    return undefined
}

// Stacks with an order first, ascending; the rest after them. The sort is
// stable, so ties and stacks without an order keep build order.
function byStackOrder(a, b) {
    const orderA = a.order ?? Infinity
    const orderB = b.order ?? Infinity
    if (orderA === orderB) return 0
    return orderA < orderB ? -1 : 1
}

/**
 * The three keys the plugin adds to `app`, from the stack pages among
 * `pagesData`.
 *
 * - `stacks`: `{ [key]: stack }`. Keys are one namespace for the whole site;
 *   when two pages give the same key the later one wins, with a warning. A
 *   grouped stack is addressed through its group and enters `stacks` only
 *   with an explicit `slug`: a group usually holds the same section in
 *   several languages, whose title-derived keys would collide.
 * - `stackGroups`: `{ [group]: stack[] }`, ordered by `stack_order`.
 * - `stackGroupsByLang`: `{ [group]: { [lang]: stack[] } }`, the same split
 *   by the page's language (a page without `lang` has the site's, and
 *   `default` when the site sets none).
 *
 * Names from frontmatter are collected in Maps, so a key or group called
 * `constructor` or `toString` is a name like any other.
 *
 * @param {Array<{ content: string, meta?: object }>} pagesData
 * @param {{ lang?: unknown }} app
 * @param {(msg: string) => void} warn
 * @returns {{ stacks: object, stackGroups: object, stackGroupsByLang: object }}
 */
export function collectStacks(pagesData, app, warn) {
    const stacks = new Map()
    const grouped = new Map()

    for (const { content, meta } of pagesData) {
        if (meta?.type !== 'stack') continue

        const stack = { content: renderStack({ content, meta }, warn), meta }
        const group = stackGroup(meta, warn)

        if (group) {
            if (!grouped.has(group)) grouped.set(group, [])
            grouped.get(group).push({ stack, order: stackOrder(meta, warn) })
        }

        const key = group ? meta.slug : stackKey(meta, warn)
        if (!key) continue

        if (stacks.has(key)) {
            warn(
                `duplicate stack slug "${key}" — the later page overwrites the earlier one. ` +
                'Set an explicit `slug` to keep both.',
            )
        }
        stacks.set(key, stack)
    }

    const stackGroups = new Map()
    const stackGroupsByLang = new Map()

    for (const [group, entries] of grouped) {
        const ordered = entries.toSorted(byStackOrder).map(({ stack }) => stack)
        const byLang = new Map()

        for (const stack of ordered) {
            const lang = pageLang(stack.meta, app, NO_LANG)
            if (!byLang.has(lang)) byLang.set(lang, [])
            byLang.get(lang).push(stack)
        }

        stackGroups.set(group, ordered)
        stackGroupsByLang.set(group, Object.fromEntries(byLang))
    }

    return {
        stacks: Object.fromEntries(stacks),
        stackGroups: Object.fromEntries(stackGroups),
        stackGroupsByLang: Object.fromEntries(stackGroupsByLang),
    }
}
