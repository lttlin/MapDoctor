import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseLevel, paint } from '../src/level.js'
import { analyze, move, planVia } from '../src/solver.js'

const example = name => parseLevel(readFileSync(new URL('../examples/' + name + '.json', import.meta.url), 'utf8'))
const run = (...rows) => analyze(parseLevel(JSON.stringify({ name: 'test', rows })))
const issues = result => result.problems.map(p => p.code)

function verifyReplay({ board, path, visits }) {
  assert.deepEqual(path[0], { cell: board.start, keys: 0 })
  assert.equal(path.at(-1).cell, board.exit)
  assert.equal(visits.reduce((a,b) => a+b), path.length)
  for (let i = 1; i < path.length; i++) {
    const a = path[i-1].cell, b = path[i].cell, w = board.width
    const step = move(board, path[i-1], b%w - a%w, Math.floor(b/w) - Math.floor(a/w))
    assert.deepEqual(step, path[i])
  }
}

test('a key can require revisiting an old cell with new inventory', () => {
  const r = run('S.AE', '#a##')
  assert.deepEqual(r.path.map(s => s.cell), [0,1,5,1,2,3])
  assert.equal(r.visits[1], 2)
  assert.equal(r.path[1].keys, 0)
  assert.equal(r.path[3].keys, 1)
  verifyReplay(r)
})

test('all three colors, reusable keys, no diagonal shortcut or row wrap', () => {
  const r = run('SabBAAccCE')
  assert.equal(r.path.at(-1).keys, 7)
  verifyReplay(r)
  assert.equal(run('#S','E#').path.length, 0)
  assert.equal(run('SaBE').path.length, 0)
  assert.equal(move(r.board,r.path[0],1,1), null)
})

test('the exit is terminal, even for reachability; search continues elsewhere', () => {
  const r = run('SE.T', '.###', 'T###')
  assert.equal(r.path.length, 2)
  assert.equal(r.reachable, 4)
  assert.equal(r.first[2], -1)
  assert.ok(r.first[8] >= 0)
  assert.deepEqual(issues(r), ['chest', 'island'])
  assert.equal(move(r.board,r.path.at(-1),1,0), null)
})

test('self-lock requires a witness door. Distinguish walls and missing keys', () => {
  const r = run('A#S.A.aE')
  const lock = r.problems.find(p => p.code === 'selfLock')
  assert.equal(lock.key, 6)
  assert.equal(lock.cell, 4)
  assert.ok(issues(run('S.A#aE')).includes('blockedKey'))
  assert.ok(!issues(run('S.A#aE')).includes('selfLock'))
  assert.ok(issues(run('S.AE')).includes('missingKey'))
  assert.deepEqual(issues(run('SaA.aE')), [])
})

test('unreachable terrain, separate components and incomplete edits', () => {
  const r = run('S.E#.#T##a')
  assert.equal(r.reachable, 3)
  assert.deepEqual(issues(r), ['chest','island','island'])
  assert.deepEqual(issues(run('...')), ['noStart','noExit'])
  assert.equal(run('..E').first, null)
  assert.equal(run('S.').reachable, 2)
  assert.equal(run('#').total, 0)
})

test('Mosslight Ruins has a 40-step solution; removing one wall repairs both findings', () => {
  const level = example('ruins')
  const r = analyze(level)
  verifyReplay(r)
  assert.equal(r.path.length-1, 40)
  assert.equal(r.total-r.reachable, 15)
  assert.deepEqual(issues(r), ['chest','island'])
  assert.deepEqual(issues(analyze(paint(level, 2*23+16, '.'))), [])
})

test('gallery requires two colors and has full coverage', () => {
  const r = analyze(example('gallery'))
  assert.deepEqual(r.problems, [])
  assert.equal(r.path.length-1, 56)
  assert.equal(r.path.at(-1).keys, 3)
  assert.equal(r.total, r.reachable)
  verifyReplay(r)
})

test('vault cannot be solved until its key is moved outside', () => {
  const level = example('vault')
  const r = analyze(level)
  assert.deepEqual(issues(r), ['blockedExit','selfLock','island'])
  const fixed = paint(paint(level, r.problems[1].key, '.'), 2*23+13, 'a')
  const solved = analyze(fixed)
  assert.deepEqual(solved.problems, [])
  verifyReplay(solved)
})

test('maximum supported map fits the state bound', () => {
  const rows = Array(64).fill('.'.repeat(64))
  rows[0] = 'S.a.b.c' + '.'.repeat(57)
  rows[63] = '.'.repeat(63) + 'E'
  const r = run(...rows)
  assert.equal(r.path.length, 127)
  assert.ok(r.explored > 30000 && r.explored <= 32768)
  assert.equal(r.reachable, 4096)
  verifyReplay(r)
})

