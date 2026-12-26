import ruins from '../examples/ruins.json'
import gallery from '../examples/gallery.json'
import vault from '../examples/vault.json'
import { KEYS, DOORS, FILE_LIMIT, parseLevel, serializeLevel, blankLevel, paint, stroke } from './level.js'
import { summarize, describeIssue, describeRepair, diagnosticReport, importFailure, statusLabel } from './report.js'
import { analyze, suggestRepair } from './solver.js'
import { Playtest, PLAY_HISTORY_LIMIT } from './playtest.js'
import { RouteReplay } from './replay.js'
import { t, colorNames, language, languages, detectLanguage, setLanguage } from './messages.js'
import { colors, object, terrain } from './pixels.js'
import { icon } from './icons.js'
import * as view from './view.js'

const $ = id => document.getElementById(id)
const all = selector => document.querySelectorAll(selector)
const samples = { ruins, gallery, vault }
const tools = ['pointer', '#', '.', 'S', 'E', 'key', 'door', 'T']
const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const storageKey = 'mapdoctor.v1'
const localeKey = 'mapdoctor.language'
const history = [], future = []
let doc = { level: ruins, original: ruins, sample: 'ruins' }
let result, timeline, layer = 'route', play = null, interval, toast, drag
let repair = null, previewing = false
let tool = 'pointer', color = 0, selected = -1, hover = -1

function applyLocale(manual) {
  $('locale').value = Object.hasOwn(languages, manual) ? manual : 'auto'
  setLanguage(detectLanguage(navigator.languages, manual, navigator.language))
}

