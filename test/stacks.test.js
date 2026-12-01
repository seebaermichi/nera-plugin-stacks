import { describe, expect, it } from 'vitest'
import { collectStacks, stackGroup, stackKey, stackOrder } from '../src/stacks.js'
import { collector, LAYOUT, stackPage, useLayouts } from './helpers.js'

const titles = (stacks) => stacks.map(({ meta }) => meta.title)

const collect = (pagesData, app = {}) => {
    const warn = collector()
    return { ...collectStacks(pagesData, app, warn), warnings: warn.messages }
}

describe('stackKey', () => {
    // The key is `app.stacks[key]`, referenced from site layouts and
    // documented with underscores in the README. Hyphens would move every
    // title-derived stack, so this pins the convention.
    it('derives an underscored key from the title', () => {
        expect(stackKey({ title: 'My Great Stack' }, collector())).toBe('my_great_stack')
    })

    it('prefers an explicit slug over the title', () => {
        expect(stackKey({ title: 'My Stack', slug: 'custom' }, collector())).toBe('custom')
    })

    it('uses an explicit slug verbatim, without normalising it', () => {
        expect(stackKey({ title: 'x', slug: 'My slug' }, collector())).toBe('My slug')
    })

    // Documented in the README: the key can be one that dot access cannot
    // reach, e.g. app.stacks['hero:_big!_block'].
    it('replaces spaces only, keeping punctuation and accents', () => {
        expect(stackKey({ title: 'Hero: Big! Block' }, collector())).toBe('hero:_big!_block')
        expect(stackKey({ title: 'Über uns' }, collector())).toBe('über_uns')
    })

    it('gives no key, silently, without slug and title', () => {
        const warn = collector()

        expect(stackKey({}, warn)).toBeUndefined()
        expect(stackKey({ title: null }, warn)).toBeUndefined()
        expect(stackKey({ title: '' }, warn)).toBeUndefined()
        expect(warn.messages).toEqual([])
    })

    // Frontmatter is YAML, so a title is not always a string. Lowercasing a
    // number, a boolean or a date used to throw and end the build.
    it('uses a number or a boolean as text', () => {
        const warn = collector()

        expect(stackKey({ title: 2024 }, warn)).toBe('2024')
        expect(stackKey({ title: true }, warn)).toBe('true')
        expect(stackKey({ title: false }, warn)).toBe('false')
        expect(warn.messages).toEqual([])
    })

    // An unquoted `title: 2024-05-01` is a Date, and String(aDate) would
    // become the public key.
    it('gives no key for a date and says how to include the stack', () => {
        const warn = collector()

        expect(stackKey({ title: new Date('2024-05-01') }, warn)).toBeUndefined()
        expect(warn.messages).toEqual([
            'ignoring a stack whose title is a date — set an explicit string `slug`, ' +
            'or quote the title, to include it.',
        ])
    })

    it('gives no key for a mapping or a list', () => {
        const warn = collector()

        expect(stackKey({ title: { a: 1 } }, warn)).toBeUndefined()
        expect(stackKey({ title: ['a'] }, warn)).toBeUndefined()
        expect(warn.messages).toHaveLength(2)
        expect(warn.messages[0]).toContain('title is an object')
        expect(warn.messages[1]).toContain('title is an object')
    })

    it('still takes an explicit slug when the title is unusable', () => {
        const warn = collector()

        expect(stackKey({ title: new Date('2024-05-01'), slug: 'ok' }, warn)).toBe('ok')
        expect(warn.messages).toEqual([])
    })
})

