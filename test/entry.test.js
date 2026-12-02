import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ROOT } from './helpers.js'

// nera-stan's structure/plugin-tree checks that the entry exports hooks only
// and that src/ exists. What it does not check is pinned here: index.js
// defines no function but the hook, and src/ holds these two modules.

describe('the entry point', () => {
    it('keeps its logic in src/', () => {
        expect(fs.readdirSync(path.join(ROOT, 'src')).sort()).toEqual(['render.js', 'stacks.js'])
        expect(fs.readFileSync(path.join(ROOT, 'index.js'), 'utf-8').match(/^(export )?(async )?function /gm)).toEqual([
            'export function ',
        ])
    })
})