function load() {
  let preference
  try { preference = localStorage.getItem(localeKey) } catch { /* Session only. */ }
  applyLocale(preference)
  try {
    const data = JSON.parse(localStorage.getItem(storageKey))
    if (!data) return
    const original = parseLevel(JSON.stringify(data.original))
    const level = parseLevel(JSON.stringify(data.level))
    const sample = Object.hasOwn(samples, data.sample) ? data.sample : null
    doc = { level, original, sample }
  } catch { /* Ignore corrupt or inaccessible drafts. */ }
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(doc))
  } catch { notify(t('saveError')) }
}
function notify(message) {
  clearTimeout(toast)
  $('notice').textContent = message
  $('notice').hidden = false
  toast = setTimeout(() => { $('notice').hidden = true }, 2100)
}
function tip(element, title) {
  element.title = title
  element.setAttribute('aria-label', title)
}
function translate() {
  document.documentElement.lang = language
  for (const el of all('[data-msg]')) el.textContent = t(el.dataset.msg)
  for (const el of all('[data-tip]')) tip(el, t(el.dataset.tip))
  for (const el of all('[data-layer]')) tip(el, t(el.dataset.layer))
  $('auto').textContent = t('auto')
  $('localeLabel').textContent = languages[language]
  $('reset').title = t('resetHint')
  $('step-back').title = t('stepBackHint', PLAY_HISTORY_LIMIT)
  $('hint').title = t('hintTip')
  $('waypoint').title = t('viaTool') + ' (V)'
  $('exampleList').innerHTML = Object.keys(samples).map((key,i) =>
    `<button data-sample="${key}">${t(key)}<small class="${key}">${t(['warning','clean','broken'][i])}</small></button>`).join('')
  renderTools()
  $('notice').hidden = true
  if (!result) return refresh()
  $('levelName').textContent = mapTitle()
  $('board').setAttribute('aria-label', mapTitle())
  if (interval) tip($('animate'), t('pause'))
  report()
  renderWaypoint()
  scrub(timeline.step, false)
  if (play) playState()
}
function mapTitle() {
  return doc.sample ? t(doc.sample) : doc.level.name
}
function cellLabel(cell) {
  return `(${cell % result.board.width}, ${Math.floor(cell / result.board.width)})`
}
function tileLabel(tile) {
  const index = KEYS.indexOf(tile.toLowerCase())
  if (index < 0) return t(tile)
  return t(KEYS.includes(tile) ? 'keyLabel' : 'doorLabel', t(colorNames[index]))
}
function paintTile(name) {
  return name === 'key' ? KEYS[color] : name === 'door' ? DOORS[color] : name
}
function renderTools() {
  $('tools').innerHTML = tools.map((name, i) => {
    const img = name === 'pointer' ? icon(name, 21) : '<canvas width="32" height="32"></canvas>'
    return `<button data-tool="${name}" title="${t(name)} (${i+1})" aria-keyshortcuts="${i+1}" aria-pressed="${tool === name}">
      <span class="tile">${img}</span><span>${t(name)}</span> <kbd>${i+1}</kbd></button>`
  }).join('')
  for (const el of all('[data-tool] canvas')) {
    const tile = paintTile(el.closest('button').dataset.tool)
    const ctx = el.getContext('2d')
    if ('.#'.includes(tile)) terrain(ctx, tile, 1, 1)
    else object(ctx, tile, 16, 16, 34)
  }
  $('swatches').innerHTML = colors.map(({ a }, i) =>
    `<button style="--color:${a}" data-color="${i}" aria-label="${t(colorNames[i])}" title="${t(colorNames[i])}" aria-pressed="${color === i}"><span></span></button>`).join('')
}
function setTool(name) {
  tool = name
  for (const el of all('[data-tool]')) el.setAttribute('aria-pressed', name === el.dataset.tool)
  $('waypoint').setAttribute('aria-pressed', name === 'waypoint')
  $('board').setAttribute('aria-describedby', name === 'waypoint' ? 'viaHelp' : 'boardHelp')
  $('board').classList.toggle('painting', name !== 'pointer')
}
function choose(name) {
  if (play || drag) return
  setPreview(false)
  const planning = name === 'waypoint'
  const changingPlan = planning || tool === 'waypoint'
  setTool(name)
  if (changingPlan) {
    pause()
    timeline.select(null)
    hover = planning ? Math.max(0, result.board.start) : -1
    if (planning) {
      selected = -1
      report()
      setLayer('route')
    }
    renderWaypoint()
    scrub(timeline.step, !planning)
    if (planning) view.reveal(hover)
  }
  $('board').focus({ preventScroll: true })
}
function stepLabel(count) {
  return t(count === 1 ? 'stepOne' : 'step')
}
function renderWaypoint() {
  const enabled = tool === 'waypoint' && !play
  const { waypoint, via } = timeline
  $('waypointBar').hidden = !enabled
  $('viaHelp').hidden = !!waypoint
  $('viaCompare').hidden = !waypoint
  $('viaReason').hidden = !waypoint?.reason
  $('viaReason').textContent = waypoint?.reason ? t('via_' + waypoint.reason) : ''
  if (!enabled || !waypoint) {
    $('viaStatus').textContent = enabled ? t('viaHelp') : ''
    return
  }

  const { cell, steps, delta, viaStep, reason } = waypoint
  const original = result.path.length ? result.path.length - 1 : null
  const position = cellLabel(cell)
  const message = $('viaReason').textContent
  $('viaPosition').textContent = position
  $('viaArrival').textContent = reason ? '' : t('viaJump', viaStep)
  tip($('viaCell'), position + ' · ' + (reason ? t('locate') : t('viaJump', viaStep)))
  $('originalSteps').textContent = original ?? '—'
  $('viaSteps').textContent = steps ?? '—'
  $('viaDelta').textContent = delta === null ? '' : '+' + delta
  $('original-route').setAttribute('aria-pressed', !via)
  $('via-route').setAttribute('aria-pressed', via)
  $('original-route').disabled = original === null
  const label = n => n === null ? '—' : n + ' ' + stepLabel(n)
  const base = t('viaOriginal') + ' ' + label(original)
  const planned = t('viaRoute') + ' ' + label(steps) + (message ? ' · ' + message : ' (+' + delta + ')')
  tip($('original-route'), base)
  tip($('via-route'), planned)
  $('viaStatus').textContent = [position, base, planned].join(' · ')
}
function pickWaypoint(cell) {
  if (cell < 0) return
  pause()
  if (selected >= 0) {
    selected = -1
    report()
  }
  timeline.select(cell)
  renderWaypoint()
  scrub(0, false)
  view.reveal(cell)
}
function switchRoute(via) {
  if (!timeline.waypoint) return
  pause()
  timeline.showVia(via)
  renderWaypoint()
  scrub(timeline.step)
}
function renderRepair() {
  $('repair').hidden = !repair
  if (!repair) return
  const { best, limited } = repair
  const { message } = describeRepair(repair, result.board.width)
  $('repair').classList.toggle('verified', !!best)
  $('repairCell').textContent = best ? cellLabel(best.cell) : ''
  $('preview-repair').hidden = !best
  if (!best) {
    $('repairInfo').textContent = message
    return
  }
  const length = best.steps + ' ' + stepLabel(best.steps)
  $('repairInfo').innerHTML = `<div>${message}<strong>${icon('route',15)}${length}</strong></div>` +
    (limited ? `<small>${t('repairPartial')}</small>` : '')
  $('preview-repair').innerHTML = icon(previewing ? 'close' : 'focus',16) + t(previewing ? 'repairClose' : 'repairPreview')
  $('preview-repair').setAttribute('aria-expanded', previewing)
  $('previewStats').textContent = cellLabel(best.cell) + ' · ' + length
}

