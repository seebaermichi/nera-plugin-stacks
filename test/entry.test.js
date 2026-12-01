import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import * as entry from '../index.js'
import { ROOT } from './helpers.js'

// nera-stan's structure/plugin-tree is skipped in this repo, because the
// rule also asks for a config/stacks.yaml and the plugin has no config. What
// else the rule checks is pinned here and in publish-template.test.js.

describe('the entry point', () => {
    it('exports the hook and nothing else', () => {
        expect(Object.keys(entry)).toEqual(['getAppData'])
        expect(entry.getAppData).toBeTypeOf('function')
    })

    it('keeps its logic in src/', () => {
        expect(fs.readdirSync(path.join(ROOT, 'src')).sort()).toEqual(['render.js', 'stacks.js'])
        expect(fs.readFileSync(path.join(ROOT, 'index.js'), 'utf-8').match(/^(export )?(async )?function /gm)).toEqual([
            'export function ',
        ])
    })
})
