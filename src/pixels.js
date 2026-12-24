// Original sprites. Each character is one pixel, dots are transparent.
const stone = { k: '#101224', n: '#313657', s: '#646c93', w: '#eef5ff', h: '#b6c1dc', d: '#7786a9', m: '#36ebbb', g: '#15987d', l: '#a0ffe1' }
export const colors = [
  { a: '#ffbf38', b: '#fff496', c: '#c76c1e', f: '#895031' },
  { a: '#5caaff', b: '#b8efff', c: '#2d6cd1', f: '#234081' },
  { a: '#e38bff', b: '#ffe0fe', c: '#a64cd1', f: '#71367a' },
]
const sprites = {
  S: [
    '......kkkkkk......',
    '....kkwwwwwwkk....',
    '...kwwwwwwwwwwk...',
    '..kwwwwwwwwwhhhk..',
    '..kwwkkkkkkkkhhk..',
    '.kwwknnnnnnnnkhhk.',
    '.kwhknwwnnwwnkhhk.',
    '.kwhknlwnnlwnkhhk.',
    '.khhknnnnnnnnkhdk.',
    '..kdhkkkkkkkkhdk..',
    'kkkmgmmmmmmmgmk...',
    'kmlmgkggggggkkhk..',
    '.kmkkhwwhhwwhhdk..',
    '.kk.khnwggwhndhk..',
    '....kdndhhhdndk...',
    '....kkddkkkddkk...',
    '.....kkk...kkk....',
  ],
  E: [
    '..kkk.............',
    '.kwwk..kkkk.......',
    '.khhkkkllllkk..kkk',
    '..ksklllmmmmmkkmlk',
    '..kwklmmmmmmmmmmmk',
    '..kwkmmmlwmmmmmmgk',
    '..kwkmmlwwwlmmmgk.',
    '..kwkmmmlwmmggggk.',
    '..kwkgmmmmmgkkkgk.',
    '..kwkkgggggk..kk..',
    '..kwk.kkkkk.......',
    '..khk.............',
    '..khk.............',
    '..khk.............',
    '.ksddk............',
    'ksdhhdk...........',
    'kkkkkkk...........',
  ],
  T: [
    '...kkkkkkkkkkkk...',
    '..kbbbbbbbbbbbck..',
    '.kbcaeeeeeeeeaack.',
    '.kbarrerrrrrraack.',
    '.kaarrerrrrrraack.',
    '.kaaaaaaaaaaaaack.',
    '.kffkkkkkkkkkkffk.',
    'kaaaaaabbbbaaaaack',
    'kbbccccakkaccccaak',
    'kbauruuakkauuurack',
    'kbauruuuccuuuurack',
    'kaauuuuuuuuuuuuack',
    'kacaaaaaaaaaaaacck',
    '.kkffffffffffffkk.',
    '...kkkkkkkkkkkk...',
  ],
  key: [
    '..........kkkkk...',
    '.........kbbbbbk..',
    '........kbaaaaack.',
    '.......kbaakkkack.',
    '.......kbak..kack.',
    '.......kbaakkkack.',
    '......kbabaaaaack.',
    '.....kbabkccccck..',
    '....kbabk.kkkkk...',
    '...kbabk..........',
    '..kbaback.........',
    '.kbabkack.........',
    'kbabk.kk..........',
    'kaabck............',
    '.kcack............',
    '..kkk.............',
  ],
  door: [
    '....kkkkkkkkkk....',
    '..kkbbbbbbbbbbkk..',
    '.kbaaaaaaaaaaaack.',
    '.kacuuurrrruuucak.',
    'kbauurreerrurruack',
    'kbaurrrrrrrurruack',
    'kbauurkkkkkurruack',
    'kbaurkbbbaakrruack',
    'kbaukbackkackruack',
    'kbaukbakkkackruack',
    'kbaakbbbbbaakaaack',
    'kbaakbaakkaakaaack',
    'kbaukbaakkaakruack',
    'kbaukacccccckruack',
    'kbauukkkkkkurruack',
    'kbaurrruurrurruack',
    'kaauuuuuuuuuuuuack',
    'kcckkkkkkkkkkkkcck',
  ],
  torch: [
    '.....e....',
    '....ea.e..',
    '..e.ebe...',
    '...ebbae..',
    '..eabbbae.',
    '..eabwwbe.',
    '...eabbe..',
    '..kchhhck.',
    '...kffck..',
    '....kfk...',
    '....kfk...',
    '.....k....',
  ],
}