// Preview is a visual layer only. Exports, history, the goal and the saved
// draft continue to describe the unmodified level until the explicit apply.
function setPreview(enabled) {
  if (enabled === previewing || (enabled && (!repair?.best || play || drag))) return
  if (enabled && tool === 'waypoint') choose('pointer')
  previewing = enabled
  updateHistoryButtons()
  renderLayerSelection()
  $('previewBar').hidden = !enabled
  $('replay').hidden = enabled
  $('board').classList.toggle('previewing', enabled)
  hover = -1
  renderRepair()
  draw()
  if (enabled) {
    view.reveal(repair.best.cell)
    if (matchMedia('(max-width: 820px)').matches) $('workspace').scrollIntoView({ block: 'center' })
    $('cancel-repair').focus({ preventScroll: true })
  }
}
function report() {
  renderRepair()
  const { problems, path, total, reachable, board, first } = result
  const { status, chests, reachableChests, exploredStates } = summarize(result)
  const percent = first ? Math.min(reachable === total ? 100 : 99, Math.round(100 * reachable / total)) : '—'
  $('summary').className = status
  $('summary').innerHTML = `
    <div class="status"><span>${icon(status === 'limit' ? 'warning' : path.length ? 'check' : 'close', 18)}</span>${statusLabel(result, status)}</div>
    <div class="metrics">
      <div>${t('route')}<strong>${path.length ? path.length-1 : '—'} <small>${stepLabel(path.length-1)}</small></strong></div>
      <div>${t('coverage')}<strong>${percent}<small>%</small></strong></div>
    </div>`
  $('count').textContent = problems.length
  $('issues').innerHTML = problems.map((p, i) => {
    const { severity, message: name, suggestion: detail } = describeIssue(p, board.width, result.allChests)
    const warning = severity === 'warning'
    return `<button class="issue ${warning ? 'warn' : 'bad'}" data-issue="${i}" aria-pressed="${selected === i}">
      ${icon(warning ? 'warning' : 'error', 17)}
      <span><b>${name}</b><span class="fix">${detail}</span>
      ${p.cell < 0 ? '' : `<span class="coord" title="${t('locate')}">${icon('focus', 14)}${cellLabel(p.cell)}</span>`}</span>
      ${icon('right',15)}</button>`
  }).join('') || `<div class="clear">${icon('check')}${t('none')}</div>`
  $('details').innerHTML = [
    ['ruler', 'size', board.width+' × '+doc.level.rows.length],
    ['grid', 'cells', (first ? reachable : '—')+' / '+total],
    ['box', 'loot', (reachableChests ?? '—')+' / '+chests],
    ...(result.allChests ? [['route', 'exitOnly', result.exitSteps ?? '—']] : []),
    ['compass', 'states', exploredStates ?? '—'],
  ].map(([image, label, value]) => `<div>${icon(image,16)}${t(label)}<strong>${value}</strong></div>`).join('')
}
function draw() {
  const preview = previewing ? repair.best : null
  const { route, step, waypoint } = timeline
  view.draw({ result, route, waypoint, layer, step, play, selected, hover, preview })
  const { board, first } = result
  const { visits, path, pickedAt } = route
  let html
  if (preview) {
    html = `<i class="preview-key"></i>${t('repairChange')} ${cellLabel(preview.cell)}`
  } else if (hover >= 0 && !play) {
    const reach = first ? t(first[hover] >= 0 ? 'can' : 'cannot') : '—'
    const data = layer === 'heat' ? t('times') + ' ' + visits[hover] : reach
    html = cellLabel(hover) + ' · ' + tileLabel(board.tiles[hover]) + (board.tiles[hover] === '#' ? '' : ' · ' + data)
  } else if (play) {
    html = t('T') + ' × ' + play.chests.size + (result.allChests ? ' / ' + result.chestCount : '')
  } else if (!first) html = t('notTested')
  else if (layer === 'reach') html = `<i class="can"></i>${t('can')}<i class="cannot"></i>${t('cannot')}`
  else if (!path.length) html = t('noPath')
  else if (layer === 'heat') html = `${t('times')}<i class="one"></i>1<i class="two"></i>2<i class="more"></i>3+`
  else if (result.allChests) {
    const count = [...pickedAt.values()].filter(i => i <= step).length
    html = `<i class="line"></i>${t('T')} × ${count} / ${result.chestCount}`
  }
  else html = `<i class="line"></i>${t('pathLine')}` + (result.problems.some(p => p.code !== 'island') ? `<i class="pin">!</i>${t('risk')}` : '')
  $('legend').innerHTML = html
}
function refresh(resetZoom = false, keepWaypoint = false) {
  if (play) quit()
  setPreview(false)
  pause()
  const cell = keepWaypoint ? timeline.waypoint?.cell : undefined
  if (tool === 'waypoint' && !keepWaypoint) setTool('pointer')
  selected = hover = -1
  result = analyze(doc.level, { allChests: $('all-chests').checked })
  timeline = new RouteReplay(result)
  if (cell !== undefined) timeline.select(cell)
  repair = suggestRepair(result)
  view.setBoard(result.board, resetZoom)
  $('levelName').textContent = mapTitle()
  $('board').setAttribute('aria-label', mapTitle())
  updateHistoryButtons()
  $('play').disabled = result.board.start < 0 || result.board.exit < 0
  report()
  renderWaypoint()
  scrub(0, false)
}
function commit(next, resetZoom = false) {
  if (next === doc) return
  history.push(doc)
  if (history.length > 100) history.shift()
  future.length = 0
  doc = next
  refresh(resetZoom)
  save()
}
function updateHistoryButtons() {
  $('undo').disabled = previewing || !history.length
  $('redo').disabled = previewing || !future.length
}
function travel(from, to) {
  if (!from.length || play || drag || previewing) return
  to.push(doc)
  doc = from.pop()
  refresh()
  save()
}
function openLevel(level, sample = null) {
  choose('pointer')
  setLayer('route')
  commit({ original: level, level, sample }, true)
}
function renderLayerSelection() {
  const active = previewing ? 'route' : layer
  for (const el of all('[data-layer]')) el.setAttribute('aria-pressed', active === el.dataset.layer)
}
function setLayer(next) {
  setPreview(false)
  layer = next
  renderLayerSelection()
  draw()
}
function scrub(value, follow = true) {
  timeline.seek(value)
  const { step, route } = timeline
  const length = Math.max(0, route.path.length - 1)
  $('slider').max = length
  $('slider').value = step
  $('slider').style.setProperty('--played', (length ? step * 100 / length : 0) + '%')
  $('slider').disabled = $('animate').disabled = $('speed').disabled = !length
  $('back').disabled = !step
  $('forward').disabled = step >= length
  $('steps').textContent = length ? `${step} / ${length} ${stepLabel(length)}` : '—'
  if (step === length) pause()
  if (follow && length) view.reveal(route.path[step].cell)
  draw()
}
function pause() {
  clearInterval(interval)
  interval = null
  $('animate').innerHTML = icon('play')
  tip($('animate'), t('animate'))
}
function replay() {
  if (interval) return pause()
  if (timeline.route.path.length < 2 || play) return
  selected = -1
  report()
  if (timeline.step === timeline.route.path.length - 1) scrub(0)
  $('animate').innerHTML = icon('pause')
  tip($('animate'), t('pause'))
  interval = setInterval(() => scrub(timeline.step + 1), 300 / Number($('speed').value))
}

