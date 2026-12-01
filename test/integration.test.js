import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { pluginShortName } from '@nera-static/plugin-utils/packages'
import { $, buildSite, listFiles, makeSite, parseYaml, readPublic } from '@nera-static/test-utils'
import { ROOT, TEMPLATE } from './helpers.js'

// End to end through core's real pipeline: a throwaway site loads this
// repo's index.js as a local plugin and `run()` builds it. The stack pages
// are Markdown files with real frontmatter, and the layout reads `app` the
// way the README's examples do.

const ENTRY = path.join(ROOT, 'index.js')

const markdown = (frontmatter, body) => ['---', ...frontmatter, '---', '', body, ''].join('\n')

// Core tidies the HTML it writes, so the layout hands the single stack's
// content over as JSON: the string the plugin put into `app`.
const LAYOUT = [
    'doctype html',
    'html(lang=meta.lang || app.lang)',
    '  body',
    '    script#newsletter(type="application/json")!= JSON.stringify(app.stacks.newsletter.content)',
    '    #plain!= app.stacks.opening_hours.content',
    '    - const features = app.stackGroupsByLang.home_features?.[meta.lang || app.lang] || []',
    '    ul#features',
    '      each feature in features',
    '        li(data-title=feature.meta.title)!= feature.content',
    '    p#all= app.stackGroups.home_features.map((stack) => stack.meta.title).join(", ")',
    '    p#keys= Object.keys(app.stacks).join(", ")',
    '',
].join('\n')

const FILES = {
    'views/layout.pug': LAYOUT,
    'views/vendor/plugin-stacks/stack-template.pug': TEMPLATE,
    'pages/index.md': markdown(['title: Home', 'layout: layout.pug'], 'Welcome.'),
    'pages/de/index.md': markdown(['title: Start', 'lang: de', 'layout: layout.pug'], 'Willkommen.'),
    'pages/stacks/newsletter.md': markdown(
        [
            'type: stack',
            'title: Newsletter',
            'description: Once a month',
            'slug: newsletter',
            'stack_layout: views/vendor/plugin-stacks/stack-template.pug',
        ],
        'Sign **up**.',
    ),
    'pages/stacks/hours.md': markdown(['type: stack', 'title: Opening Hours'], 'Open *daily*.'),
    'pages/stacks/features/b.md': markdown(
        ['type: stack', 'stack_group: home_features', 'stack_order: 2', 'title: Fast'],
        'Builds in a second.',
    ),
    'pages/stacks/features/a.md': markdown(
        ['type: stack', 'stack_group: home_features', 'stack_order: 1', 'lang: en', 'title: Markdown in'],
        'Write `Markdown`.',
    ),
    'pages/de/stacks/features/a.md': markdown(
        ['type: stack', 'stack_group: home_features', 'stack_order: 1', 'lang: de', 'title: Markdown rein'],
        'Schreibe Markdown.',
    ),
}

describe('a site with single and grouped stacks', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSite({ plugins: { stacks: ENTRY }, files: FILES })
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    const dom = (file) => $(readPublic(root, file))

    it('builds without warnings', () => {
        expect(warnings).toEqual([])
    })

    it('renders a stack through the published template, formatted', () => {
        expect(JSON.parse(dom('index.html')('#newsletter').text())).toBe([
            '<section class="stack">',
            '  <header class="stack__header">',
            '    <h2 class="stack__title">Newsletter</h2>',
            '    <p class="stack__description">Once a month</p>',
            '  </header>',
            '  <article class="stack__content">',
            '    <p>Sign <strong>up</strong>.</p>',
            '  </article>',
            '</section>',
        ].join('\n'))
    })

    it('gives a stack without stack_layout as its rendered Markdown, under the key from its title', () => {
        expect(dom('index.html')('#plain').html().trim()).toBe('<p>Open <em>daily</em>.</p>')
    })

    it('lists a group in stack_order, per language of the page', () => {
        const titles = (file) => dom(file)('#features li').toArray().map((li) => li.attribs['data-title'])

        expect(titles('index.html')).toEqual(['Markdown in', 'Fast'])
        expect(titles('de/index.html')).toEqual(['Markdown rein'])
        expect(dom('index.html')('#features li').first().html().trim()).toBe('<p>Write <code>Markdown</code>.</p>')
    })

    it('holds every language in app.stackGroups', () => {
        const all = dom('index.html')('#all').text().split(', ')

        expect(all).toHaveLength(3)
        expect(all.at(-1)).toBe('Fast')
        expect(all.slice(0, 2).sort()).toEqual(['Markdown in', 'Markdown rein'])
    })

    it('keeps grouped stacks out of app.stacks', () => {
        expect(dom('index.html')('#keys').text().split(', ').sort()).toEqual(['newsletter', 'opening_hours'])
    })

    it('writes no page for a stack: it has no layout', () => {
        expect(listFiles(path.join(root, 'public'), ['.html'])).toEqual(['de/index.html', 'index.html'])
    })
})

