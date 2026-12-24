import test from 'node:test'
import assert from 'node:assert/strict'
import ruins from '../examples/ruins.json' with { type: 'json' }
import vault from '../examples/vault.json' with { type: 'json' }
import gallery from '../examples/gallery.json' with { type: 'json' }
import { paint } from '../src/level.js'
import { analyze, move, REPAIR_LIMITS, suggestRepair } from '../src/solver.js'
import { diagnosticReport } from '../src/report.js'
import { languages, setLanguage } from '../src/messages.js'

const repairFor = (level, allChests = false) => suggestRepair(analyze(level, { allChests }))

function verify(level, allChests, x, y, steps) {
  const original = JSON.stringify(level)
  const result = analyze(level, { allChests })
  const { best } = suggestRepair(result)
  assert.equal(JSON.stringify(level), original)
  assert.equal(result.path.length, 0)
  assert.equal(best.cell, y * result.board.width + x)
  assert.equal(best.steps, steps)
  assert.equal(result.board.tiles[best.cell], '#')
  const fixed = analyze(paint(level, best.cell, '.'), { allChests })
  assert.deepEqual(fixed.path, best.path)
  assert.equal(fixed.path.length - 1, steps)
  assert.ok(fixed.visits[best.cell])
  const { board } = fixed
  const picked = new Set()
  let state = { cell: board.start, keys: 0 }
  for (const next of best.path.slice(1)) {
    const dx = next.cell % board.width - state.cell % board.width
    const dy = Math.floor(next.cell / board.width) - Math.floor(state.cell / board.width)
    state = move(board, state, dx, dy)
    assert.deepEqual(state, next)
    if (board.tiles[state.cell] === 'T') picked.add(state.cell)
  }
  assert.equal(state.cell, board.exit)
  if (allChests) assert.equal(picked.size, result.chestCount)
}

test('example fixes are deterministic, respect the active objective and replay exactly', () => {
  verify(vault, false, 12, 7, 32)
  verify(vault, true, 20, 10, 58)
  verify(ruins, true, 16, 2, 68)
  assert.equal(repairFor(ruins), null)
  assert.equal(repairFor(gallery, true), null)
})

test('no suggestions for incomplete or planner-limited maps', () => {
  for (const rows of [['#E'], ['S#'], ['###'], ['SE.............','TTTTTTTTTTTTTTT']]) {
    assert.equal(repairFor({ rows }, true), null)
  }
})

test('never change perimeter walls, keys, doors or other objects, even if it would help', () => {
  for (const rows of [
    ['S#E'], ['S','#','E'], ['S#E', '###', '###'],
    ['#####','#SAE#','#####'], ['#####','#SET#','#####'],
    ['#######','#S#A.E#','#######'], ['########','#S##..E#','########'],
  ]) {
    const result = repairFor({ rows }, true)
    assert.equal(result.best, null)
    assert.equal(result.limited, false)
    assert.equal(result.tested, result.candidates)
  }
  // A border shortcut would take two steps. Only the four-step detour is legal.
  verify({ rows: ['S#E', '.#.', '###'] }, false, 1, 1, 4)
  verify({ rows: ['########','#Sa#A.E#','########'] }, false, 3, 1, 5)
  // Reaching the exit after opening a wall does not mean the chest is collectible.
  const sealed = { rows: ['######','#S#ET#','######'] }
  verify(sealed, false, 2, 1, 2)
  assert.equal(repairFor(sealed, true).best, null)
})

test('a full direct route remains verifiable above the separate collection planner cap', () => {
  const row = '#S#' + 'T'.repeat(14) + 'E#'
  const edge = '#'.repeat(row.length)
  verify({ rows: [edge, row, edge] }, true, 2, 1, 16)
})

test('a single expensive collection trial stops before allocating a table over budget', () => {
  for (const count of [6,7]) {
    const rows = Array(64).fill('#'.repeat(64))
    rows[1] = '#S#E' + '#'.repeat(60)
    for (let y = 2; y < count+2; y++) rows[y] = '#T' + '#'.repeat(62)
    const repair = repairFor({ rows }, true)
    assert.equal(repair.best, null)
    assert.equal(repair.limited, true)
    assert.equal(repair.tested, 1)
    assert.equal(repair.reservedStates, 64 * 64 * 8)
  }
})