function renderHint() {
  const hint = play?.hint
  const output = $('hint-result')
  if (play?.won && document.activeElement === $('hint')) $('board').focus({ preventScroll: true })
  $('hint').disabled = !play || play.won
  $('hint').setAttribute('aria-pressed', !!hint)
  $('playHelp').hidden = !!hint
  for (const button of all('[data-dir]')) {
    button.classList.toggle('suggested', button.dataset.tip === hint?.direction)
  }
  if (hint?.status === 'ready') {
    const count = t(hint.steps === 1 ? 'hintOne' : 'hintSteps', hint.steps)
    output.innerHTML = `<strong>${icon(hint.direction)}${t(hint.direction)}</strong> · ${count}`
  } else {
    output.textContent = hint ? t(hint.status === 'limited' ? 'hintLimited' : 'hintBlocked') : ''
  }
}
function toggleHint() {
  if (!play || play.won) return
  play.setHint(!play.hint)
  renderHint()
  draw()
}
function playState() {
  $('notice').hidden = true
  $('step-back').disabled = !play.canStepBack
  renderHint()
  const keys = colors.map((c, i) => play.keys & (1 << i) ?
    `<span style="color:${c.a}" title="${t(colorNames[i])}">${icon('key', 17)}</span>` : '').join('')
  $('playState').innerHTML = (play.won ? t('win') + ' ' : '') + play.steps + ' ' + stepLabel(play.steps) + keys
  view.reveal(play.cell)
  draw()
}
function start() {
  setPreview(false)
  pause()
  selected = hover = -1
  play = new Playtest(result)
  $('board').setAttribute('aria-describedby', 'boardHelp')
  renderWaypoint()
  document.body.classList.add('playing')
  $('hud').hidden = $('playControls').hidden = false
  $('replay').hidden = true
  $('board').focus({ preventScroll: true })
  playState()
}
function walk(dir) {
  if (!play || play.won) return
  const [dx,dy] = directions[dir]
  if (play.walk(dx,dy)) return playState()

  const { width, tiles } = result.board
  const x = play.cell % width + dx
  if (x < 0 || x >= width) return
  const tile = tiles[play.cell + dx + dy * width]
  const door = DOORS.indexOf(tile)
  if (door >= 0) notify(t('need', t(colorNames[door])))
  else if (tile === 'E') notify(t('needChests', play.remainingChests))
}
function stepBack() {
  if (!play?.stepBack()) return
  playState()
  if (!play.canStepBack && play.steps > 0) notify(t('stepBackLimit', PLAY_HISTORY_LIMIT))
}
function quit() {
  play = null
  setTool(tool)
  renderHint()
  $('notice').hidden = true
  $('step-back').disabled = true
  document.body.classList.remove('playing')
  $('hud').hidden = $('playControls').hidden = true
  $('replay').hidden = false
  report()
  renderWaypoint()
  scrub(timeline.step)
  if (!timeline.step) view.reveal(result.board.start)
}

