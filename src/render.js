// A stack's content: the page's own HTML, or that HTML rendered through the
// Pug file its frontmatter names as `stack_layout`.
import fs from 'node:fs'
import path from 'node:path'
import beautify from 'js-beautify'
import pug from 'pug'

// The defaults of the `pretty` package, which this plugin used up to 2.4.0:
// calling js-beautify 2 directly keeps the output and drops the deprecated
// `glob@10` that `pretty` pulled in through js-beautify 1. Core made the same
// swap in 4.16.1.
const HTML_FORMAT = {
    unformatted: ['code', 'pre', 'em', 'strong', 'span'],
    indent_inner_html: true,
    indent_char: ' ',
    indent_size: 2,
}

/**
 * The content of one stack page. Without a `stack_layout` it is the page's
 * `content` as it came. With one, the layout is compiled and called with
 * `{ stack: { meta, content } }`, and the result is formatted.
 *
 * `stack_layout` is a path from the project root (`process.cwd()`), not from
 * the views folder. A layout that is missing, does not compile or throws
 * while rendering is reported through `warn` with its path, and the page's
 * own content is returned: one bad layout does not take the build down.
 *
 * @param {{ content: string, meta: object }} page
 * @param {(msg: string) => void} warn
 * @returns {string}
 */
export function renderStack({ content, meta }, warn) {
    if (!meta.stack_layout) return content

    const layoutPath = path.resolve(process.cwd(), meta.stack_layout)

    if (!fs.existsSync(layoutPath)) {
        warn(`stack layout not found: ${layoutPath}`)
        return content
    }

    try {
        const template = pug.compileFile(layoutPath)
        return beautify.html(template({ stack: { meta, content } }), HTML_FORMAT)
    } catch (error) {
        warn(`failed to render stack layout ${layoutPath}: ${error.message}`)
        return content
    }
}
