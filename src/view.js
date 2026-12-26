import { KEYS, DOORS } from './level.js'
import { UNIT, background, glow, object, colors, terrain } from './pixels.js'

const canvas = document.querySelector('#board')
const ctx = canvas.getContext('2d')
const container = document.querySelector('#map')
const scroll = document.querySelector('#scroll')
const xAxis = document.querySelector('#xAxis')
const yAxis = document.querySelector('#yAxis')
let board, base, size, zoom = 1, axes = true

export function setBoard(nextBoard, resetZoom = false) {
  const resized = board?.width !== nextBoard.width || board?.tiles.length !== nextBoard.tiles.length
  board = nextBoard
  const h = board.tiles.length / board.width
  if (resized) {
    canvas.width = board.width * UNIT
    canvas.height = h * UNIT
    const ticks = n => Array.from({length: n}, (_, i) => `<span>${i}</span>`).join('')
    xAxis.innerHTML = ticks(board.width)
    yAxis.innerHTML = ticks(h)
  }
  base = background(board)
  if (resetZoom || resized) setZoom(1)
}
export function toggleGrid() {
  axes = !axes
  document.querySelector('#grid').setAttribute('aria-pressed', axes)
  resize()
}
export function setZoom(value) {
  zoom = Math.min(4, Math.max(0.5, +value.toFixed(2)))
  document.querySelector('#fitPercent').textContent = Math.round(zoom * 100) + '%'
  document.querySelector('#out').disabled = zoom <= 0.5
  document.querySelector('#in').disabled = zoom >= 4
  const rx = (scroll.scrollLeft + scroll.clientWidth / 2) / scroll.scrollWidth
  const ry = (scroll.scrollTop + scroll.clientHeight / 2) / scroll.scrollHeight
  resize()
  scroll.scrollTo(rx * scroll.scrollWidth - scroll.clientWidth / 2, ry * scroll.scrollHeight - scroll.clientHeight / 2)
}
export function changeZoom(delta) {
  setZoom(zoom + delta)
}
function resize() {
  if (!board) return
  const width = board.width, height = board.tiles.length / width
  const margin = scroll.clientWidth < 640 ? 38 : 66
  const fit = Math.min((scroll.clientWidth - margin) / width, (scroll.clientHeight - margin) / height, 80)
  size = Math.max(4, Math.floor(fit * zoom))
  container.style.width = width * size + 'px'
  container.style.height = height * size + 'px'
  container.classList.toggle('dense', size < 23)
  xAxis.hidden = yAxis.hidden = !axes || size < 12
}
new ResizeObserver(resize).observe(scroll)

export function cellAt(event) {
  const rect = canvas.getBoundingClientRect()
  const x = Math.floor((event.clientX - rect.left) / size)
  const y = Math.floor((event.clientY - rect.top) / size)
  if (x < 0 || x >= board.width || y < 0 || y >= board.tiles.length / board.width) return -1
  return y * board.width + x
}

export function reveal(cell) {
  if (cell < 0) return
  const viewport = scroll.getBoundingClientRect()
  const map = canvas.getBoundingClientRect()
  const x = map.x + (cell % board.width + 0.5) * size - viewport.x
  const y = map.y + (Math.floor(cell / board.width) + 0.5) * size - viewport.y
  if (x < size || x > viewport.width - size || y < size || y > viewport.height - size) {
    scroll.scrollBy(x - viewport.width / 2, y - viewport.height / 2)
  }
}

function routeLine(path, end, color, dashed) {
  if (end < 1) return
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i <= end; i++) ctx.lineTo(...point(path[i].cell))
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (dashed) ctx.setLineDash([3, 7])
  ctx.shadowColor = '#24efbf99'
  ctx.shadowBlur = 6
  ctx.lineWidth = 3.5
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.restore()
}
function point(i) {
  return [(i % board.width + 0.5) * UNIT, (Math.floor(i / board.width) + 0.5) * UNIT]
}
function square(i, color, outline = false) {
  const [x, y] = point(i)
  if (outline) {
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.strokeRect(x - 15, y - 15, 30, 30)
  } else {
    ctx.fillStyle = color
    ctx.fillRect(x - 16, y - 16, 32, 32)
  }
}
function pin(i) {
  const [x,y] = point(i)
  ctx.save()
  ctx.translate(x+11,y-12)
  ctx.fillStyle = '#ffbe55'
  ctx.strokeStyle = '#322237'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(0, 0, 7, 0, 2 * Math.PI)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#42260a'
  ctx.fillRect(-1,-4,2,5)
  ctx.fillRect(-1,2,2,2)
  ctx.restore()
}