// Keep the entire drag as a single undo entry, including interpolated tiles.
function brush(cell) {
  if (cell < 0 || cell === drag.cell) return
  const { tile } = drag
  const cells = drag.cell < 0 || 'SE'.includes(tile) ? [cell] : stroke(drag.cell, cell, result.board.width)
  drag.cell = cell
  const before = drag.level
  for (const i of cells) drag.level = paint(drag.level, i, tile)
  if (drag.level === before) return draw()
  result = analyze(drag.level)
  timeline = new RouteReplay(result)
  // Only publish a report or suggest another opening after the full stroke.
  $('export-report').disabled = true
  $('repair').hidden = true
  if ($('all-chests').checked) {
    result.path = []
    result.visits.fill(0)
  }
  view.setBoard(result.board)
  draw()
}
function endStroke(event) {
  if (!drag || drag.id !== event.pointerId) return
  const { level, pick } = drag
  drag = null
  $('export-report').disabled = false
  if (pick && tool === 'waypoint' && event.type === 'pointerup' && view.cellAt(event) === pick.cell) {
    pickWaypoint(pick.cell)
    return
  }
  if (level !== doc.level) commit({ ...doc, level })
  else draw()
}
$('board').onpointerdown = event => {
  if (play || drag || ![0,2].includes(event.button)) return
  pause()
  const planning = tool === 'waypoint'
  if (planning && event.button === 2) return choose('pointer')
  if (timeline.step && !planning) scrub(0, false)
  $('board').setPointerCapture(event.pointerId)
  const tile = previewing || planning ? 'pointer' : event.button === 2 ? '.' : paintTile(tool)
  hover = view.cellAt(event)
  if (selected >= 0) {
    selected = -1
    report()
  }
  drag = { tile, id: event.pointerId, level: doc.level, cell: -1, x: event.clientX, y: event.clientY }
  if (planning) {
    $('board').focus({ preventScroll: true })
    drag.pick = { cell: hover, x: drag.x, y: drag.y }
  }
  if (tile !== 'pointer') brush(hover)
  else draw()
}
$('board').onpointermove = event => {
  if (play || (drag && drag.id !== event.pointerId)) return
  const cell = view.cellAt(event)
  if (drag?.tile === 'pointer') {
    if (drag.pick && Math.hypot(drag.pick.x - event.clientX, drag.pick.y - event.clientY) < 5) return
    drag.pick = null
    $('scroll').scrollBy(drag.x-event.clientX, drag.y-event.clientY)
    drag.x = event.clientX
    drag.y = event.clientY
  }
  if (cell === hover) return
  hover = cell
  if (drag && drag.tile !== 'pointer') brush(cell)
  else draw()
}
$('board').onpointerleave = () => { hover = -1; draw() }
$('board').onpointerup = $('board').onlostpointercapture = $('board').onpointercancel = endStroke
$('board').oncontextmenu = event => event.preventDefault()

