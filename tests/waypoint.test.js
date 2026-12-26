import test from 'node:test'
import assert from 'node:assert/strict'
import gallery from '../examples/gallery.json' with { type: 'json' }
import ruins from '../examples/ruins.json' with { type: 'json' }
import vault from '../examples/vault.json' with { type: 'json' }
import { analyze, planVia } from '../src/solver.js'
import { Playtest } from '../src/playtest.js'
import { RouteReplay } from '../src/replay.js'
import { diagnosticReport } from '../src/report.js'
import { serializeLevel } from '../src/level.js'
import { catalogs } from '../src/messages.js'

const full = level => analyze(level, { allChests: true })
const at = (result, x, y) => planVia(result, x + result.board.width * y)

test('the shortest complete route can take a longer prefix to carry the key and both chests', () => {
  const base = full({ rows: ['S..AE','T#T.#','a..##'] })
  assert.ok(!base.visits[2])
  const plan = planVia(base, 2)
  // Walking right twice would reach the waypoint sooner but require backtracking for the key.
  assert.equal(plan.steps, 8)
  assert.equal(plan.delta, 0)
  assert.equal(plan.viaStep, 6)
  assert.deepEqual(plan.path.map(s => s.cell), [0,5,10,11,12,7,2,3,4])
  assert.deepEqual([...plan.pickedAt], [[5,1],[7,5]])
  assert.deepEqual(plan.path.map(s => s.keys), [0,0,1,1,1,1,1,1,1])
})

test('a detour can revisit a junction without changing keys or loot', () => {
  const base = analyze({ rows: ['S.E','#.#'] })
  const plan = planVia(base, 4)
  assert.deepEqual(plan.path.map(s => s.cell), [0,1,4,1,2])
  assert.equal(plan.visits[1], 2)
  assert.equal(base.visits[1], 1)
  assert.equal(planVia(base, 0).viaStep, 0)
  assert.equal(planVia(base, 2).viaStep, 2)
  assert.equal(planVia(base, -1), null)
  assert.equal(planVia(base, 6), null)
})

test('planning distinguishes walls, locks, terminal exits, missing endpoints and blocked goals', () => {
  const cases = [
    [analyze({rows:['#E.']}), 2, 'noStart'],
    [analyze({rows:['S..']}), 2, 'noExit'],
    [analyze({rows:['SE.']}), 2, 'pastExit'],
    [analyze(ruins), 0, 'wall'],
    [analyze(ruins), 2*23+19, 'disconnected'],
    [analyze(vault), 9*23+12, 'locked'],
    [analyze(vault), 1*23+1, 'blockedExit'],
    [full(ruins), 10*23+2, 'chest'],
  ]
  for (const [base, cell, reason] of cases) {
    const via = planVia(base, cell)
    assert.equal(via.reason, reason)
    assert.equal(via.status, ['noStart','noExit'].includes(reason) ? 'incomplete' : 'unsolvable')
    assert.equal(via.steps, null)
    assert.equal(via.delta, null)
    assert.equal(via.viaStep, null)
    assert.deepEqual(via.path, [])
    assert.ok(!via.visits.some(Boolean))
    for (const messages of Object.values(catalogs)) assert.ok(messages['via_' + reason])
  }
})

test('the extra visit shares the state cap, and a required chest never takes a second bit', () => {
  const rows = Array(64).fill('#'.repeat(64))
  rows[0] = 'STTTTTTE' + '#'.repeat(56)
  rows[1] = '.' + '#'.repeat(63)
  const base = full({ rows })
  assert.equal(planVia(base, 1).steps, 7)
  const over = planVia(base, 64)
  assert.equal(over.status, 'limited')
  assert.equal(over.reason, 'limit')
  assert.deepEqual(over.path, [])
  assert.equal(base.path.length, 8)
  rows[0] = 'STTTTT.E' + '#'.repeat(56)
  const exact = planVia(full({ rows }), 64)
  assert.equal(exact.steps, 9)
  assert.equal(exact.pickedAt.size, 5)
  const many = full({ rows: ['SE' + '#'.repeat(11), 'T'.repeat(13)] })
  assert.equal(planVia(many, 0).status, 'limited')
  assert.equal(planVia(many, 2).reason, 'wall')
})

test('both replay cursors survive comparison, replacement, failed planning and cancellation', () => {
  const result = analyze(ruins)
  const play = new Playtest(result)
  const timeline = new RouteReplay(result)
  timeline.seek(17)
  timeline.select(10 * 23 + 2)
  assert.equal(timeline.step, 0)
  assert.equal(timeline.route.steps, 56)
  assert.equal(timeline.route.delta, 16)
  timeline.seek(timeline.waypoint.viaStep)
  assert.equal(timeline.step, 10)
  timeline.showVia(false)
  assert.equal(timeline.route, result)
  assert.equal(timeline.step, 17)
  timeline.showVia(true)
  assert.equal(timeline.step, 10)
  play.setHint(true)
  assert.equal(play.hint.steps, 40)
  timeline.select(2*23+19)
  timeline.seek(40)
  assert.equal(timeline.step, 0)
  assert.deepEqual(timeline.route.path, [])
  timeline.select(24)
  assert.equal(timeline.route.steps, 44)
  timeline.select(null)
  assert.equal(timeline.waypoint, null)
  assert.equal(timeline.route, result)
  assert.equal(timeline.step, 17)
  const next = new RouteReplay(full(gallery))
  assert.equal(next.waypoint, null)
  assert.equal(next.step, 0)
})

test('reports add only the requested comparison, without changing the map, CLI fields or base route', () => {
  const file = serializeLevel(gallery)
  for (const [base, expected, delta] of [[analyze(gallery), 66, 10], [full(gallery), 72, 0]]) {
    const before = diagnosticReport(base)
    assert.ok(!Object.hasOwn(before, 'waypoint'))
    const plan = at(base, 2, 2)
    const { waypoint, ...rest } = diagnosticReport(base, null, plan)
    assert.deepEqual(rest, before)
    assert.deepEqual(waypoint.position, {x:2,y:2})
    assert.equal(waypoint.status, 'solvable')
    assert.equal(waypoint.steps, expected)
    assert.equal(waypoint.delta, delta)
    assert.equal(waypoint.viaStep, 34)
    assert.equal(waypoint.route.length, expected + 1)
    assert.equal(waypoint.route[34].x, 2)
    assert.equal(waypoint.route[34].y, 2)
    assert.deepEqual(waypoint.route[34].keys, ['a'])
    if (base.allChests) assert.equal(waypoint.route[34].chest, true)
    assert.deepEqual(diagnosticReport(base), before)
  }
  const result = analyze(ruins)
  const report = diagnosticReport(result, null, at(result, 19, 2))
  assert.equal(report.metrics.steps, 40)
  assert.equal(report.waypoint.reason, 'disconnected')
  assert.equal(report.waypoint.steps, null)
  assert.deepEqual(report.waypoint.route, [])
  assert.equal(serializeLevel(gallery), file)
})