test('64×64 searches cap total reserved states, with and without a verified result', () => {
  for (const twoWalls of [false, true]) {
    const row = '#' + '.'.repeat(19) + '#' + '.'.repeat(19) + (twoWalls ? '#' : '.') + '.'.repeat(22) + '#'
    const rows = Array(64).fill(row)
    rows[0] = rows[63] = '#'.repeat(64)
    rows[1] = '#S' + row.slice(2)
    rows[62] = row.slice(0,62) + 'E#'
    const repair = repairFor({ rows })
    assert.equal(repair.candidates, 62)
    assert.equal(repair.tested, 16)
    assert.equal(repair.reservedStates, REPAIR_LIMITS.states)
    assert.equal(repair.limited, true)
    assert.equal(repair.best?.steps, twoWalls ? undefined : 122)
    const data = diagnosticReport(analyze({ rows })).repair
    assert.equal(data.status, twoWalls ? 'limited' : 'verified')
    assert.equal(data.limited, true)
  }
})

test('many small rooms hit the distinct wall cap before the state cap', () => {
  const rows = Array.from({ length: 24 }, (_, y) => Array.from({ length: 32 }, (_, x) => {
    if (x === 0 || x === 31 || y === 0 || y === 23) return '#'
    if (y === 1) return x === 1 ? 'S' : '.'
    if (x === 3 && y === 22) return 'E'
    return x % 4 === 1 || (y > 2 && x % 2 === 1) ? '.' : '#'
  }).join(''))
  const repair = repairFor({ rows })
  assert.ok(repair.candidates > REPAIR_LIMITS.walls)
  assert.equal(repair.tested, REPAIR_LIMITS.walls)
  assert.ok(repair.reservedStates < REPAIR_LIMITS.states)
  assert.equal(repair.limited, true)
})

test('the report separates localized proposals from the original verdict and route', () => {
  const changes = new Set(), misses = new Set()
  try {
    for (const language of Object.keys(languages)) {
      setLanguage(language)
      const report = diagnosticReport(analyze(ruins, { allChests: true }))
      const { repair } = report
      assert.equal(report.status, 'unsolvable')
      assert.equal(report.metrics.steps, null)
      assert.equal(report.exitSteps, 40)
      assert.deepEqual(report.route, [])
      assert.deepEqual(repair.position, { x: 16, y: 2 })
      assert.equal(repair.status, 'verified')
      assert.equal(repair.steps, 68)
      assert.equal(repair.from, '#')
      assert.equal(repair.to, '.')
      assert.ok(!('path' in repair))
      assert.ok(!JSON.stringify(report).includes(ruins.name))
      changes.add(repair.message)
      const miss = diagnosticReport(analyze({rows:['S#E']})).repair
      assert.equal(miss.status, 'not-found')
      assert.ok(!('position' in miss))
      misses.add(miss.message)
    }
  } finally { setLanguage('en') }
  assert.equal(changes.size, 6)
  assert.equal(misses.size, 6)
})

// Use every interior wall as an oracle against the cheaper frontier filter.
test('frontier filtering agrees with exhaustive one-wall edits for both goals', () => {
  let seed = 9821, examined = 0, solutions = 0
  for (let sample = 0; sample < 160; sample++) {
    const symbols = '....######aAbBT'
    let tiles = 'S'
    while (tiles.length < 29) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
      tiles += symbols[seed % symbols.length]
    }
    const level = { rows: (tiles + 'E').match(/.{6}/g) }
    for (const allChests of [false,true]) {
      const repair = repairFor(level, allChests)
      if (!repair || repair.limited) continue
      examined++
      let expected = null
      for (let y = 1; y < 4; y++) for (let x = 1; x < 5; x++) {
        const cell = y*6 + x
        if (tiles[cell] !== '#') continue
        const { path } = analyze(paint(level, cell, '.'), { allChests })
        if (path.length && (!expected || path.length < expected.path.length)) {
          expected = { cell, path, steps: path.length-1 }
        }
      }
      if (expected) solutions++
      assert.deepEqual(repair.best, expected, tiles)
    }
  }
  assert.ok(examined > 100 && solutions > 10)
})
