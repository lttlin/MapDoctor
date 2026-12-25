import { DOORS, KEYS } from './level.js'

export const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]]

export function boardOf(level) {
  const tiles = level.rows.join('')
  return {
    tiles, width: level.rows[0].length,
    start: tiles.indexOf('S'), exit: tiles.indexOf('E'),
  }
}

function adjacent(board, cell, dx, dy) {
  const x = cell % board.width + dx
  const next = cell + dx + dy * board.width
  if (x < 0 || x >= board.width || next < 0 || next >= board.tiles.length) return -1
  return next
}

// Shared by replay tests, interactive play and the search. Keys are permanent.
export function move(board, { cell, keys }, dx, dy) {
  if (cell < 0 || cell === board.exit || Math.abs(dx) + Math.abs(dy) !== 1) return null
  const next = adjacent(board, cell, dx, dy)
  const tile = board.tiles[next]
  if (next < 0 || tile === '#') return null
  const door = DOORS.indexOf(tile)
  if (door >= 0 && !(keys & (1 << door))) return null
  const key = KEYS.indexOf(tile)
  return { cell: next, keys: key < 0 ? keys : keys | (1 << key) }
}

function search(board, initialKeys = 0, chests = [], budget) {
  const n = board.tiles.length
  const states = n * (1 << (KEYS.length + chests.length))
  // Repair trials and hints each have a budget. Charge for the whole table
  // before allocating, even if the exit is found early.
  if (budget) {
    if (states > budget.remaining) return null
    budget.remaining -= states
  }
  // The low bits are permanent keys. Optional higher bits track individual
  // chests so revisiting a junction with different loot is a distinct state.
  const keyMask = (1 << KEYS.length) - 1
  const required = (1 << chests.length) - 1
  const loot = new Uint16Array(n)
  chests.forEach((cell, i) => { loot[cell] = 1 << (KEYS.length + i) })
  const parent = new Int32Array(states).fill(-2)
  const queue = new Int32Array(states)
  const first = new Int32Array(n).fill(-1)
  let head = 0, tail = 0
  function enqueue({ cell, keys }, prev) {
    keys |= loot[cell]
    if (cell === board.exit && (keys >> KEYS.length) !== required) return
    const id = keys * n + cell
    if (parent[id] !== -2) return
    parent[id] = prev
    queue[tail++] = id
    if (first[cell] === -1) first[cell] = id
  }
  enqueue({ cell: board.start, keys: initialKeys }, -1)
  // Only the ordinary search needs the full reachability map.
  while (head < tail) {
    if (required && first[board.exit] >= 0) break
    const id = queue[head++]
    const current = { cell: id % n, keys: Math.floor(id / n) }
    for (const [dx, dy] of directions) {
      const next = move(board, current, dx, dy)
      if (next) enqueue(next, id)
    }
  }
  function pathTo(cell) {
    const path = []
    for (let id = first[cell]; id >= 0; id = parent[id]) {
      path.push({ cell: id % n, keys: Math.floor(id / n) & keyMask })
    }
    return path.reverse()
  }
  return { first, pathTo, explored: tail }
}

function islands(board, first) {
  const seen = new Uint8Array(board.tiles.length)
  const groups = []
  function add(group, i) {
    if (i >= 0 && !seen[i] && first[i] < 0 && board.tiles[i] !== '#') {
      group.push(i)
      seen[i] = 1
    }
  }
  for (let i = 0; i < seen.length; i++) {
    const group = []
    add(group, i)
    if (!group.length) continue
    for (const cell of group) {
      for (const [dx, dy] of directions) add(group, adjacent(board, cell, dx, dy))
    }
    groups.push(group)
  }
  return groups
}

function inspectLevel(level) {
  const board = boardOf(level)
  const { tiles, start, exit } = board
  const problems = []
  function report(code, cell, extra = {}) {
    problems.push({ code, cell, ...extra })
  }
  if (start < 0) report('noStart', -1)
  if (exit < 0) report('noExit', -1)
  const total = tiles.replaceAll('#', '').length
  const visits = new Uint16Array(tiles.length)
  if (start < 0) {
    return { board, problems, total, visits, explored: 0, path: [], first: null, reachable: 0 }
  }

  const { first, pathTo, explored } = search(board)
  const path = exit < 0 ? [] : pathTo(exit)
  for (const { cell } of path) visits[cell]++
  const reachable = first.reduce((count, state) => count + Number(state >= 0), 0)
  if (exit >= 0 && !path.length) report('blockedExit', exit)

  for (let i = 0; i < KEYS.length; i++) {
    const door = tiles.indexOf(DOORS[i])
    if (door < 0) continue
    const keys = []
    for (let j = 0; j < tiles.length; j++) if (tiles[j] === KEYS[i]) keys.push(j)
    if (keys.some(j => first[j] >= 0)) continue
    if (!keys.length) {
      report('missingKey', door, { color: i })
      continue
    }

    // A self-lock needs a witness: grant ONLY this color, find an actual path
    // to a matching key, then point at the first matching door on that path.
    const trial = search(board, 1 << i)
    const key = keys.find(j => trial.first[j] >= 0)
    if (key !== undefined) {
      const witness = trial.pathTo(key).find(s => tiles[s.cell] === DOORS[i])
      report('selfLock', witness.cell, { color: i, key })
    } else {
      report('blockedKey', keys[0], { color: i })
    }
  }
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === 'T' && first[i] < 0) report('chest', i)
  }
  const located = new Set(problems.map(p => p.cell))
  for (const cells of islands(board, first)) {
    const cell = cells.find(i => tiles[i] === '.')
    if (cell !== undefined || !cells.some(i => located.has(i))) {
      report('island', cell ?? cells[0], { cells })
    }
  }
  return { board, total, visits, explored, problems, first, path, reachable }
}