export function draw({ result, route, waypoint, layer, step, play, selected, hover, preview }) {
  const { first, problems } = result
  const { visits, path, pickedAt } = route
  const { tiles, start } = board
  const current = play || path[step] || { cell: start, keys: 0 }
  const issue = !preview && problems[selected]
  ctx.drawImage(base, 0, 0)
  if (axes) {
    ctx.fillStyle = '#abbbee18'
    for (let x = UNIT; x < canvas.width; x += UNIT) ctx.fillRect(x, 0, 1, canvas.height)
    for (let y = UNIT; y < canvas.height; y += UNIT) ctx.fillRect(0, y, canvas.width, 1)
  }
  if (preview) {
    const [x, y] = point(preview.cell)
    ctx.save()
    ctx.translate(x - UNIT / 2, y - UNIT / 2)
    terrain(ctx, '.', preview.cell % board.width, Math.floor(preview.cell / board.width))
    ctx.restore()
    square(preview.cell, '#39edbc59')
    routeLine(preview.path, preview.steps, '#50f7cc', true)
    square(preview.cell, '#8effdc', true)
  } else if (!play && first && layer !== 'route') {
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] === '#') continue
      if (layer === 'reach') square(i, first[i] >= 0 ? '#14daa74d' : '#fe526d78')
      else if (visits[i]) square(i, visits[i] === 1 ? '#f9b73899' : visits[i] === 2 ? '#ff792fcd' : '#ff3c5add')
    }
  }
  if (!play && !preview && layer === 'route') {
    routeLine(path, path.length - 1, '#50f7cc', true)
    routeLine(path, step, '#2cbb9d', false)
  }
  if (!play && issue) {
    for (const i of issue.cells || []) square(i, '#ffb14342')
    if (issue.key !== undefined) square(issue.key, '#ffbf55', true)
  }
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i]
    if ('.#S'.includes(tile)) continue
    const [x,y] = point(i)
    const key = KEYS.indexOf(tile), door = DOORS.indexOf(tile)
    if (key >= 0 && (current.keys & (1 << key))) continue
    if (tile === 'T' && (play ? play.chests.has(i) : pickedAt?.get(i) <= step)) continue
    if (key >= 0) glow(ctx,x,y,29, colors[key].a + '68')
    if (tile === 'E') glow(ctx,x,y,32, '#36f7af50')
    object(ctx, tile, x, y, UNIT, door >= 0 && (current.keys & (1 << door)))
  }
  if (current.cell >= 0) {
    const [x,y] = point(current.cell)
    if (current.cell !== start) {
      const [sx, sy] = point(start)
      ctx.strokeStyle = '#58efcd'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(sx, sy, 6, 0, 2*Math.PI)
      ctx.stroke()
    }
    glow(ctx,x,y,31,'#3affd768')
    object(ctx, 'S', x, y, UNIT + 5)
  }
  if (play?.hint?.status === 'ready') {
    square(play.hint.nextCell, '#52e4bd35')
    square(play.hint.nextCell, '#75ffdc', true)
  }
  if (!play && !preview) {
    for (const p of problems) {
      if (p.cell >= 0 && p.code !== 'island') pin(p.cell)
    }
    if (issue && issue.cell >= 0) square(issue.cell, '#ffc45d', true)
    if (hover >= 0) {
      square(hover, '#e2f6ff22')
      square(hover, '#ecf6ff', true)
    }
    if (waypoint) {
      const { cell, reason, viaStep } = waypoint
      const color = reason ? '#ff977f' : route === waypoint && step >= viaStep ? '#52e4bd' : '#ffc064'
      square(cell, color, true)
      const [x,y] = point(cell)
      ctx.save()
      ctx.translate(x-10,y-10)
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = color
      ctx.fillRect(-5,-5,10,10)
      ctx.strokeStyle = '#10131b'
      ctx.strokeRect(-5,-5,10,10)
      ctx.restore()
    }
  }
}
