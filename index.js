// @nera-static/plugin-stacks — reusable content blocks ("stacks") written
// as Markdown pages.
//
// `getAppData` collects every page with `type: stack` in its frontmatter
// into `app.stacks` (by key), `app.stackGroups` and `app.stackGroupsByLang`
// (ordered lists per `stack_group`), each rendered through its
// `stack_layout` when it names one. The plugin has no config file.
import { createLogger } from '@nera-static/plugin-utils/log'
import { collectStacks } from './src/stacks.js'

const log = createLogger('plugin-stacks')

export function getAppData({ app = {}, pagesData = [] } = {}) {
    const pages = Array.isArray(pagesData) ? pagesData : []

    return { ...app, ...collectStacks(pages, app, log.warn) }
}
