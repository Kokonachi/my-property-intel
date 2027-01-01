import assert from 'node:assert/strict'
import { searchProjects } from '../src/lib/searchProjects.js'

const names = q => searchProjects(q).map(r => r.p.name)
assert.equal(names('KL Gateway')[0], 'KL Gateway')
assert.ok(names('camellia').includes('Camellia Serviced Suites'), 'search ignores case')
assert.equal(searchProjects('aviera')[0].kind, 'launch', 'new launches are found too')
assert.ok(names('蕉赖').length > 50, 'Chinese area names work')
assert.deepEqual(names('zzzz'), [])
assert.deepEqual(names('  '), [])
console.log('map search ok')
