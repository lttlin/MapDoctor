import test from 'node:test'
import assert from 'node:assert/strict'
import gallery from '../examples/gallery.json' with { type: 'json' }
import ruins from '../examples/ruins.json' with { type: 'json' }
import vault from '../examples/vault.json' with { type: 'json' }
import { Playtest } from '../src/playtest.js'
import { diagnosticReport } from '../src/report.js'
import { analyze, HINT_STATE_LIMIT } from '../src/solver.js'

const moves = { right: [1,0], down: [0,1], left: [-1,0], up: [0,-1] }
function hinted(level, allChests = true) {
  const play = new Playtest(analyze(level, { allChests }))
  play.setHint(true)
  return play
}

test('both gallery goals replan a detour without moving or changing the original analysis', () => {
  for (const [allChests, distance] of [[false, 56], [true, 72]]) {
    const result = analyze(gallery, { allChests })
    const snapshot = structuredClone(result)
    const report = diagnosticReport(result)
    const play = new Playtest(result)
    assert.equal(play.hint, null)
    play.setHint(true)
    assert.deepEqual(play.hint, { status: 'ready', direction: 'right', nextCell: 129, steps: distance })
    assert.equal(play.steps, 0)
    assert.equal(play.canStepBack, false)
    assert.ok(play.walk(-1,0))
    assert.deepEqual(play.hint, { status: 'ready', direction: 'right', nextCell: 128, steps: distance + 1 })
    assert.ok(play.stepBack())
    assert.equal(play.hint.steps, distance)
    play.setHint(false)
    assert.ok(play.walk(-1,0))
    assert.equal(play.hint, null)
    play.setHint(true)
    for (let left = distance + 1; left > 0; left--) {
      const { status, direction, nextCell, steps } = play.hint
      assert.equal(status, 'ready')
      assert.equal(steps, left)
      assert.ok(play.walk(...moves[direction]))
      assert.equal(play.cell, nextCell)
    }
    assert.ok(play.won)
    assert.equal(play.steps, distance + 2)
    assert.equal(play.hint, null)
    play.setHint(true)
    assert.equal(play.hint, null)
    assert.ok(play.stepBack())
    play.setHint(true)
    assert.equal(play.hint.steps, 1)
    assert.deepEqual(result, snapshot)
    assert.deepEqual(diagnosticReport(result), report)
  }
})

test('the same junction changes direction with keys and loot, including when undoing pickups', () => {
  const play = hinted({ rows: ['S.A.E', '#a#T#'] })
  const expected = [
    [0, 'right'], [1, 'down'], [6, 'up'], [1, 'right'], [2, 'right'],
    [3, 'down'], [8, 'up'], [3, 'right'],
  ]
  function verify(i) {
    const [cell, direction] = expected[i]
    assert.equal(play.cell, cell)
    assert.equal(play.hint.direction, direction)
    assert.equal(play.hint.steps, expected.length - i)
    assert.equal(play.keys, Number(i >= 2))
    assert.equal(play.chests.size, Number(i >= 6))
    if (i === 1 || i === 5) {
      const before = play.hint
      assert.equal(play.walk(1,0), false)
      assert.equal(play.hint, before)
    }
  }
  for (let i = 0; i < expected.length; i++) {
    verify(i)
    if (i < expected.length - 1) assert.ok(play.walk(...moves[play.hint.direction]))
  }
  for (let i = expected.length - 2; i >= 0; i--) {
    assert.ok(play.stepBack())
    verify(i)
  }
})

test('an exit is terminal, and one-column boards still give vertical directions', () => {
  assert.equal(hinted({ rows: ['.E'] }).hint, null)
  assert.equal(hinted({ rows: ['S.'] }).hint, null)
  assert.equal(hinted({ rows: ['S','T','E'] }).hint.direction, 'down')
  assert.equal(hinted({ rows: ['E','S'] }).hint.direction, 'up')
  assert.equal(hinted({ rows: ['SET'] }, false).hint.steps, 1)
  for (const [level, all] of [[{rows:['SET']}, true], [vault, false], [ruins, true]]) {
    const play = hinted(level, all)
    assert.deepEqual(play.hint, { status: 'blocked' })
    assert.equal(play.canStepBack, false)
  }
  assert.equal(hinted(ruins, false).hint.steps, 40)
})

test('a bounded hint can recover as chests open and hits the cap again on step back', () => {
  const rows = Array(64).fill('#'.repeat(64))
  rows[0] = 'SE' + '#'.repeat(62)
  rows[1] = 'TTTT' + '#'.repeat(60)
  // The combined ordinary and collection tables exceed the hint budget,
  // even though the editor can afford the full seven-step solution.
  assert.equal(HINT_STATE_LIMIT, 524288)
  const result = analyze({ rows }, { allChests: true })
  assert.equal(result.path.length, 8)
  const play = new Playtest(result)
  play.setHint(true)
  assert.deepEqual(play.hint, { status: 'limited' })
  assert.ok(play.walk(0,1))
  assert.deepEqual(play.hint, { status: 'ready', direction: 'right', nextCell: 65, steps: 6 })
  assert.ok(play.stepBack())
  assert.deepEqual(play.hint, { status: 'limited' })
  assert.equal(hinted({ rows: ['SE' + '#'.repeat(11), 'T'.repeat(13)] }).hint.status, 'limited')
  assert.equal(hinted({ rows: ['S' + 'T'.repeat(60) + 'E'] }).hint.steps, 61)
})
