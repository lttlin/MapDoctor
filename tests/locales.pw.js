async page => {
  const browser = page.context().browser()
  const url = page.url()
  const errors = []
  const cases = [
    ['en-GB','en'], ['zh-CN','zh-Hans'], ['zh-Hans','zh-Hans'], ['zh-HK','zh-Hant'],
    ['zh-Hant','zh-Hant'], ['zh-TW','zh-Hant'], ['ja-JP','ja'], ['ko-KR','ko'],
    ['es-MX','es'], ['fr-CA','en'], ['de-DE','ko',['de-DE','ko-KR','es']],
  ]
  for (const [locale,expected,preferences] of cases) {
    const context = await browser.newContext({ locale })
    try {
      const tab = await context.newPage()
      if (preferences) await tab.addInitScript(list => Object.defineProperty(navigator,'languages',{ get: () => list }),preferences)
      tab.on('pageerror', error => errors.push(error.message))
      await tab.goto(url)
      await tab.waitForSelector('.status')
      const actual = await tab.locator('html').getAttribute('lang')
      if (actual !== expected) errors.push([locale,actual,expected])
      if (locale !== 'ja-JP') continue
      await tab.locator('#levels').click()
      await tab.locator('[data-sample=vault]').click()
      await tab.locator('#all-chests').check()
      await tab.locator('[data-color="2"]').click()
      await tab.locator('[data-layer=reach]').click()
      await tab.locator('[data-issue="1"]').click()
      const titles = { en:'Sealed Vault', 'zh-Hans':'倒锁密室', 'zh-Hant':'倒鎖密室', es:'Cámara sellada', ja:'封印の間', ko:'봉인된 방' }
      const diagnoses = new Set()
      for (const [lang,title] of Object.entries(titles)) {
        await tab.locator('#locale').selectOption(lang)
        const state = await tab.evaluate(() => [
          document.documentElement.lang, document.querySelector('#levelName').textContent,
          ...['tool','color','layer','issue'].map(k => document.querySelector('[data-' + k + '][aria-pressed=true]')?.dataset[k]),
          document.querySelector('#undo').disabled,
        ])
        if (state.join('|') !== [lang,title,'key','2','reach','1',false].join('|')) errors.push(state)
        diagnoses.add(await tab.locator('[data-issue="1"]').innerText())
        for (const width of [320,390,768,1024,1120,1440]) {
          await tab.setViewportSize({width,height:820})
          const clipped = await tab.evaluate(() => {
            const els = [...document.querySelectorAll('header, #palette, #workspace, #toolbar, #tools, #replay, #inspector, .report .row, .report-actions, .objective, .metrics, .issue, #legend, #summary, #layers, #details, #tools button')]
            return els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.className || el.title)
          })
          if (clipped.length) errors.push([lang,width,clipped])
        }
      }
      if (diagnoses.size !== 6) errors.push('Diagnostics did not switch')
      await tab.reload()
      await tab.waitForSelector('.status')
      if (await tab.locator('html').getAttribute('lang') !== 'ko' ||
          await tab.locator('#levelName').textContent() !== titles.ko) errors.push('Reload lost preference or document')
      await tab.locator('#locale').selectOption('auto')
      await tab.reload()
      await tab.waitForSelector('.status')
      if (await tab.locator('html').getAttribute('lang') !== 'ja') errors.push('Auto did not restore browser language')
      await tab.evaluate(() => {
        Object.defineProperty(navigator, 'languages', { value: ['fr', 'es-ES'] })
        window.dispatchEvent(new Event('languagechange'))
      })
      if (await tab.locator('#levelName').textContent() !== titles.es) errors.push('Browser change lost the current level')
    } finally { await context.close() }
  }
  if (errors.length) throw Error(JSON.stringify(errors))
  return '11 browser locales/preference lists, six language switches, 36 layout checks, reload and auto: OK'
}
