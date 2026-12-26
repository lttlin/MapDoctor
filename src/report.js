import { KEYS } from './level.js'
import { suggestRepair } from './solver.js'
import { colorNames, language, t } from './messages.js'

function point(cell, width) {
  return cell < 0 ? null : { x: cell % width, y: Math.floor(cell / width) }
}

export function summarize({ board, path, first, total, reachable, explored, chestLimit }) {
  const { width, tiles, start, exit } = board
  const status = start < 0 || exit < 0 ? 'wait' : chestLimit ? 'limit' : path.length ? 'pass' : 'fail'
  let chests = 0, found = 0
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === 'T') {
      chests++
      if (first?.[i] >= 0) found++
    }
  }
  return {
    width, height: tiles.length / width, status,
    steps: path.length ? path.length - 1 : null,
    tiles: total, reachableTiles: first ? reachable : null,
    chests, reachableChests: first ? found : null,
    exploredStates: first ? explored : null,
  }
}

export function describeIssue(problem, width, allChests = false) {
  const { code, cell, color, key, cells } = problem
  const warning = code === 'island' || (!allChests && code === 'chest')
  const colorName = color === undefined ? '' : t(colorNames[color])
  const fix = cells?.length === 1 ? 'islandFixOne' : code + 'Fix'
  const lockedKey = key === undefined ? undefined : point(key, width)
  const location = lockedKey ? '(' + lockedKey.x + ', ' + lockedKey.y + ')' : ''
  return {
    code, severity: warning ? 'warning' : 'error',
    message: t(code, colorName), suggestion: t(fix, cells?.length ?? location),
    position: point(cell, width), keyType: KEYS[color], lockedKey,
    areaSize: cells?.length,
  }
}

// Keep stable codes alongside localized prose. Never include file paths or the level name.
export function statusLabel(result, status) {
  if (status === 'limit') return t('limit', result.chestLimit)
  if (result.allChests && status !== 'wait') return t(status === 'pass' ? 'passAll' : 'failAll')
  return t(status)
}

// The report and exported route still describe the current map. Keep the
// hypothetical edit separate, without its trial board or full witness path.
export function describeRepair(repair, width) {
  const { best, limited, tested, candidates, reservedStates } = repair
  const status = best ? 'verified' : limited ? 'limited' : 'not-found'
  return {
    status, limited, tested, candidates, reservedStates,
    message: t(best ? 'repairChange' : limited ? 'repairLimited' : 'repairNotFound'),
    ...(best && { position: point(best.cell, width), from: '#', to: '.', steps: best.steps }),
  }
}

function routeEntries({ path, pickedAt }, width) {
  return path.map(({ cell, keys }, i) => ({
    ...point(cell, width),
    keys: [...KEYS].filter((_, i) => keys & (1 << i)),
    ...(pickedAt?.get(cell) === i && { chest: true }),
  }))
}

function describeWaypoint(plan, width) {
  const { cell, status, reason, steps, delta, viaStep } = plan
  return {
    position: point(cell, width), status, ...(reason && { reason }),
    steps, delta, viaStep, route: routeEntries(plan, width),
  }
}

export function diagnosticReport(result, repair = suggestRepair(result), waypoint) {
  const { status, ...metrics } = summarize(result)
  return {
    schema: 'MapDoctor/1', language,
    status: { wait: 'incomplete', pass: 'solvable', fail: 'unsolvable', limit: 'limited' }[status],
    label: statusLabel(result, status), metrics,
    ...(result.allChests && { objective: 'all-chests', exitSteps: result.exitSteps,
      chestLimit: result.chestLimit, collectionStates: result.collectionStates ?? 0 }),
    ...(repair && { repair: describeRepair(repair, metrics.width) }),
    issues: result.problems.map(problem => describeIssue(problem, metrics.width, result.allChests)),
    route: routeEntries(result, metrics.width),
    ...(waypoint && { waypoint: describeWaypoint(waypoint, metrics.width) }),
  }
}

export function importFailure(error) {
  const known = ['size', 'json', 'name', 'shape', 'tile', 'unique']
  const code = known.includes(error.message) ? 'invalid_' + error.message : 'importFail'
  return { schema: 'MapDoctor/1', language, status: 'invalid', code, message: t(code) }
}
