import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { KEYS } from '../src/level.js'
import { languages, setLanguage } from '../src/messages.js'
import { analyze, move } from '../src/solver.js'
import { diagnosticReport } from '../src/report.js'

const run = (...rows) => analyze({ name: 'Internal draft', rows })

test('a nameless route records every step and each permanent key pickup', () => {
  const result = run('S.AT.E', '#a####')
  const report = diagnosticReport(result)
  assert.doesNotMatch(JSON.stringify(report), /Internal draft|S\.AT/)
  assert.equal(report.status, 'solvable')
  assert.equal(report.metrics.steps, 7)
  assert.equal(report.metrics.reachableChests, 1)
  assert.equal(report.route.length, 8)
  assert.deepEqual(report.route[0], { x: 0, y: 0, keys: [] })
  assert.deepEqual(report.route[2], { x: 1, y: 1, keys: ['a'] })
  let state = { cell: 0, keys: 0 }
  for (const [index, next] of report.route.entries()) {
    if (!index) continue
    const prev = report.route[index - 1]
    state = move(result.board, state, next.x - prev.x, next.y - prev.y)
    assert.ok(state)
    assert.equal(state.cell, next.y * result.board.width + next.x)
    assert.deepEqual(next.keys, [...KEYS].filter((_, i) => state.keys & (1 << i)))
  }
  assert.equal(state.cell, result.board.exit)
})

test('localized fixes retain stable codes and self-lock coordinates', () => {
  const titles = new Set()
  try {
    for (const lang of Object.keys(languages)) {
      setLanguage(lang)
      const report = diagnosticReport(run('SAaE'))
      assert.equal(report.language, lang)
      assert.equal(report.status, 'unsolvable')
      assert.equal(report.metrics.steps, null)
      assert.deepEqual(report.route, [])
      const lock = report.issues.find(p => p.code === 'selfLock')
      assert.equal(lock.keyType, 'a')
      assert.deepEqual(lock.position, { x: 1, y: 0 })
      assert.deepEqual(lock.lockedKey, { x: 2, y: 0 })
      assert.ok(lock.suggestion.includes('(2, 0)'))
      titles.add(lock.message)
    }
  } finally { setLanguage('en') }
  assert.equal(titles.size, 6)
})

test('a missing spawn leaves unknown metrics null and an isolated chest stays a warning', () => {
  const report = diagnosticReport(run('.T.E'))
  assert.equal(report.status, 'incomplete')
  assert.equal(report.metrics.reachableTiles, null)
  assert.equal(report.metrics.reachableChests, null)
  assert.equal(report.metrics.exploredStates, null)
  assert.equal(report.issues[0].position, null)
  const ok = diagnosticReport(run('SE#T'))
  assert.equal(ok.status, 'solvable')
  assert.equal(ok.metrics.reachableChests, 0)
  assert.equal(ok.issues[0].severity, 'warning')
})

test('full-collection reports distinguish missing chests, incomplete maps and planner limits', () => {
  const report = (...rows) => diagnosticReport(analyze({rows}, {allChests: true}))
  const closed = report('SE#T')
  assert.equal(closed.status, 'unsolvable')
  assert.equal(closed.exitSteps, 1)
  assert.equal(closed.issues[0].severity,'error')
  assert.equal(report('ST').status, 'incomplete')
  const many = report('SE.............','TTTTTTTTTTTTTTT')
  assert.equal(many.status, 'limited')
  assert.equal(many.chestLimit, 12)
  assert.equal(many.exitSteps, 1)
  assert.deepEqual(many.route, [])
  const valid = report('ST.E', '#T##')
  assert.equal(valid.status, 'solvable')
  assert.equal(valid.objective, 'all-chests')
  assert.equal(valid.metrics.steps,5)
  assert.deepEqual(valid.route.filter(item => item.chest).map(({x,y}) => [x,y]), [[1,0],[1,1]])
})

test('batch checks preserve file order, strict mode and errors without exposing paths', () => {
  const cli = (...args) => spawnSync(process.execPath, ['scripts/check.js', ...args], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8',
  })
  const gallery = 'examples/gallery.json', ruins = 'examples/ruins.json', vault = 'examples/vault.json'
  assert.equal(cli('--strict', gallery).status, 0)
  assert.equal(cli(ruins).status, 0)
  assert.equal(cli('--strict', ruins).status, 1)
  const collection = cli('--all-chests', '--lang', 'zh-Hans', gallery, ruins)
  assert.equal(collection.status, 1)
  const [complete, blocked] = collection.stdout.trim().split('\n').map(s => JSON.parse(s))
  assert.equal(complete.metrics.steps, 72)
  assert.equal(complete.exitSteps, 56)
  assert.equal(complete.route.filter(r => r.chest).length, 2)
  assert.equal(blocked.status,'unsolvable')
  assert.equal(blocked.exitSteps, 40)
  assert.equal(cli(vault).status, 1)
  const batch = cli('--lang', 'zh-Hans', 'missing.json', 'README.md', gallery, vault)
  assert.equal(batch.status, 2)
  assert.doesNotMatch(batch.stdout + batch.stderr, /missing\.json|README\.md|examples\//)
  const reports = batch.stdout.trim().split('\n').map(line => JSON.parse(line))
  assert.deepEqual(reports.map(r => r.status), ['invalid', 'invalid', 'solvable', 'unsolvable'])
  assert.equal(reports[1].code, 'invalid_json')
  assert.ok(reports.every(r => r.language === 'zh-Hans'))
  assert.equal(cli('--lang','xx', gallery).status, 2)
})