test('full collection takes a detour and treats the exit as terminal', () => {
  const all = level => analyze(level, { allChests: true })
  const ruins = example('ruins')
  const blocked = all(ruins)
  assert.equal(blocked.exitSteps, 40)
  assert.equal(blocked.path.length, 0)
  assert.equal(blocked.visits.some(Boolean), false)
  const fixed = all(paint(ruins, 2*23+16, '.'))
  assert.equal(fixed.path.length - 1, 68)
  verifyReplay(fixed)
  const gallery = all(example('gallery'))
  assert.equal(gallery.exitSteps, 56)
  assert.equal(gallery.path.length - 1, 72)
  assert.deepEqual([...gallery.pickedAt.values()], [34,58])
  assert.equal(gallery.path.at(-1).keys, 3)
  verifyReplay(gallery)
  assert.equal(all({rows:['SET']}).path.length, 0)
  assert.equal(all({rows:['S.E']}).path.length, 3)
  assert.equal(all({rows:['T.E']}).first, null)
  assert.equal(all({rows:['ST.']}).exitSteps, null)
  const repeated = all({rows:['ST.E','#T##']})
  verifyReplay(repeated)
  assert.equal(repeated.visits[1], 2)
  assert.equal(repeated.pickedAt.get(1), 1)
  assert.equal(repeated.pickedAt.size, 2)
})

test('large collection searches report a limit without claiming the map is impossible', () => {
  const rows = Array(64).fill('.'.repeat(64))
  rows[0] = 'SE' + '.'.repeat(62)
  rows[1] = 'T'.repeat(7) + '.'.repeat(57)
  const limited = analyze({rows}, {allChests:true})
  assert.equal(limited.chestLimit, 6)
  assert.equal(limited.exitSteps, 1)
  assert.equal(limited.path.length, 0)
  assert.deepEqual(limited.problems, [])
  // No larger search is needed if the shortest exit route already collects all.
  const direct = analyze({rows:['S' + 'T'.repeat(60) + 'E']}, {allChests:true})
  assert.equal(direct.path.length, 62)
  assert.equal(direct.pickedAt.size, 60)
  verifyReplay(direct)
})

// Independent, deliberately simple frontier enumeration using string inventories.
function reference(rows, allChests = false, via = null) {
  const reachable = new Set(), states = new Set()
  const needed = rows.join('').split('T').length - 1
  let queue = [[0,0,'',[],via === null]], steps = 0, goal = Infinity
  while (queue.length) {
    const next = []
    for (const [x,y,inventory,found,passed] of queue) {
      const tile = rows[y]?.[x]
      if (!tile || tile === '#' || ('ABC'.includes(tile) && !inventory.includes(tile.toLowerCase()))) continue
      const bag = [...new Set(inventory + ('abc'.includes(tile) ? tile : ''))].sort().join('')
      const loot = allChests && tile === 'T' ? [...new Set([...found, x + y*rows[0].length])].sort() : found
      const seen = passed || x + y*rows[0].length === via
      const key = [x,y,bag,seen,...loot].join(',')
      if (states.has(key)) continue
      states.add(key)
      reachable.add(x+y*rows[0].length)
      if (tile === 'E') {
        if (seen && (!allChests || loot.length === needed)) goal = Math.min(goal, steps)
      } else next.push([x-1,y,bag,loot,seen],[x+1,y,bag,loot,seen],[x,y-1,bag,loot,seen],[x,y+1,bag,loot,seen])
    }
    queue = next
    steps++
  }
  return { reachable, goal: goal === Infinity ? -1 : goal }
}

test('300 deterministic maps match an independent inventory search cell by cell', () => {
  let seed = 672
  const options = '....##aAbBcCT'
  for (let i = 0; i < 300; i++) {
    let tiles = 'S'
    while (tiles.length < 19) {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
      tiles += options[seed % options.length]
    }
    const rows = (tiles + 'E').match(/.{5}/g)
    const expected = reference(rows)
    const result = run(...rows)
    assert.equal(result.path.length-1,expected.goal,tiles)
    for (let j = 0; j < 20; j++) assert.equal(result.first[j] >= 0, expected.reachable.has(j), tiles)
    if (result.path.length) verifyReplay(result)
    const full = analyze({rows}, {allChests:true})
    assert.equal(full.path.length - 1, reference(rows, true).goal, tiles)
    assert.deepEqual(full.first, result.first)
    if (full.path.length) {
      verifyReplay(full)
      assert.equal(full.pickedAt.size, full.chestCount)
    }
    const cell = i % 20
    for (const base of [result, full]) {
      const plan = planVia(base, cell)
      const { goal } = reference(rows, !!base.allChests, cell)
      assert.equal(plan.path.length - 1, goal, tiles + ' via ' + cell)
      if (goal < 0) continue
      verifyReplay({ ...plan, board: base.board })
      assert.equal(plan.path[plan.viaStep].cell, cell)
      assert.ok(plan.delta >= 0)
      if (base.allChests) assert.equal(plan.pickedAt.size, base.chestCount)
    }
  }
})
