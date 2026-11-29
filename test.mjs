import fs from 'node:fs'
import { generate, geDigits } from './regex.js'
const d = JSON.parse(fs.readFileSync('prices.json', 'utf8'))
const cats = new Set(['c', 'd', 'u'])
const base = { cats, maxUnit: 20 }
for (const k of [2, 3, 9, 10, 15, 20, 25, 90, 99]) {
  const re = new RegExp('^(' + geDigits(k) + ')$')
  for (let n = 1; n <= 99; n++) if (re.test(String(n)) !== n >= k) throw new Error(`ge ${k} wrong at ${n}`)
}
for (const x of [10, 50]) {
  const r = generate(d.items, { minChaos: x, ...base })
  console.log(`X=${x}c qualifying=${r.rows.length} pages=${r.pages.length} uncovered=${r.uncovered} beyond=${r.beyond}`)
  console.log(r.pages[0].regex.length, r.pages[0].regex)
}
const r = generate(d.items, { minChaos: 5, ...base })
const all = r.pages.map((p) => new RegExp(p.regex, 'i'))
const hit = (t) => all.findIndex((re) => re.test(t))
const samples = {
  'Eldritch x2 (6.6c) yes': 'Requires Sacrifice: Eldritch Perfection x2',
  'Chaos x20 (20c) yes': 'Requires Sacrifice: Chaos Orb x20',
  'Chaos x3 (3c) no': 'Requires Sacrifice: Chaos Orb x3',
  'Guardian x2 (3c) no': "Requires Sacrifice: Guardian's Challenge x2",
  'Guardian x4 (6c) yes': "Requires Sacrifice: Guardian's Challenge x4",
  'Ivory/ Malachai 1c no': "Requires Sacrifice: Malachai's Loop",
  'Scouring x15 (10c) yes': 'Requires Sacrifice: Orb of Scouring x15',
}
for (const [k, v] of Object.entries(samples)) console.log(k.padEnd(28), 'page', hit(v))
const rw = generate(d.items, { minChaos: 50, cats: new Set(['d', 'u']), kind: 'reward' })
console.log('rewards X=50: rows', rw.rows.length, 'pages', rw.pages.length); console.log(rw.pages[0].regex)
const rr = new RegExp(rw.pages.map((p) => p.regex).join('|'), 'i')
console.log('headhunter reward', rr.test('Reward: Headhunter'), '| Doubles line', rr.test('Reward: Doubles sacrificed Currency'))
const gen = generate(d.items, { minChaos: 10, cats: new Set(['d', 'u']), kind: 'reward' })
const all2 = generate(d.items, { minChaos: 10, cats: new Set(['d', 'u']), kind: 'reward', genericRewards: false })
console.log('generic rewards >=10c:', gen.rows.length, 'vs unfiltered:', all2.rows.length, '| Disfavour in generic:', gen.rows.some((r) => r.name === "Atziri's Disfavour"))