describe('stackGroup', () => {
    it('takes a string verbatim', () => {
        expect(stackGroup({ stack_group: 'Home features' }, collector())).toBe('Home features')
    })

    it('is undefined, silently, when the key is missing or empty', () => {
        const warn = collector()

        expect(stackGroup({}, warn)).toBeUndefined()
        expect(stackGroup({ stack_group: null }, warn)).toBeUndefined()
        expect(stackGroup({ stack_group: '' }, warn)).toBeUndefined()
        expect(warn.messages).toEqual([])
    })

    it('ignores anything else with a warning that names the stack', () => {
        const warn = collector()

        expect(stackGroup({ title: 'Listy', stack_group: ['a'] }, warn)).toBeUndefined()
        expect(stackGroup({ slug: 'num', title: 'N', stack_group: 5 }, warn)).toBeUndefined()
        expect(stackGroup({ href: '/s/x.html', stack_group: new Date(0) }, warn)).toBeUndefined()
        expect(warn.messages).toEqual([
            'ignoring a non-string `stack_group` on stack "Listy" — use a plain string.',
            'ignoring a non-string `stack_group` on stack "num" — use a plain string.',
            'ignoring a non-string `stack_group` on stack "/s/x.html" — use a plain string.',
        ])
    })
})

describe('stackOrder', () => {
    it('takes a finite number', () => {
        const warn = collector()

        expect(stackOrder({ stack_order: 3 }, warn)).toBe(3)
        expect(stackOrder({ stack_order: 0 }, warn)).toBe(0)
        expect(stackOrder({ stack_order: -1.5 }, warn)).toBe(-1.5)
        expect(warn.messages).toEqual([])
    })

    it('is undefined, silently, when the key is missing', () => {
        const warn = collector()

        expect(stackOrder({}, warn)).toBeUndefined()
        expect(stackOrder({ stack_order: null }, warn)).toBeUndefined()
        expect(warn.messages).toEqual([])
    })

    it('ignores anything else with a warning that names the stack', () => {
        const warn = collector()

        expect(stackOrder({ title: 'Wordy', stack_order: 'one' }, warn)).toBeUndefined()
        expect(stackOrder({ title: 'Texty', stack_order: '2' }, warn)).toBeUndefined()
        expect(stackOrder({ title: 'Endless', stack_order: Infinity }, warn)).toBeUndefined()
        expect(warn.messages).toEqual([
            'ignoring a non-numeric `stack_order` on stack "Wordy".',
            'ignoring a non-numeric `stack_order` on stack "Texty".',
            'ignoring a non-numeric `stack_order` on stack "Endless".',
        ])
    })
})

describe('collectStacks: app.stacks', () => {
    it('holds each stack by its key, with its content and frontmatter', () => {
        const page = stackPage({ title: 'Basic Stack', slug: 'basic_stack', custom: 1 }, '<h3>Reusable</h3>')
        const { stacks, stackGroups, stackGroupsByLang, warnings } = collect([page])

        expect(stacks).toEqual({ basic_stack: { content: '<h3>Reusable</h3>', meta: page.meta } })
        expect(stacks.basic_stack.meta).toBe(page.meta)
        expect(stackGroups).toEqual({})
        expect(stackGroupsByLang).toEqual({})
        expect(warnings).toEqual([])
    })

    it('ignores pages that are not stacks, also one without frontmatter', () => {
        const { stacks } = collect([
            { content: '<p>a</p>', meta: { title: 'Normal Page' } },
            { content: '<p>b</p>', meta: { title: 'Almost', type: 'Stack' } },
            { content: '<p>c</p>' },
            stackPage({ title: 'A Stack' }),
        ])

        expect(Object.keys(stacks)).toEqual(['a_stack'])
    })

    it('leaves out a stack that has neither slug nor title', () => {
        expect(collect([stackPage({})]).stacks).toEqual({})
    })

    it('holds the layout\'s output for a stack with a stack_layout', () => {
        useLayouts()
        const { stacks } = collect([
            stackPage({ title: 'With Template', description: 'Stack description', stack_layout: LAYOUT }, '<h3>In</h3>'),
        ])

        expect(stacks.with_template.content).toContain('<section class="stack">')
        expect(stacks.with_template.content).toContain('<h2 class="stack__title">With Template</h2>')
        expect(stacks.with_template.content).toContain('<p class="stack__description">Stack description</p>')
        expect(stacks.with_template.content).toContain('<h3>In</h3>')
    })

    // Keys are one namespace for the site. The collision used to pass in
    // silence, and a stack showing the wrong content points nowhere near it.
    it('keeps the later page for a duplicate key and warns', () => {
        const { stacks, warnings } = collect([
            stackPage({ title: 'Dup' }, '<p>FIRST</p>'),
            stackPage({ title: 'Other' }),
            stackPage({ title: 'Dup' }, '<p>SECOND</p>'),
        ])

        expect(Object.keys(stacks)).toEqual(['dup', 'other'])
        expect(stacks.dup.content).toBe('<p>SECOND</p>')
        expect(warnings).toEqual([
            'duplicate stack slug "dup" — the later page overwrites the earlier one. ' +
            'Set an explicit `slug` to keep both.',
        ])
    })

    it('does not warn when the keys are distinct', () => {
        expect(collect([stackPage({ title: 'One' }), stackPage({ title: 'Two' })]).warnings).toEqual([])
    })

    it('does not throw for any title type', () => {
        const pages = [2024, false, new Date(), { a: 1 }, ['a'], null].map((title) => stackPage({ title }))

        expect(Object.keys(collect(pages).stacks)).toEqual(['2024', 'false'])
    })

    it('takes a name of Object.prototype as a key like any other', () => {
        const { stacks, warnings } = collect([
            stackPage({ slug: 'toString' }, '<p>a</p>'),
            stackPage({ title: 'constructor' }, '<p>b</p>'),
        ])

        expect(Object.keys(stacks)).toEqual(['toString', 'constructor'])
        expect(stacks.constructor.content).toBe('<p>b</p>')
        expect(warnings).toEqual([])
    })

    // 2.4.1 set the object's prototype instead, so the stack was in no key.
    it('takes __proto__ as a key like any other', () => {
        const { stacks } = collect([stackPage({ slug: '__proto__' }, '<p>p</p>'), stackPage({ title: 'A' })])

        expect(Object.keys(stacks)).toEqual(['__proto__', 'a'])
        expect(Object.getPrototypeOf(stacks)).toBe(Object.prototype)
    })
})

