import fs from 'node:fs'
import { generate, geDigits } from './regex.js'
const d = JSON.parse(fs.readFileSync('prices.json', 'utf8'))
for (const k of [2, 3, 9, 10, 15, 20, 25, 90, 99]) {
  const re = new RegExp('^(' + geDigits(k) + ')$')
  for (let n = 1; n <= 99; n++) if (re.test(String(n)) !== n >= k) throw new Error(`ge ${k} wrong at ${n}`)
}
const reward = generate(d.items, { minChaos: 10, kind: 'reward' })
const names = reward.rows.map((r) => r.name)
for (const bad of ['Original Sin', "Atziri's Disfavour", 'Mageblood']) if (names.includes(bad)) throw new Error('should be excluded: ' + bad)
if (names.some((n) => n.startsWith('Replica '))) throw new Error('replica leaked')
const sac = generate(d.items, { minChaos: 5, kind: 'sacrifice' })
const re = sac.pages.map((p) => new RegExp(p.regex, 'i'))
const hit = (t) => re.findIndex((x) => x.test(t))
const cases = [
  ['Requires Sacrifice: Eldritch Perfection x2', true],
  ['Requires Sacrifice: Chaos Orb x20', true],
  ['Requires Sacrifice: Chaos Orb x3', false],
  ["Requires Sacrifice: Guardian's Challenge x2", false],
]
for (const [t, want] of cases) if ((hit(t) >= 0) !== want) throw new Error('doubling mismatch: ' + t)
for (const p of [...reward.pages, ...sac.pages]) if (p.regex.length + 2 > 250) throw new Error('page too long')
console.log('ok', { rewardNames: reward.rows.length, rewardPages: reward.pages.length, doublingPages: sac.pages.length })
