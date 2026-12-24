import test from 'node:test'
import assert from 'node:assert/strict'
import { blankLevel, parseLevel, serializeLevel, paint, stroke } from '../src/level.js'

test('maps round trip and schema ignores unrelated properties', () => {
  const level = { name: '遺跡', rows: ['SaAE.', '#bB.T', 'cC...'] }
  assert.deepEqual(parseLevel(serializeLevel(level)), level)
  assert.deepEqual(parseLevel(JSON.stringify({ ...level, ignored: true })), level)
})

test('reject malformed, oversized and ambiguous input, allow incomplete drafts', () => {
  const invalid = ['not JSON', 'null', '{}', ' '.repeat(65537)]
  for (const value of invalid) assert.throws(() => parseLevel(value))
  for (const rows of [[],[''],[1],['a','ab'],['X'],['.SS'],['EE'],['.'.repeat(65)],Array(65).fill('.')]) {
    assert.throws(() => parseLevel(JSON.stringify({ name:'test', rows })))
  }
  for (const name of ['',' ','name\n','a'.repeat(49)]) {
    assert.throws(() => parseLevel(JSON.stringify({ name, rows:['.'] })))
  }
  assert.deepEqual(parseLevel('{"name":"Blank","rows":["."]}').rows, ['.'])
})

test('paint is immutable, relocates unique endpoints, replaces and erases', () => {
  const level = blankLevel('new', 5, 5)
  const edited = paint(paint(level, 12, 'S'), 13, 'E')
  assert.equal(level.rows[1], '#S..#')
  assert.equal(edited.rows[1], '#...#')
  assert.equal(edited.rows[2], '#.SE#')
  assert.equal(edited.rows[3], '#...#')
  assert.equal(paint(edited, 13, '.' ).rows[2], '#.S.#')
  assert.equal(paint(edited, 13, 'E'), edited)
})

test('drag interpolation never leaves gaps', () => {
  assert.deepEqual(stroke(7,4,4),[7,6,5,4])
  for (let i = 0; i < 25; i++) {
    const line = stroke(12, i, 5)
    assert.equal(line.at(-1), i)
    for (let j = 1; j < line.length; j++) assert.ok([1,5].includes(Math.abs(line[j]-line[j-1])))
  }
})
