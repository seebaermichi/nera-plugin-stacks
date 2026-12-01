import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { captureConsole } from '@nera-static/test-utils'
import { getAppData } from '../index.js'
import { LAYOUT, ROOT, stackPage, useLayouts } from './helpers.js'

const EMPTY = { stacks: {}, stackGroups: {}, stackGroupsByLang: {} }

describe('getAppData', () => {
    it('adds a stack to app.stacks', () => {
        const result = getAppData({
            app: { title: 'Test App' },
            pagesData: [stackPage({ title: 'Basic Stack', slug: 'basic_stack' }, '<h3>Reusable content</h3><p>Details...</p>')],
        })

        expect(result.stacks.basic_stack).toBeDefined()
        expect(result.stacks.basic_stack.content).toContain('Reusable content')
    })

    it('keeps the other app properties and does not change the app it was given', () => {
        const app = { title: 'Test App', lang: 'en' }
        const result = getAppData({ app, pagesData: [] })

        expect(result).toEqual({ title: 'Test App', lang: 'en', ...EMPTY })
        expect(app).toEqual({ title: 'Test App', lang: 'en' })
    })

    it('replaces stacks, stackGroups and stackGroupsByLang an app already has', () => {
        const result = getAppData({
            app: { stacks: { old: 1 }, stackGroups: { old: [] }, stackGroupsByLang: { old: {} } },
            pagesData: [stackPage({ title: 'New' })],
        })

        expect(Object.keys(result.stacks)).toEqual(['new'])
        expect(result.stackGroups).toEqual({})
        expect(result.stackGroupsByLang).toEqual({})
    })

    it('renders a stack through its stack_layout', () => {
        useLayouts()
        const result = getAppData({
            app: { title: 'Test App' },
            pagesData: [
                stackPage(
                    { title: 'With Template', description: 'Stack description', slug: 'template_stack', stack_layout: LAYOUT },
                    '<h3>Stack with template</h3>',
                ),
            ],
        })
        const stackHtml = result.stacks.template_stack.content

        expect(stackHtml).toContain('<section')
        expect(stackHtml).toContain('<h2 class="stack__title">With Template</h2>')
        expect(stackHtml).toContain('<p class="stack__description">Stack description</p>')
        expect(stackHtml).toContain('<h3>Stack with template</h3>')
    })

    it('groups stacks by stack_group and by language, the site\'s for a page without one', () => {
        const result = getAppData({
            app: { lang: 'en' },
            pagesData: [
                stackPage({ title: 'DE', stack_group: 'g', lang: 'de' }),
                stackPage({ title: 'EN', stack_group: 'g' }),
            ],
        })
        const titles = (stacks) => stacks.map(({ meta }) => meta.title)

        expect(titles(result.stackGroups.g)).toEqual(['DE', 'EN'])
        expect(titles(result.stackGroupsByLang.g.de)).toEqual(['DE'])
        expect(titles(result.stackGroupsByLang.g.en)).toEqual(['EN'])
    })
})

describe('getAppData with malformed input', () => {
    it('returns empty keys when pagesData is missing', () => {
        expect(getAppData({ app: { title: 'x' } })).toEqual({ title: 'x', ...EMPTY })
    })

    it('returns empty keys when pagesData is not an array', () => {
        expect(getAppData({ app: {}, pagesData: 'nope' })).toEqual(EMPTY)
        expect(getAppData({ app: {}, pagesData: null })).toEqual(EMPTY)
    })

    it('tolerates being called with no argument at all', () => {
        expect(getAppData()).toEqual(EMPTY)
        expect(getAppData({})).toEqual(EMPTY)
    })

    it('tolerates an app that is null', () => {
        expect(getAppData({ app: null, pagesData: [stackPage({ title: 'A', stack_group: 'g' })] })).toEqual({
            stacks: {},
            stackGroups: { g: [expect.any(Object)] },
            stackGroupsByLang: { g: { default: [expect.any(Object)] } },
        })
    })

    it('tolerates a page with no meta', () => {
        expect(getAppData({ app: {}, pagesData: [{ content: '<p>x</p>' }] })).toEqual(EMPTY)
    })
})

