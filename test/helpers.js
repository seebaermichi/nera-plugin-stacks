import fs from 'node:fs'
import path from 'node:path'
import { useSiteCwd } from '@nera-static/test-utils'

export const ROOT = path.resolve(import.meta.dirname, '..')
export const VIEWS = path.join(ROOT, 'views')

/** Every file the plugin ships under views/, relative to it. */
export const TEMPLATES = ['stack-template.pug']

/** The shipped template's source. */
export const TEMPLATE = fs.readFileSync(path.join(VIEWS, 'stack-template.pug'), 'utf-8')

/** The shipped template as a `stack_layout` value in the site of `useLayouts`. */
export const LAYOUT = 'views/stack-template.pug'

/**
 * A stack page as core hands it to the hook.
 *
 * @param {object} meta frontmatter next to `type: stack`
 * @param {string} [content]
 * @returns {{ content: string, meta: object }}
 */
export const stackPage = (meta, content = '<p>content</p>') => ({
    content,
    meta: { type: 'stack', ...meta },
})

/**
 * A site root for the running test that holds the shipped template as
 * `views/stack-template.pug`, plus `files`. `stack_layout` is resolved from
 * `process.cwd()`, which this stubs.
 *
 * @param {Record<string, string>} [files]
 * @returns {string} the site root
 */
export const useLayouts = (files = {}) => useSiteCwd({ [LAYOUT]: TEMPLATE, ...files })

/**
 * A `warn` that collects its messages.
 *
 * @returns {{ (msg: string): void, messages: string[] }}
 */
export function collector() {
    const messages = []
    const warn = (msg) => messages.push(msg)
    warn.messages = messages
    return warn
}
