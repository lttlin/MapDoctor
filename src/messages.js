import en from './locales/en.json' with { type: 'json' }
import hans from './locales/zh-Hans.json' with { type: 'json' }
import hant from './locales/zh-Hant.json' with { type: 'json' }
import ja from './locales/ja.json' with { type: 'json' }
import ko from './locales/ko.json' with { type: 'json' }
import es from './locales/es.json' with { type: 'json' }

export const catalogs = { en, 'zh-Hans': hans, 'zh-Hant': hant, ja, ko, es }
export const languages = { en: 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', ja: '日本語', ko: '한국어', es: 'Español' }
export const colorNames = ['gold', 'blue', 'purple']
export let language = 'en'

export function detectLanguage(preferences = [], manual, fallback = '') {
  if (Object.hasOwn(languages, manual)) return manual
  for (const tag of [...preferences, fallback]) {
    if (typeof tag !== 'string') continue
    const [base, ...parts] = tag.trim().toLowerCase().split(/[-_]/)
    if (base === 'zh') {
      if (parts.includes('hant')) return 'zh-Hant'
      if (parts.includes('hans')) return 'zh-Hans'
      return parts.some(p => ['tw','hk','mo'].includes(p)) ? 'zh-Hant' : 'zh-Hans'
    }
    if (Object.hasOwn(languages, base)) return base
  }
  return 'en'
}

export function setLanguage(locale) {
  language = locale
}

export function t(key, value = '') {
  const text = catalogs[language]?.[key] || en[key] || key
  return text.replace('{0}', value)
}