function menu(show) {
  $('examples').hidden = !show
  $('levels').setAttribute('aria-expanded', show)
}
function modal(title, html) {
  pause()
  menu(false)
  $('dialogTitle').textContent = t(title)
  $('content').innerHTML = html
  $('dialog').showModal()
}
function form(title, body, confirm) {
  modal(title, `<form>${body}<p id="error" role="alert"></p><div class="actions">
    <button type="button" id="cancel">${t('cancel')}</button><button class="primary">${t(confirm)}</button></div></form>`)
  $('cancel').onclick = () => $('dialog').close()
}
function fail(error) {
  $('error').textContent = importFailure(error).message
}
$('newLevel').onclick = () => {
  form('new', `<label>${t('title')}<input id="title" required maxlength="48" value="${t('unnamed')}"></label>
    <div class="row">${['width','height'].map((name,i) =>
      `<label>${t(name)}<input type="number" min="5" max="64" id="${name}" value="${i ? 15 : 23}" required></label>`).join('')}</div>`, 'create')
  $('title').select()
  document.querySelector('form').onsubmit = e => {
    e.preventDefault()
    const name = $('title').value.trim()
    if (!name) return fail(new Error('name'))
    $('dialog').close()
    openLevel(blankLevel(name, Number($('width').value), Number($('height').value)))
  }
}
$('import').onclick = () => {
  form('import', `<button type="button" id="browse">${icon('upload')}${t('select')}</button>
    <label>${t('format')}<textarea required id="source" spellcheck="false" placeholder='{ "name": "${t('demoName')}", "rows": ["S.aAE"] }'></textarea></label>
    <code>${t('symbols')}<br>${t('locks')}</code>`, 'import')
  const source = $('source')
  $('browse').onclick = () => $('file').click()
  $('file').onchange = async () => {
    const file = $('file').files[0]
    if (!file) return
    $('file').value = ''
    try {
      if (file.size > FILE_LIMIT) throw new Error('size')
      const data = await file.text()
      if (!source.isConnected) return
      source.value = data
      $('error').textContent = ''
    } catch (error) {
      if (source.isConnected) {
        source.value = ''
        fail(error)
      }
    }
  }
  document.querySelector('form').onsubmit = e => {
    e.preventDefault()
    try {
      const level = parseLevel(source.value)
      $('dialog').close()
      openLevel(level)
    } catch (error) { fail(error) }
  }
}
function downloadJson(filename, data) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
$('export').onclick = () => downloadJson('mapdoctor.json', serializeLevel({ ...doc.level, name: mapTitle() }))
$('export-report').onclick = () => downloadJson('mapdoctor.report.json', JSON.stringify(diagnosticReport(result, repair, timeline.waypoint), null, 2) + '\n')
$('help').onclick = () => modal('help',
  ['editGuide','ruleGuide','viaGuide','repairGuide','fileGuide'].map(key => `<p>${t(key)}</p>`).join('') + '<code>MapDoctor v0.1.0 · MIT</code>')
