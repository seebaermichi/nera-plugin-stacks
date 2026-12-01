import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderStack } from '../src/render.js'
import { collector, LAYOUT, ROOT, stackPage, useLayouts } from './helpers.js'

const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf-8')

// The first ```html block after `heading` in the README.
const readmeBlock = (heading) => README.split(heading)[1].match(/```html\n([\s\S]*?)```/)[1]

describe('renderStack without a stack_layout', () => {
    it('returns the page content as it came', () => {
        const warn = collector()

        expect(renderStack(stackPage({ title: 'Plain' }, '<h3>Plain</h3>\n\n<p>x</p>'), warn)).toBe(
            '<h3>Plain</h3>\n\n<p>x</p>',
        )
        expect(warn.messages).toEqual([])
    })
})

describe('renderStack through the shipped template', () => {
    // Markup and class names are the public contract a site styles against.
    it('renders the markup the README shows under Generated Output', () => {
        useLayouts()
        const warn = collector()
        const html = renderStack(stackPage({ title: 'T', description: 'D', stack_layout: LAYOUT }, '<p>hi</p>'), warn)

        expect(`${html}\n`).toBe(readmeBlock('Rendering a stack through the shipped template produces'))
        expect(warn.messages).toEqual([])
    })

    // The README's Styling section says so.
    it('writes an empty description paragraph for a stack without description', () => {
        useLayouts()

        expect(renderStack(stackPage({ title: 'T', stack_layout: LAYOUT }), collector())).toContain(
            '<p class="stack__description"></p>',
        )
    })

    it('escapes title and description, and writes the content as HTML', () => {
        useLayouts()
        const html = renderStack(
            stackPage({ title: 'A & <b>', description: '"D"', stack_layout: LAYOUT }, '<em>raw</em>'),
            collector(),
        )

        expect(html).toContain('<h2 class="stack__title">A &amp; &lt;b&gt;</h2>')
        expect(html).toContain('<p class="stack__description">&quot;D&quot;</p>')
        expect(html).toContain('<em>raw</em>')
    })

    // Pins the formatter's exact output, so swapping or upgrading it cannot
    // change a stack's `content` unnoticed. The fixture puts extra
    // whitespace inside every tag the formatter leaves unformatted (`em`,
    // `strong`, `span`, `code`, `pre`), where formatting them would collapse
    // or re-indent it, and nests block elements to pin the indentation. The
    // expected string is the recorded output of 2.4.0, not computed here.
    it('formats the rendered stack exactly', () => {
        useLayouts()
        const content = [
            '<div class="intro"><h3>Pinned output</h3>',
            '<ul><li>An <em>emphasised\n      word</em></li><li>A <strong>bold   phrase</strong></li></ul>',
            '<p>A <span class="note"><b>note</b>   here</span> and <code>nera  \n  build</code></p>',
            '<pre><code class="language-js">const a = 1\n    const b = 2\n</code></pre></div>',
            '<blockquote><p>Nested <em>block</em></p></blockquote>',
        ].join('')

        const html = renderStack(
            stackPage({ title: 'Pinned', description: 'Exact output', slug: 'pinned', stack_layout: LAYOUT }, content),
            collector(),
        )

        expect(html).toBe(
            [
                '<section class="stack">',
                '  <header class="stack__header">',
                '    <h2 class="stack__title">Pinned</h2>',
                '    <p class="stack__description">Exact output</p>',
                '  </header>',
                '  <article class="stack__content">',
                '    <div class="intro">',
                '      <h3>Pinned output</h3>',
                '      <ul>',
                '        <li>An <em>emphasised',
                '      word</em></li>',
                '        <li>A <strong>bold   phrase</strong></li>',
                '      </ul>',
                '      <p>A <span class="note"><b>note</b>   here</span> and <code>nera  ',
                '  build</code></p><pre><code class="language-js">const a = 1',
                '    const b = 2',
                '</code></pre>',
                '    </div>',
                '    <blockquote>',
                '      <p>Nested <em>block</em></p>',
                '    </blockquote>',
                '  </article>',
                '</section>',
            ].join('\n'),
        )
    })
})

describe('renderStack through a site layout', () => {
    it('hands the layout the whole frontmatter and the content', () => {
        useLayouts({ 'theme/views/stacks/box.pug': '.box(data-kind=stack.meta.kind)!= stack.content\n' })
        const page = stackPage({ kind: 'note', stack_layout: 'theme/views/stacks/box.pug' }, '<p>x</p>')

        expect(renderStack(page, collector())).toBe('<div class="box" data-kind="note">\n  <p>x</p>\n</div>')
    })

    it('resolves the path from the project root, not from the views folder', () => {
        const root = useLayouts()
        const warn = collector()

        expect(renderStack(stackPage({ stack_layout: 'stack-template.pug' }, '<p>x</p>'), warn)).toBe('<p>x</p>')
        expect(warn.messages).toEqual([`stack layout not found: ${path.join(root, 'stack-template.pug')}`])
    })
})

describe('renderStack with a layout that cannot be used', () => {
    it('warns with the path and keeps the page content when the layout does not exist', () => {
        const root = useLayouts()
        const warn = collector()

        expect(renderStack(stackPage({ stack_layout: 'views/nope.pug' }, '<p>fallback</p>'), warn)).toBe(
            '<p>fallback</p>',
        )
        expect(warn.messages).toEqual([`stack layout not found: ${path.join(root, 'views/nope.pug')}`])
    })

    // A layout can exist and still be unusable. That used to throw a raw
    // Pug error and take the whole build down.
    it('warns with the path and keeps the page content when the layout does not compile', () => {
        const root = useLayouts({
            'views/broken.pug': 'div(class="open"\n  p= stack.meta.title\n',
        })
        const warn = collector()

        expect(renderStack(stackPage({ stack_layout: 'views/broken.pug' }, '<p>fallback</p>'), warn)).toBe(
            '<p>fallback</p>',
        )
        expect(warn.messages).toHaveLength(1)
        expect(warn.messages[0]).toContain(`failed to render stack layout ${path.join(root, 'views/broken.pug')}: `)
    })

    // The fixture of the tests up to 2.4.1.
    it('warns and keeps the page content when the layout throws while rendering', () => {
        const root = useLayouts({
            'views/throws.pug': 'div\n  p= stack.meta.title\n        badly indented\n  - throw new Error("boom")\n',
        })
        const warn = collector()

        expect(renderStack(stackPage({ stack_layout: 'views/throws.pug' }, '<p>fallback</p>'), warn)).toBe(
            '<p>fallback</p>',
        )
        expect(warn.messages).toHaveLength(1)
        expect(warn.messages[0]).toContain(`failed to render stack layout ${path.join(root, 'views/throws.pug')}: `)
        expect(warn.messages[0]).toContain('boom')
    })
})
