import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { listFiles, publishTemplateSuite } from '@nera-static/test-utils'
import { ROOT, TEMPLATES, VIEWS } from './helpers.js'

// `npx nera-stacks` (bin/publish-template.js): the fleet's standard cases,
// run against the real bin in a temporary Nera project.

publishTemplateSuite({
    root: ROOT,
    pluginName: 'plugin-stacks',
    templates: TEMPLATES,
})

describe('publish-template command', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'))

    it('publishes every file under views/', () => {
        expect(listFiles(VIEWS)).toEqual(TEMPLATES)
    })

    it('is the package bin nera-stacks and the npm script', () => {
        expect(pkg.bin).toEqual({ 'nera-stacks': 'bin/publish-template.js' })
        expect(pkg.scripts['publish-template']).toBe('node ./bin/publish-template.js')
    })

    // index.js imports src/, so a tarball without it fails on import. There
    // is no config/ folder: the plugin reads frontmatter only.
    it('ships the entry point, src/ and the view with its bin, and no config', () => {
        expect(pkg.files).toEqual(['bin', 'index.js', 'src', 'views', 'CHANGELOG.md'])
        expect(fs.existsSync(path.join(ROOT, 'config'))).toBe(false)
    })
})