describe('the warnings getAppData prints', () => {
    it('start with the plugin name, through the shared logger', () => {
        const root = useLayouts()
        const warnings = captureConsole('warn')

        const result = getAppData({
            app: {},
            pagesData: [
                stackPage({ title: 'Missing', stack_layout: 'views/nope.pug' }, '<p>fallback</p>'),
                stackPage({ title: new Date('2024-05-01') }),
                stackPage({ title: 'Listy', stack_group: ['a'] }),
                stackPage({ title: 'Wordy', stack_group: 'g', stack_order: 'one' }),
                stackPage({ title: 'Listy' }),
            ],
        })

        expect(result.stacks.missing.content).toBe('<p>fallback</p>')
        expect(warnings()).toEqual([
            `⚠️ plugin-stacks: stack layout not found: ${path.join(root, 'views/nope.pug')}`,
            '⚠️ plugin-stacks: ignoring a stack whose title is a date — set an explicit string `slug`, ' +
            'or quote the title, to include it.',
            '⚠️ plugin-stacks: ignoring a non-string `stack_group` on stack "Listy" — use a plain string.',
            '⚠️ plugin-stacks: ignoring a non-numeric `stack_order` on stack "Wordy".',
            '⚠️ plugin-stacks: duplicate stack slug "listy" — the later page overwrites the earlier one. ' +
            'Set an explicit `slug` to keep both.',
        ])
    })

    it('names a layout that fails to compile and keeps the page content', () => {
        const root = useLayouts({ 'views/broken.pug': 'div(class="open"\n  p= stack.meta.title\n' })
        const warnings = captureConsole('warn')

        const result = getAppData({
            app: {},
            pagesData: [stackPage({ title: 'Broken', stack_layout: 'views/broken.pug' }, '<p>fallback</p>')],
        })

        expect(result.stacks.broken.content).toBe('<p>fallback</p>')
        expect(warnings()).toHaveLength(1)
        expect(warnings()[0]).toContain(
            `⚠️ plugin-stacks: failed to render stack layout ${path.join(root, 'views/broken.pug')}: `,
        )
    })

    it('are none for stacks that are in order', () => {
        const warnings = captureConsole('warn')

        getAppData({ app: {}, pagesData: [stackPage({ title: 'One' }), stackPage({ title: 'Two', stack_group: 'g' })] })

        expect(warnings()).toEqual([])
    })
})

describe('the README\'s Warnings section', () => {
    const README = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf-8')
    const documented = README.split('## ⚠️ Warnings')[1].match(/```text\n([\s\S]*?)```/)[1].trim().split('\n')

    it('shows every warning as the build prints it', () => {
        const root = useLayouts({ 'theme/views/stacks/broken.pug': 'div(class="open"\n' })
        const warnings = captureConsole('warn')

        getAppData({
            app: {},
            pagesData: [
                stackPage({ slug: 'a', stack_layout: 'theme/views/stacks/box.pug' }),
                stackPage({ slug: 'b', stack_layout: 'theme/views/stacks/broken.pug' }),
                stackPage({ title: new Date('2024-05-01') }),
                stackPage({ title: 'Pricing', stack_group: ['plans'] }),
                stackPage({ title: 'Pricing', stack_group: 'plans', stack_order: 'first' }),
                stackPage({ title: 'Intro' }),
                stackPage({ slug: 'intro' }),
            ],
        })

        const printed = warnings().map((line) => line
            .replaceAll(root, '/path/to/site')
            .replace('broken.pug', 'box.pug')
            .replace(/(failed to render stack layout \S+: )[\s\S]*/, '$1…'))

        expect(printed).toEqual(documented)
    })
})