describe('collectStacks: stack groups', () => {
    it('collects grouped stacks into stackGroups', () => {
        const { stackGroups } = collect([
            stackPage({ title: 'A', stack_group: 'features' }),
            stackPage({ title: 'Plain' }),
            stackPage({ title: 'B', stack_group: 'features' }),
        ])

        expect(titles(stackGroups.features)).toEqual(['A', 'B'])
        expect(Object.keys(stackGroups)).toEqual(['features'])
    })

    it('holds each stack with its content and frontmatter', () => {
        const { stackGroups } = collect([
            stackPage({ title: 'A', stack_group: 'features', custom: 1 }, '<p>A body</p>'),
        ])
        const [stack] = stackGroups.features

        expect(stack.content).toBe('<p>A body</p>')
        expect(stack.meta.custom).toBe(1)
    })

    it('sorts by stack_order, then the stacks without one in build order', () => {
        const { stackGroups } = collect([
            stackPage({ title: 'Unordered 1', stack_group: 'g' }),
            stackPage({ title: 'Third', stack_group: 'g', stack_order: 3 }),
            stackPage({ title: 'Unordered 2', stack_group: 'g' }),
            stackPage({ title: 'First', stack_group: 'g', stack_order: 1 }),
            stackPage({ title: 'Tie A', stack_group: 'g', stack_order: 2 }),
            stackPage({ title: 'Tie B', stack_group: 'g', stack_order: 2 }),
        ])

        expect(titles(stackGroups.g)).toEqual(['First', 'Tie A', 'Tie B', 'Third', 'Unordered 1', 'Unordered 2'])
    })

    it('splits each group by language, a page without lang having the site\'s', () => {
        const { stackGroups, stackGroupsByLang } = collect([
            stackPage({ title: 'DE 2', stack_group: 'g', lang: 'de', stack_order: 2 }),
            stackPage({ title: 'EN 1', stack_group: 'g', stack_order: 1 }),
            stackPage({ title: 'DE 1', stack_group: 'g', lang: 'de', stack_order: 1 }),
            stackPage({ title: 'EN 2', stack_group: 'g', lang: 'en', stack_order: 2 }),
        ], { lang: 'en' })

        expect(Object.keys(stackGroupsByLang)).toEqual(['g'])
        expect(Object.keys(stackGroupsByLang.g).sort()).toEqual(['de', 'en'])
        expect(titles(stackGroupsByLang.g.en)).toEqual(['EN 1', 'EN 2'])
        expect(titles(stackGroupsByLang.g.de)).toEqual(['DE 1', 'DE 2'])
        expect(stackGroups.g).toHaveLength(4)
        expect(stackGroupsByLang.g.en[0]).toBe(stackGroups.g[0])
    })

    it('files stacks under "default" when neither page nor site set a language', () => {
        const { stackGroupsByLang } = collect([stackPage({ title: 'A', stack_group: 'g' })])

        expect(stackGroupsByLang).toEqual({ g: { default: [expect.objectContaining({ content: '<p>content</p>' })] } })
    })

    // The shared `pageLang`: a language is trimmed text, as core reads it.
    it('trims a language and takes a blank or non-text one as not set', () => {
        const { stackGroupsByLang } = collect([
            stackPage({ title: 'Padded', stack_group: 'g', lang: ' de ' }),
            stackPage({ title: 'Blank', stack_group: 'g', lang: '  ' }),
            stackPage({ title: 'Number', stack_group: 'g', lang: 5 }),
        ], { lang: 'en ' })

        expect(titles(stackGroupsByLang.g.de)).toEqual(['Padded'])
        expect(titles(stackGroupsByLang.g.en)).toEqual(['Blank', 'Number'])
        expect(Object.keys(stackGroupsByLang.g).sort()).toEqual(['de', 'en'])
    })

    it('keeps a grouped stack out of stacks unless it sets an explicit slug', () => {
        const { stacks, stackGroups, warnings } = collect([
            stackPage({ title: 'Same', stack_group: 'g', lang: 'en' }),
            stackPage({ title: 'Same', stack_group: 'g', lang: 'de' }),
            stackPage({ title: 'Named', slug: 'named', stack_group: 'g' }),
        ])

        expect(Object.keys(stacks)).toEqual(['named'])
        expect(stacks.named).toBe(stackGroups.g[2])
        expect(warnings).toEqual([])
    })

    it('needs neither slug nor title on a grouped stack', () => {
        const { stackGroups } = collect([stackPage({ stack_group: 'g' }, '<p>anonymous</p>')])

        expect(stackGroups.g[0].content).toBe('<p>anonymous</p>')
    })

    it('renders grouped stacks through their stack_layout', () => {
        useLayouts()
        const { stackGroups } = collect([
            stackPage({ title: 'Laid out', description: 'D', stack_group: 'g', stack_layout: LAYOUT }),
        ])

        expect(stackGroups.g[0].content).toContain('<h2 class="stack__title">Laid out</h2>')
    })

    it('treats a stack with a non-string stack_group as ungrouped, with a warning', () => {
        const { stacks, stackGroups, warnings } = collect([stackPage({ title: 'Listy', stack_group: ['a'] })])

        expect(stackGroups).toEqual({})
        expect(stacks.listy).toBeDefined()
        expect(warnings).toEqual(['ignoring a non-string `stack_group` on stack "Listy" — use a plain string.'])
    })

    it('sorts a stack with a non-numeric stack_order last, with a warning', () => {
        const { stackGroups, warnings } = collect([
            stackPage({ title: 'Wordy', stack_group: 'g', stack_order: 'one' }),
            stackPage({ title: 'Numbered', stack_group: 'g', stack_order: 5 }),
        ])

        expect(titles(stackGroups.g)).toEqual(['Numbered', 'Wordy'])
        expect(warnings).toEqual(['ignoring a non-numeric `stack_order` on stack "Wordy".'])
    })

    // 2.4.1 ended the build here: `grouped[group].push is not a function`.
    it('takes a name of Object.prototype as a group or a language like any other', () => {
        const { stackGroups, stackGroupsByLang, warnings } = collect([
            stackPage({ title: 'A', stack_group: 'constructor', lang: 'toString' }),
            stackPage({ title: 'B', stack_group: 'toString' }),
        ])

        expect(titles(stackGroups.constructor)).toEqual(['A'])
        expect(titles(stackGroups.toString)).toEqual(['B'])
        expect(titles(stackGroupsByLang.constructor.toString)).toEqual(['A'])
        expect(warnings).toEqual([])
    })
})