describe('a site whose stack names a layout that does not exist', () => {
    let root
    let warnings

    beforeAll(async () => {
        root = makeSite({
            plugins: { stacks: ENTRY },
            files: {
                ...FILES,
                'pages/stacks/newsletter.md': markdown(
                    ['type: stack', 'slug: newsletter', 'stack_layout: views/missing.pug'],
                    'Sign up.',
                ),
            },
        })
        warnings = (await buildSite(root)).warnings
    }, 60_000)

    it('builds, warns once with the path, and uses the stack\'s own content', () => {
        expect(warnings).toEqual([`⚠️ plugin-stacks: stack layout not found: ${path.join(root, 'views/missing.pug')}`])
        expect(JSON.parse($(readPublic(root, 'index.html'))('#newsletter').text())).toBe('<p>Sign up.</p>\n')
    })
})

// The README's Plugin order section: the YAML block is built as it stands,
// under the name core gives the installed package, so a wrong name in the
// README (as `stacks` was) fails here.
describe('the README\'s Plugin order section', () => {
    const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf-8')
    const ORDER = README.split('### Plugin order')[1].match(/```yaml\n([\s\S]*?)```/)[1]
    const NAME = pluginShortName(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8')).name)

    // Two site plugins that mark every page's content: one sorts before
    // this plugin, one after it.
    const marker = (mark) => [
        'export function getMetaData({ pagesData }) {',
        `    return pagesData.map((page) => ({ ...page, content: page.content + '<i>${mark}</i>' }))`,
        '}',
        '',
    ].join('\n')

    const build = async (order) => {
        const root = makeSite({
            // The folder name is the name core orders a site's own plugin
            // by, as the short name is for the installed package.
            plugins: { [NAME]: ENTRY },
            files: {
                'views/layout.pug': 'doctype html\nhtml\n  body\n    #box!= app.stacks.box.content\n',
                'pages/index.md': markdown(['title: Home', 'layout: layout.pug'], 'Welcome.'),
                'pages/stacks/box.md': markdown(['type: stack', 'title: Box'], 'Body.'),
                'plugins/aa-early/index.js': marker('early'),
                'plugins/zz-late/index.js': marker('late'),
                ...(order ? { 'config/plugin-order.yaml': order } : {}),
            },
        })
        const { warnings } = await buildSite(root)

        return { warnings, marks: $(readPublic(root, 'index.html'))('#box i').toArray().map((i) => $(i).text()) }
    }

    it('names the plugin as core does', () => {
        expect(NAME).toBe('plugin-stacks')
        expect(parseYaml(ORDER)).toEqual({ 'plugin-order': [{ end: [NAME] }] })
    })

    it('without an order file, a stack has the earlier plugin\'s work and lacks the later one\'s', async () => {
        expect(await build()).toEqual({ warnings: [], marks: ['early'] })
    }, 60_000)

    it('with the README\'s block, a stack carries the later plugin\'s work too', async () => {
        expect(await build(ORDER)).toEqual({ warnings: [], marks: ['early', 'late'] })
    }, 60_000)

    it('with a name the build does not know, the order stays alphabetical and nothing warns', async () => {
        expect(await build(ORDER.replace(NAME, 'stacks'))).toEqual({ warnings: [], marks: ['early'] })
    }, 60_000)
})
