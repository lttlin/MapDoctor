import { readFileSync, statSync } from 'node:fs'
import { FILE_LIMIT, parseLevel } from '../src/level.js'
import { languages, setLanguage } from '../src/messages.js'
import { diagnosticReport, importFailure } from '../src/report.js'
import { analyze } from '../src/solver.js'

const usage = 'node scripts/check.js [--lang en|zh-Hans|zh-Hant|ja|ko|es] [--strict] [--all-chests] level.json ...'

function run(args) {
  const files = []
  let strict = false, literal = false, allChests = false
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (literal) files.push(arg)
    else if (arg === '--') literal = true
    else if (arg === '--strict') strict = true
    else if (arg === '--all-chests') allChests = true
    else if (arg === '--help') { console.log(usage); return 0 }
    else if (arg === '--lang' && Object.hasOwn(languages, args[i + 1])) setLanguage(args[++i])
    else if (arg.startsWith('-')) { console.error(usage); return 2 }
    else files.push(arg)
  }
  if (!files.length) { console.error(usage); return 2 }

  let status = 0
  for (const file of files) {
    let level
    try {
      const stat = statSync(file)
      if (!stat.isFile()) throw Error('file')
      if (stat.size > FILE_LIMIT) throw Error('size')
      level = parseLevel(readFileSync(file, 'utf8'))
    } catch (error) {
      console.log(JSON.stringify(importFailure(error)))
      status = 2
      continue
    }
    const report = diagnosticReport(analyze(level, { allChests }))
    console.log(JSON.stringify(report))
    if (report.status === 'limited') status = 2
    else if (report.status !== 'solvable' || (strict && report.issues.length)) status = Math.max(1, status)
  }
  return status
}

process.exitCode = run(process.argv.slice(2))