$('close').onclick = () => $('dialog').close()
$('levels').onclick = () => menu($('examples').hidden)
document.addEventListener('click', event => { if (!event.target.closest('.choice')) menu(false) })
$('exampleList').onclick = event => {
  const key = event.target.closest('button')?.dataset.sample
  if (key) {
    menu(false)
    openLevel(samples[key], key)
  }
}
window.addEventListener('languagechange', () => {
  if ($('locale').value !== 'auto') return
  const before = language
  applyLocale('auto')
  if (before !== language) translate()
})
$('locale').onchange = () => {
  const value = $('locale').value
  applyLocale(value)
  translate()
  $('locale').blur()
  try {
    if (value === 'auto') localStorage.removeItem(localeKey)
    else localStorage.setItem(localeKey, value)
  } catch { notify(t('saveError')) }
}
for (const [id, label] of Object.entries(languages)) $('locale').add(new Option(label, id))
$('tools').onclick = event => {
  const name = event.target.closest('button')?.dataset.tool
  if (name) choose(name)
}
$('swatches').onclick = event => {
  const button = event.target.closest('button')
  if (!button) return
  color = Number(button.dataset.color)
  renderTools()
  choose(tool === 'door' ? 'door' : 'key')
}
$('preview-repair').onclick = () => setPreview(!previewing)
$('cancel-repair').onclick = () => {
  setPreview(false)
  $('preview-repair').focus({ preventScroll: true })
}
$('apply-repair').onclick = () => {
  if (!previewing || drag || play) return
  const { cell } = repair.best
  commit({ ...doc, level: paint(doc.level, cell, '.') })
  $('undo').focus({ preventScroll: true })
}
$('issues').onclick = event => {
  const button = event.target.closest('button')
  if (!button) return
  setPreview(false)
  pause()
  const index = Number(button.dataset.issue)
  const p = result.problems[index]
  if (p.cell < 0) return choose(p.code === 'noStart' ? 'S' : 'E')
  selected = selected === index ? -1 : index
  hover = -1
  scrub(0, false)
  view.reveal(p.cell)
  if (matchMedia('(max-width: 820px)').matches) $('stage').scrollIntoView({ block: 'center' })
  for (const el of all('[data-issue]')) el.setAttribute('aria-pressed', Number(el.dataset.issue) === selected)
}
$('reset').onclick = () => commit({ ...doc, level: doc.original }, true)
$('all-chests').onchange = () => refresh(false, true)
$('waypoint').onclick = () => choose(tool === 'waypoint' ? 'pointer' : 'waypoint')
$('clear-waypoint').onclick = () => {
  choose('pointer')
  $('waypoint').focus({ preventScroll: true })
}
$('original-route').onclick = () => switchRoute(false)
$('via-route').onclick = () => switchRoute(true)
$('viaCell').onclick = () => {
  if (!timeline.waypoint) return
  const { cell, viaStep } = timeline.waypoint
  pause()
  if (viaStep !== null) {
    timeline.showVia(true)
    renderWaypoint()
    scrub(viaStep)
  }
  view.reveal(cell)
}
$('undo').onclick = () => travel(history, future)
$('redo').onclick = () => travel(future, history)
$('grid').onclick = () => { view.toggleGrid(); draw() }
$('expand').onclick = () => {
  $('expand').setAttribute('aria-pressed', document.body.classList.toggle('focus'))
}
$('in').onclick = () => view.changeZoom(0.25)
$('out').onclick = () => view.changeZoom(-0.25)
$('fit').onclick = () => view.setZoom(1)
for (const el of all('[data-layer]')) el.onclick = () => setLayer(el.dataset.layer)
$('slider').oninput = () => { pause(); scrub(Number($('slider').value)) }
$('back').onclick = () => { pause(); scrub(timeline.step - 1) }
$('forward').onclick = () => { pause(); scrub(timeline.step + 1) }
$('animate').onclick = replay
$('speed').onchange = () => { if (interval) { pause(); replay() } }
$('play').onclick = start
$('hint').onclick = toggleHint
$('step-back').onclick = stepBack
$('restart').onclick = start
$('quit').onclick = quit
for (const el of all('[data-dir]')) el.onclick = () => walk(el.dataset.dir)

