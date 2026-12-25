async page => {
  const context = await page.context().browser().newContext({
    locale: 'en-GB', viewport: { width: 1366, height: 810 }, hasTouch: true,
  })
  const errors = []
  try {
    const tab = await context.newPage()
    tab.setDefaultTimeout(4000)
    tab.on('pageerror', error => errors.push(error.message))
    const el = selector => tab.locator(selector)
    const click = selector => el(selector).click()
    const press = key => tab.keyboard.press(key)
    const check = (ok, message) => { if (!ok) throw Error(message) }
    const state = () => el('#playState').innerText()
    const hint = () => el('#hint-result').textContent()
    const board = () => el('#board').evaluate(canvas => canvas.toDataURL())
    const saved = () => tab.evaluate(() => localStorage.getItem('mapdoctor.v1'))
    const sample = async name => {
      await click('#levels')
      await click('[data-sample=' + name + ']')
    }
    const importRow = async row => {
      await click('#import')
      await el('#source').fill(JSON.stringify({ name: 'Walk', rows: [row] }))
      await click('form .primary')
    }
    await tab.goto(page.url())
    await sample('gallery')
    await click('#all-chests')
    await el('#slider').press('End')
    const draft = await saved()
    await click('#play')
    check(await el('#step-back').isDisabled() && await state() === '0 steps', 'Empty history')
    const spawn = await board()
    await el('#locale').press('h')
    check(await hint() === '', 'Hint captured a language control shortcut')
    await el('#board').press('h')
    check(await hint() === 'Right · 72 steps left' && await el('#step-back').isDisabled(), 'Hint moved the player')
    check(await el('.dpad .suggested').getAttribute('data-dir') === 'ArrowRight', 'Missing direction cue')
    await press('a')
    check(await hint() === 'Right · 73 steps left', 'Detour reused a replay step')
    await press('z')
    check(await hint() === 'Right · 72 steps left', 'Stale hint after step back')
    await el('#hint').press('Enter')
    check(await hint() === '' && await board() === spawn, 'Closing hint left the overlay visible')
    for (const key of ['z','s','x','1','Meta+z','Control+z','Control+y']) await press(key)
    check(await el('#step-back').isDisabled() && await board() === spawn, 'Invalid input or wall entered history')
    for (const key of 'ddsss') await press(key)
    check(await state() === '3 steps' && await el('#notice').isVisible(), 'Locked door')
    await press('z')
    check(await state() === '2 steps' && await el('#notice').isHidden(), 'Blocked attempt absorbed a step')
    await click('#hint')
    await click('#restart')
    check(await board() === spawn && await el('#step-back').isDisabled() && await hint() === '', 'Restart retained steps or a hint')

    // The built-in 72-move route crosses both doors and opens both chests.
    const route = 'dddddddddwwwwddd' + 'aaaawaasssaaaawwaa' + 'ddssssssssa' + 'dwwwddddddsss' + 'dwwwdddddssdds'
    const snapshots = new Map([[0,spawn]])
    for (let i = 1; i <= route.length; i++) {
      await press(route[i-1])
      if ([15,16,33,34,41,42,44,45,57,58,67,68,71].includes(i)) snapshots.set(i, await board())
    }
    check(await state() === 'Cleared! 72 steps' && (await el('#legend').innerText()).includes('2 / 2'), 'Full collection')
    check(await el('#hint').isDisabled(), 'Hint still available at exit')
    await press('ArrowLeft')
    await click('#step-back')
    check(await state() === '71 steps' && await board() === snapshots.get(71), 'Back from exit')
    await el('#hint').tap()
    check(await hint() === 'Down · 1 step left', 'No hint after backing out of the exit')
    await press('ArrowDown')
    check(await state() === 'Cleared! 72 steps' && await hint() === '', 'Cannot re-enter exit or clear the hint')
    for (let i = 71; i >= 0; i--) {
      await press('z')
      if (snapshots.has(i)) check(await board() === snapshots.get(i), 'Restored board differs at step ' + i)
    }
    check(await el('#step-back').isDisabled() && await state() === '0 steps', 'History did not end at spawn')
    await press('Escape')
    check(await el('#slider').inputValue() === '72' && await saved() === draft, 'Play changed replay or saved draft')
    await click('#undo')
    check(await el('#repairCell').innerText() === '(16, 2)', 'Play entered editor history')
    await click('#preview-repair')
    const before = await saved()
    await press('z')
    check(await el('#previewBar').isVisible(), 'Play shortcut touched repair preview')
    await click('#play')
    check(await el('#step-back').isDisabled(), 'History crossed levels')
    await press('h')
    check(await hint() === 'No route meets this goal from here.', 'Hint used the uncommitted repair')
    await press('d')
    await press('z')
    await click('#quit')
    check(await saved() === before && await el('#summary.fail').isVisible(), 'Play applied a repair')
    await click('#redo')
    check(await saved() === draft, 'Play discarded editor redo')

    await click('#animate')
    await tab.waitForFunction(() => Number(document.querySelector('#slider').value) > 0)
    await click('#play')
    const paused = await el('#slider').inputValue()
    await press('d')
    await press('z')
    await press('a')
    await click('#quit')
    check(await el('#slider').inputValue() === paused && await el('#animate').getAttribute('title') === 'Play route', 'Active replay was not paused independently')

    await importRow('SabcABCTE')
    await click('#play')
    check(await el('#step-back').isDisabled(), 'An imported level inherited the previous walk')
    for (const key of 'dddddddd') await press(key)
    const labels = {
      en: 'Step back', 'zh-Hans': '退一步', 'zh-Hant': '退一步',
      ja: '1歩戻る', ko: '한 걸음 뒤로', es: 'Retroceder',
    }
    for (const [language, label] of Object.entries(labels)) {
      await el('#locale').selectOption(language)
      check(await el('#step-back span').innerText() === label, 'Wrong button text in ' + language)
      check((await el('#step-back').getAttribute('title')).includes('256'), 'Missing localized history limit')
      await tab.setViewportSize({ width:320, height:600 })
      await el('#step-back').tap()
      check((await state()).startsWith('7 '), 'Touch undo failed or language change reset history')
      await el('#hint').tap()
      check((await hint()).includes('1') && await el('.suggested').getAttribute('data-dir') === 'ArrowRight', 'Touch hint in ' + language)
      await el('[data-dir=ArrowLeft]').tap()
      await el('[data-dir=ArrowRight]').tap()
      await el('[data-dir=ArrowRight]').tap()
      for (const width of [320,390,820,1366]) {
        await tab.setViewportSize({width,height:740})
        const clipped = await tab.evaluate(() =>
          [...document.querySelectorAll('#hud,#playControls,.play-assist,#hint,#hint-result,.dpad,#step-back')].some(e =>
            e.scrollWidth > e.clientWidth+1 || e.getBoundingClientRect().right > innerWidth+1))
        check(!clipped, language + ' overflow at ' + width)
      }
      await press('z')
      await press('z')
      await press('z')
      await press('d')
    }
    await click('#quit')
    await importRow('S.E')
    await tab.setViewportSize({width:320,height:600})
    await click('#play')
    for (let i=0; i<129; i++) {
      await press('d')
      await press('a')
    }
    for (let i=0; i<256; i++) await press('z')
    check(await el('#step-back').isDisabled() && (await state()).startsWith('2 '), 'History limit')
    check((await el('#notice').innerText()).includes('256'), 'Missing boundary feedback')
    await click('#restart')
    check(await el('#notice').isHidden() && await el('#step-back').isDisabled(), 'Restart leaked old feedback')
    check(!errors.length, errors.join(','))
    return '72-step round trip, isolation, touch, 24 layouts and bounded history: OK'
  } finally { await context.close() }
}
