// Rows are the storage format. The editor and solver use row-major cell indices.
export const KEYS = 'abc'
export const DOORS = 'ABC'
export const SYMBOLS = '.#SET' + KEYS + DOORS
export const MAX_SIDE = 64
export const FILE_LIMIT = 64 * 1024

export function parseLevel(text) {
  if (text.length > FILE_LIMIT) throw new Error('size')
  let value
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('json')
  }
  const { name, rows } = value ?? {}
  if (typeof name !== 'string' || !name.trim() || name.length > 48 || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new Error('name')
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_SIDE || typeof rows[0] !== 'string' ||
      !rows[0].length || rows[0].length > MAX_SIDE ||
      rows.some(row => typeof row !== 'string' || row.length !== rows[0].length)) {
    throw new Error('shape')
  }
  const cells = rows.join('')
  if ([...cells].some(tile => !SYMBOLS.includes(tile))) throw new Error('tile')
  if (['S', 'E'].some(tile => cells.indexOf(tile) !== cells.lastIndexOf(tile))) throw new Error('unique')
  return { name: name.trim(), rows }
}

export function serializeLevel(level) {
  return JSON.stringify({ name: level.name, rows: level.rows }, null, 2) + '\n'
}

export function blankLevel(name, width, height) {
  const rows = Array.from({ length: height }, (_, y) => {
    if (y === 0 || y === height - 1) return '#'.repeat(width)
    return '#' + '.'.repeat(width - 2) + '#'
  })
  return paint(paint({ name, rows }, width + 1, 'S'), width * (height - 1) - 2, 'E')
}

export function paint(level, index, tile) {
  const width = level.rows[0].length
  const cells = [...level.rows.join('')]
  if (cells[index] === undefined || cells[index] === tile) return level
  if (tile === 'S' || tile === 'E') {
    const prev = cells.indexOf(tile)
    if (prev >= 0) cells[prev] = '.'
  }
  cells[index] = tile
  return { ...level, rows: level.rows.map((_, i) => cells.slice(i * width, (i + 1) * width).join('')) }
}

// Interpolate skipped cells between pointer events, keeping walls 4-connected.
export function stroke(from, to, width) {
  let x = from % width, y = Math.floor(from / width)
  const dx = to % width - x, dy = Math.floor(to / width) - y
  const count = Math.max(Math.abs(dx), Math.abs(dy))
  const cells = [from]
  for (let i = 1; i <= count; i++) {
    const nx = from % width + Math.round(dx * i / count)
    const ny = Math.floor(from / width) + Math.round(dy * i / count)
    if (x !== nx && y !== ny) cells.push(y * width + nx)
    cells.push(ny * width + nx)
    x = nx
    y = ny
  }
  return cells
}