document.addEventListener('keydown', e => {
  // Leave native controls in charge of their own shortcuts and focus.
  if ($('dialog').open || drag || ['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)) return
  const key = e.key.toLowerCase()
  if (play) {
    if (key === 'escape') return quit()
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
    if ((key === 'z' || key === 'h') && !e.shiftKey) {
      e.preventDefault()
      if (!e.repeat) {
        if (key === 'z') stepBack()
        else toggleHint()
      }
      return
    }
    const dir = { w:'ArrowUp', s:'ArrowDown', a:'ArrowLeft', d:'ArrowRight' }[key] || e.key
    if (Object.hasOwn(directions, dir)) {
      e.preventDefault()
      walk(dir)
    }
    return
  }
  if (e.metaKey || e.ctrlKey) {
    if (key === 'z' || key === 'y') {
      e.preventDefault()
      if (e.shiftKey || key === 'y') travel(future,history)
      else travel(history,future)
    }
    return
  }
  if (key === 'escape') {
    if (!$('examples').hidden) {
      menu(false)
      $('levels').focus({ preventScroll: true })
      return
    }
    if (previewing) return $('cancel-repair').click()
    if (tool === 'waypoint') return $('clear-waypoint').click()
    if (document.body.classList.contains('focus')) $('expand').click()
    selected = -1
    report()
    choose('pointer')
    draw()
    return
  }
  if (key === 'v' && !e.altKey && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    if (!e.repeat) $('waypoint').click()
    return
  }
  if (key === 'f') $('expand').click()
  if (/^[1-8]$/.test(key)) choose(tools[Number(key)-1])
  if (previewing || e.target !== $('board')) return
  if (Object.hasOwn(directions, e.key)) {
    e.preventDefault()
    const [dx,dy] = directions[e.key], w = result.board.width
    const clamp = (v, max) => Math.max(0, Math.min(max-1, v))
    if (tool === 'waypoint' && hover < 0) hover = timeline.waypoint?.cell ?? Math.max(0, result.board.start)
    if (hover < 0) hover = Math.max(0, result.board.start)
    else hover = clamp(hover % w + dx,w) + clamp(Math.floor(hover / w) + dy,doc.level.rows.length)*w
    view.reveal(hover)
    draw()
    if (tool === 'waypoint') $('viaStatus').textContent = $('legend').textContent
  } else if (key === 'enter' && tool === 'waypoint') {
    e.preventDefault()
    if (!e.repeat) pickWaypoint(hover >= 0 ? hover : timeline.waypoint?.cell ?? Math.max(0, result.board.start))
  } else if (key === 'enter' && tool !== 'pointer' && hover >= 0) {
    const cell = hover
    commit({ ...doc, level: paint(doc.level, cell, paintTile(tool)) })
    hover = cell
    draw()
  } else if (key === ' ') {
    e.preventDefault()
    replay()
  }
})
for (const el of all('[data-icon]')) el.outerHTML = icon(el.dataset.icon)
load()
translate()
