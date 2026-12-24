import test from 'node:test'
import assert from 'node:assert/strict'
import { languages, catalogs, detectLanguage, setLanguage, t } from '../src/messages.js'

test('all six catalogs share English keys and substitution fields', () => {
  const keys = Object.keys(catalogs.en).sort()
  assert.equal(Object.keys(languages).length, 6)
  for (const id of Object.keys(languages)) {
    const strings = catalogs[id]
    assert.deepEqual(Object.keys(strings).sort(), keys)
    for (const key of keys) {
      assert.ok(strings[key].trim(), id + '.' + key)
      const fields = text => text.match(/\{\d+\}/g) ?? []
      assert.deepEqual(fields(strings[key]), fields(catalogs.en[key]), id + '.' + key)
    }
  }
})
test('language preference order, scripts, regions, manual and English fallback', () => {
  for (const [tag, expected] of Object.entries({
    zh: 'zh-Hans', 'zh-CN': 'zh-Hans', 'zh-SG':'zh-Hans', 'zh-Hans-TW':'zh-Hans',
    'zh-Hant':'zh-Hant','ZH_tw':'zh-Hant','zh-HK':'zh-Hant','zh-MO':'zh-Hant',
    'zh-Hant-CN':'zh-Hant','en-GB':'en','ja-JP':'ja','ko-KR':'ko','es-419':'es',
  })) assert.equal(detectLanguage(['nl',tag,'ja']), expected)
  assert.equal(detectLanguage(['fr-FR','de']), 'en')
  assert.equal(detectLanguage([]), 'en')
  assert.equal(detectLanguage(['ko'], 'zh-Hant'), 'zh-Hant')
  assert.equal(detectLanguage(['ja'], 'unknown'), 'ja')
})
test('a missing translation uses English including substitutions', () => {
  setLanguage('es')
  const saved = catalogs.es.need
  try {
    delete catalogs.es.need
    assert.equal(t('need','gold'), 'Requires a gold key')
  } finally {
    catalogs.es.need = saved
    setLanguage('en')
  }
})
