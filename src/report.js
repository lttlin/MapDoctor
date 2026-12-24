import { KEYS } from './level.js'
import { colorNames, language, t } from './messages.js'

function point(cell, width) {
  return cell < 0 ? null : { x: cell % width, y: Math.floor(cell / width) }
}

export function summarize({ board, path, first, total, reachable, explored }) {
  const { width, tiles, start, exit } = board
  const status = start < 0 || exit < 0 ? 'wait' : path.length ? 'pass' : 'fail'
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

export function describeIssue(problem, width) {
  const { code, cell, color, key, cells } = problem
  const warning = code === 'island' || code === 'chest'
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
export function diagnosticReport(result) {
  const { status, ...metrics } = summarize(result)
  return {
    schema: 'MapDoctor/1', language,
    status: { wait: 'incomplete', pass: 'solvable', fail: 'unsolvable' }[status],
    label: t(status), metrics,
    issues: result.problems.map(problem => describeIssue(problem, metrics.width)),
    route: result.path.map(({ cell, keys }) => ({
      ...point(cell, metrics.width),
      keys: [...KEYS].filter((_, i) => keys & (1 << i)),
    })),
  }
}

export function importFailure(error) {
  const known = ['size', 'json', 'name', 'shape', 'tile', 'unique']
  const code = known.includes(error.message) ? 'invalid_' + error.message : 'importFail'
  return { schema: 'MapDoctor/1', language, status: 'invalid', code, message: t(code) }
}
