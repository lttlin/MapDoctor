import test from 'node:test'
import assert from 'node:assert/strict'
import gallery from '../examples/gallery.json' with { type: 'json' }
import { analyze } from '../src/solver.js'
import { Playtest, PLAY_HISTORY_LIMIT } from '../src/playtest.js'

const run = (...rows) => new Playtest(analyze({ rows }, { allChests: true }))

test('Twin Key Gallery can be walked and reversed through both keys, doors, chests and the exit', () => {
  const result = analyze(gallery, { allChests: true })
  const { board, path, pickedAt } = result
  const replay = JSON.stringify(path)
  const play = new Playtest(result)
  function verify(i) {
    assert.equal(play.steps, i)
    assert.equal(play.cell, path[i].cell)
    assert.equal(play.keys, path[i].keys)
    const collected = [...pickedAt].filter(([, step]) => step <= i).map(([cell]) => cell)
    assert.deepEqual([...play.chests], collected)
    assert.equal(play.remainingChests, 2 - collected.length)
    assert.equal(play.canStepBack, i > 0)
    assert.equal(play.won, i === 72)
  }
  assert.equal(path.length, 73)
  verify(0)
  for (let i = 1; i < path.length; i++) {
    const from = path[i-1].cell, to = path[i].cell
    const dx = to % board.width - from % board.width
    const dy = Math.floor(to / board.width) - Math.floor(from / board.width)
    assert.ok(play.walk(dx, dy))
    verify(i)
  }
  assert.equal(play.walk(-1,0), false)
  for (let i = 71; i >= 0; i--) {
    assert.ok(play.stepBack())
    verify(i)
  }
  assert.equal(play.stepBack(), false)
  assert.equal(JSON.stringify(path), replay)
  assert.equal(board.tiles, gallery.rows.join(''))
})

test('blocked moves do not enter history and undoing a key relocks its door', () => {
  const play = run('S.AE','#a##')
  for (const [dx,dy] of [[0,0],[0,1],[-1,0],[0,-1],[1,1],[2,0]]) {
    assert.equal(play.walk(dx,dy), false)
  }
  assert.equal(play.canStepBack, false)
  assert.ok(play.walk(1,0))
  assert.equal(play.walk(1,0), false)
  assert.equal(play.steps, 1)
  assert.ok(play.walk(0,1))
  assert.ok(play.walk(0,-1))
  assert.ok(play.walk(1,0))
  assert.equal(play.cell, 2)
  assert.ok(play.stepBack())
  assert.equal(play.keys, 1)
  assert.ok(play.stepBack())
  assert.ok(play.stepBack())
  assert.equal(play.keys, 0)
  assert.equal(play.walk(1,0), false)
  assert.ok(play.stepBack())
  assert.equal(play.cell, 0)
  assert.equal(play.canStepBack, false)
})

test('revisiting a chest or a second key of the same color preserves earlier pickups', () => {
  const play = run('SaaT.E')
  for (let i = 0; i < 4; i++) assert.ok(play.walk(1,0))
  assert.ok(play.walk(-1,0))
  assert.ok(play.stepBack())
  assert.deepEqual([...play.chests], [3])
  assert.ok(play.stepBack())
  assert.equal(play.chests.size, 1)
  assert.ok(play.stepBack())
  assert.equal(play.chests.size, 0)
  assert.ok(play.stepBack())
  assert.equal(play.keys, 1)
  assert.ok(play.stepBack())
  assert.equal(play.keys, 0)
})

test('backtracking from a win reopens play and undoing a pickup restores the exit requirement', () => {
  const play = run('S.E','#T#')
  assert.ok(play.walk(1,0))
  assert.equal(play.walk(1,0), false)
  assert.ok(play.walk(0,1))
  assert.ok(play.walk(0,-1))
  assert.ok(play.walk(1,0))
  assert.ok(play.won)
  assert.equal(play.steps, 4)
  assert.ok(play.stepBack())
  assert.equal(play.won, false)
  assert.ok(play.walk(-1,0)) // Take another branch instead of heading to the exit again.
  assert.equal(play.cell, 0)
  for (let i = 0; i < 3; i++) assert.ok(play.stepBack())
  assert.equal(play.steps, 1)
  assert.equal(play.remainingChests, 1)
  assert.equal(play.walk(1,0), false)
  assert.equal(run('S.E','#T#').canStepBack, false)
})

test('an ordinary run may exit without the chest and return to take the optional branch', () => {
  const play = new Playtest(analyze({ rows: ['S.E','#T#'] }))
  assert.ok(play.walk(1,0))
  assert.ok(play.walk(1,0))
  assert.ok(play.won)
  assert.ok(play.stepBack())
  assert.ok(play.walk(0,1))
  assert.deepEqual([...play.chests], [4])
  assert.ok(play.stepBack())
  assert.equal(play.chests.size, 0)
  assert.equal(play.steps, 1)
})

test('history wraps, keeps older pickups and cannot resurrect overwritten branches', () => {
  const play = run('SaT..E')
  for (let i = 0; i < 3; i++) assert.ok(play.walk(1,0))
  for (let i = 0; i < PLAY_HISTORY_LIMIT + 5; i++) {
    assert.ok(play.walk(-1,0))
    assert.ok(play.walk(1,0))
  }
  const oldest = play.steps - PLAY_HISTORY_LIMIT
  for (let i = 0; i < PLAY_HISTORY_LIMIT; i++) assert.ok(play.stepBack())
  assert.equal(play.stepBack(), false)
  assert.equal(play.steps, oldest)
  assert.equal(play.keys, 1)
  assert.deepEqual([...play.chests], [2])
  assert.ok(play.walk(1,0))
  assert.ok(play.stepBack())
  assert.equal(play.steps, oldest)
  assert.equal(play.stepBack(), false)
})