function chestCells(board) {
  const chests = []
  for (let i = 0; i < board.tiles.length; i++) if (board.tiles[i] === 'T') chests.push(i)
  return chests
}

// Both real and hypothetical maps use this same objective, including the
// shortcut for an ordinary shortest route that already visits every chest.
function collectionRoute(board, first, path, chests, budget) {
  if (!path.length || chests.some(cell => first[cell] < 0)) return { path: [] }
  const visited = new Set(path.map(state => state.cell))
  if (chests.every(cell => visited.has(cell))) return { path }
  // Bound both Int32 arrays to 8 MiB each. A cap is not evidence of failure.
  const limit = Math.min(12, Math.floor(Math.log2(2 ** 21 / board.tiles.length)) - KEYS.length)
  if (chests.length > limit) return { path: [], chestLimit: limit }
  // A playtest may already hold keys at the start of this route.
  const planned = search(board, path[0].keys, chests, budget)
  if (!planned) return null
  return { path: planned.pathTo(board.exit), collectionStates: planned.explored }
}

export const HINT_STATE_LIMIT = 524288

// Re-root both searches at the player. Open chests no longer need a bit in
// the collection search, even when the player backtracks through their tiles.
export function nextHint(board, { cell, keys, chests }, allChests) {
  if (cell < 0 || board.exit < 0 || cell === board.exit) return null
  const origin = { ...board, start: cell }
  const budget = { remaining: HINT_STATE_LIMIT }
  const ordinary = search(origin, keys, [], budget)
  if (!ordinary) return { status: 'limited' }
  let path = ordinary.pathTo(board.exit)
  if (allChests) {
    const remaining = chestCells(board).filter(i => !chests.has(i))
    const plan = collectionRoute(origin, ordinary.first, path, remaining, budget)
    if (!plan || plan.chestLimit) return { status: 'limited' }
    path = plan.path
  }
  if (!path.length) return { status: 'blocked' }
  const nextCell = path[1].cell
  const dx = nextCell % board.width - cell % board.width
  const direction = dx ? (dx > 0 ? 'right' : 'left') : (nextCell > cell ? 'down' : 'up')
  return { status: 'ready', direction, nextCell, steps: path.length - 1 }
}

export function analyze(level, { allChests = false } = {}) {
  const result = inspectLevel(level)
  if (!allChests) return result
  const { board, first, path } = result
  const chests = chestCells(board)
  result.allChests = true
  result.chestCount = chests.length
  result.exitSteps = path.length ? path.length - 1 : null
  if (!path.length) return result
  Object.assign(result, collectionRoute(board, first, path, chests))
  result.visits.fill(0)
  result.pickedAt = new Map()
  for (const [step, { cell }] of result.path.entries()) {
    result.visits[cell]++
    if (board.tiles[cell] === 'T' && !result.pickedAt.has(cell)) result.pickedAt.set(cell, step)
  }
  return result
}

export const REPAIR_LIMITS = Object.freeze({ walls: 64, states: 524288 })

function frontierWalls({ board: { tiles, width, exit }, first }) {
  const walls = []
  // Permanent keys and undirected moves mean that a useful opening must
  // connect the reachable side (excluding the terminal exit) to a new tile.
  // The new tile can itself be a locked door. Let the solver check its key.
  for (let cell = width + 1; cell < tiles.length - width; cell++) {
    if (tiles[cell] !== '#' || cell % width === 0 || cell % width === width - 1) continue
    const neighbors = [cell - 1, cell + 1, cell - width, cell + width]
    if (neighbors.some(i => first[i] >= 0 && i !== exit) &&
        neighbors.some(i => first[i] < 0 && tiles[i] !== '#')) walls.push(cell)
  }
  return walls
}

// Run only on committed failures. A non-null best always has a complete
// witness path. Equal-length routes keep the first wall in row-major order.
export function suggestRepair(result) {
  const { board, first, path, allChests, chestLimit } = result
  if (!first || board.exit < 0 || path.length || chestLimit) return null
  const walls = frontierWalls(result)
  const chests = allChests ? chestCells(board) : []
  const budget = { remaining: REPAIR_LIMITS.states }
  let best = null, tested = 0, limited = false
  for (const cell of walls) {
    if (tested >= REPAIR_LIMITS.walls) break
    const tiles = board.tiles.slice(0, cell) + '.' + board.tiles.slice(cell + 1)
    const trial = { ...board, tiles }
    const ordinary = search(trial, 0, [], budget)
    if (!ordinary) break
    tested++
    const route = ordinary.pathTo(board.exit)
    const plan = allChests ? collectionRoute(trial, ordinary.first, route, chests, budget) : { path: route }
    if (!plan || plan.chestLimit) {
      limited = true
      continue
    }
    if (plan.path.length && (!best || plan.path.length < best.path.length)) {
      best = { cell, steps: plan.path.length - 1, path: plan.path }
    }
  }
  return {
    best, tested, candidates: walls.length, limited: limited || tested < walls.length,
    reservedStates: REPAIR_LIMITS.states - budget.remaining,
  }
}