const cache = new Map()
function sprite(name, color = 0) {
  const id = name + color
  if (cache.has(id)) return cache.get(id)
  const pixels = sprites[name]
  const img = document.createElement('canvas')
  img.width = pixels[0].length
  img.height = pixels.length
  const ctx = img.getContext('2d')
  const ink = { ...stone, ...colors[color], r: '#a45035', u: '#673241', e: '#ed7642' }
  if (name === 'T') Object.assign(ink, { r: '#bd3d2b', u: '#8f2f30', e: '#ff754c' })
  for (let y = 0; y < pixels.length; y++) {
    for (let x = 0; x < pixels[y].length; x++) {
      const shade = ink[pixels[y][x]]
      if (shade) {
        ctx.fillStyle = shade
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
  cache.set(id, img)
  return img
}

export function object(ctx, tile, x, y, size, unlocked = false) {
  const color = 'abc'.indexOf(tile.toLowerCase())
  const name = color < 0 ? tile : tile === tile.toUpperCase() ? 'door' : 'key'
  const img = sprite(name, Math.max(color, 0))
  const w = Math.round(size * (name === 'door' ? 1 : 0.88))
  const h = Math.round(img.height / img.width * w)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  if (unlocked) ctx.globalAlpha = 0.32
  ctx.drawImage(img, x - (w >> 1), y - (h >> 1), w, h)
  ctx.restore()
}

// A fixed hash keeps the floor, wear and moss stable while painting.
function seed(x, y) {
  let z = Math.imul(x + 197, 397) ^ Math.imul(y + 127, 719)
  z = Math.imul(z ^ (z >>> 13), 0x45d9f3b)
  return (z ^ (z >>> 16)) >>> 0
}
function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}
export const UNIT = 32
export function terrain(ctx, tile, x, y, shade = false) {
  const r = seed(x, y)
  if (tile !== '#') {
    rect(ctx, '#1c2035', 0, 0, 32, 32)
    rect(ctx, ['#272d46','#252b43','#282e47','#2a304a'][r % 4], 1, 1, 31, 31)
    rect(ctx, '#313751', 2, 1, 29, 1)
    for (let i = 0; i < (r % 5); i++) {
      const a = (r >>> (i * 3)) % 23 + 4, b = (r >>> (i + 8)) % 23 + 4
      rect(ctx, i % 2 ? '#343b54' : '#20253c', a, b, 2 + i, 2)
    }
    if (shade) {
      rect(ctx, '#10132866', 0, 0, 32, 6)
      rect(ctx, '#10132844', 0, 6, 32, 3)
    }
    if (r % 13 === 1) {
      rect(ctx, '#1c2339', 1, 25, 7, 2)
      rect(ctx, '#1c2339', 6, 22, 2, 4)
      rect(ctx, '#20263b', 8, 21, 3, 2)
    }
    if (r % 17 === 0) {
      for (let i = 0; i < 3; i++) {
        const a = 5 + i * 4, b = 19 + (r >>> i) % 6
        rect(ctx, '#205056', a, b, 3, 5)
        rect(ctx, '#36796a', a - 1, b - 1, 3, 3)
      }
    }
    return
  }
  // Recessed mortar, a shadowed vertical face, and a lighter cap.
  rect(ctx, '#111527', 0, 0, 32, 32)
  rect(ctx, '#343952', 1, 7, 30, 22)
  rect(ctx, '#414762', 2, 22, 28, 3)
  rect(ctx, '#222842', 1, 28, 30, 2)
  rect(ctx, '#222842', 14 + r % 8, 21, 2, 8)
  const mid = ['#535b7c','#555e80','#5d6485','#515a79'][r % 4]
  rect(ctx, '#393f60', 1, 2, 30, 20)
  rect(ctx, mid, 1, 1, 30, 18)
  rect(ctx, '#7981a3', 3, 1, 26, 2)
  rect(ctx, '#6c7596', 1, 3, 2, 13)
  rect(ctx, '#454c6d', 29, 4, 2, 16)
  rect(ctx, '#424969', 3, 18, 27, 2)
  rect(ctx, '#272d4a', 1, 21, 30, 2)
  if (r % 4 !== 0) {
    const a = 5 + (r >>> 3) % 16
    rect(ctx, '#687091', a, 6, 5, 2)
    rect(ctx, '#464e70', a + 4, 13, 3, 2)
  }
  if (r % 5 === 0) {
    rect(ctx, '#3b4263', 18, 1, 2, 6)
    rect(ctx, '#3b4263', 15, 6, 5, 2)
    rect(ctx, '#3b4263', 15, 7, 2, 3)
  }
  if (r % 7 < 2) {
    const offset = (r >>> 6) % 15
    for (let i = 0; i < 6; i++) {
      const a = offset + i * 3
      const b = 1 + (r >>> (i * 4)) % 6
      rect(ctx, '#214249', a, b, 4, 5 + (r >>> (i * 3)) % 10)
      rect(ctx, '#2a6757', a, b, 4, 6)
      rect(ctx, '#4b9971', a, b, 4, 3)
      if (i % 2) rect(ctx, '#83bc78', a, b, 2, 2)
    }
  }
}

export function glow(ctx, x, y, radius, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, color)
  light.addColorStop(1, color.slice(0, 7) + '00')
  rect(ctx, light, x - radius, y - radius, radius * 2, radius * 2)
}

export function background({ width, tiles }) {
  const layer = document.createElement('canvas')
  layer.width = width * UNIT
  layer.height = tiles.length / width * UNIT
  const ctx = layer.getContext('2d')
  ctx.imageSmoothingEnabled = false
  const torches = []
  for (let i = 0; i < tiles.length; i++) {
    const x = i % width, y = Math.floor(i / width)
    ctx.save()
    ctx.translate(x * UNIT, y * UNIT)
    terrain(ctx, tiles[i], x, y, tiles[i-width] === '#')
    ctx.restore()
    if (tiles[i] === '#' && tiles[i+width] === '.' && seed(x, y) % 9 === 2 &&
        !torches.some(([tx,ty]) => Math.abs(tx-x) + Math.abs(ty-y) < 5)) torches.push([x, y])
  }
  for (const [x,y] of torches) {
    const cx = x * UNIT + 16, cy = y * UNIT + 20
    glow(ctx, cx, cy, 57, '#ff96395e')
    glow(ctx, cx, cy, 23, '#ffb63499')
    ctx.drawImage(sprite('torch'), cx - 10, cy - 10, 20, 24)
  }
  return layer
}
