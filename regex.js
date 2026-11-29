// Pure regex generator for Inscribed Ultimatum stash search. No DOM, runs in node and browser.
export const MAX_LEN = 248 // 250-char in-game limit minus the two wrapping quotes
const SAFE = /^[a-z0-9' ,\-]+$/ // substring chars that need no regex escaping
const MIN_SUB = 3
const MAX_SUB = 10
// Fixed Ultimatum text a name-substring must never match.
const BOILERPLATE = ['doubles sacrificed divination cards', 'doubles sacrificed currency', 'doubles sacrificed unique items', 'requires sacrifice', 'inscribed ultimatum', 'area level', 'challenge: defeat waves of enemies', 'challenge: protect the altar', 'challenge: survive', 'challenge: stand in the stone circles']

/** Regex source matching an integer >= k (2..99) written right after "x". */
export function geDigits(k) {
  if (k < 10) return `${k === 9 ? '9' : `[${k}-9]`}|[1-9]\\d`
  const t = Math.floor(k / 10)
  const u = k % 10
  const parts = []
  parts.push(u === 0 ? `${t}\\d` : u === 9 ? `${t}9` : `${t}[${u}-9]`)
  if (t === 8) parts.push('9\\d')
  else if (t < 8) parts.push(`${t + 1 === 9 ? '9' : `[${t + 1}-9]`}\\d`)
  return parts.join('|')
}

/** Index of every short substring -> how many distinct names contain it. */
export function buildSubIndex(names) {
  const idx = new Map()
  for (const raw of names) {
    const n = raw.toLowerCase()
    const seen = new Set()
    for (let L = MIN_SUB; L <= Math.min(MAX_SUB, n.length); L++) {
      for (let i = 0; i + L <= n.length; i++) seen.add(n.slice(i, i + L))
    }
    for (const s of seen) idx.set(s, (idx.get(s) ?? 0) + 1)
  }
  return idx
}

/** Shortest substring of `name` that no other name contains; falls back to the full name. */
export function shortestUnique(name, idx) {
  const n = name.toLowerCase()
  for (let L = MIN_SUB; L <= Math.min(MAX_SUB, n.length); L++) {
    for (let i = 0; i + L <= n.length; i++) {
      const s = n.slice(i, i + L)
      if (SAFE.test(s) && idx.get(s) === 1) return s
    }
  }
  return n.replace(/[^a-z0-9' ,\-]/g, '.')
}

function build(rows, prefix = 'ce: .*') {
  const byK = new Map()
  for (const r of rows) byK.set(r.k, [...(byK.get(r.k) ?? []), r.sub])
  const alts = []
  for (const [k, subs] of byK) {
    const names = subs.length > 1 ? `(${subs.join('|')})` : subs[0]
    alts.push(k === 1 ? subs.join('|') : `${names}.* x(${geDigits(k)})`)
  }
  return alts.length ? `${prefix}(${alts.join('|')})` : ''
}

/**
 * items rows: [name, chaos, cat, restricted, stackSize, inUniquePool]
 * kind 'reward'   : unique rewards worth >= minChaos. poolOnly (default) = only uniques in the datamined
 *                   Inscribed Ultimatum pool; otherwise any unique the wiki does not flag drop-restricted.
 * kind 'sacrifice': "Doubles sacrificed ..." Ultimatums, currency and divination cards only.
 *                   Cards: sacrifice a half stack (stack/2), fixed per card, so the regex needs names only.
 *                   Currency: any count up to a full stack, so the regex also matches the count.
 * Substrings are made unique against the FULL candidate pool so splitting into pages never makes one ambiguous.
 */
export function generate(items, opts) {
  const { minChaos, mode = 'profit', kind = 'reward', maxPages = 30, poolOnly = true, seen = null } = opts
  const mult = mode === 'return' ? 2 : 1
  const prefix = kind === 'reward' ? 'ard: .*' : 'ce: .*'
  const pool = items.filter((r) => (kind === 'reward' ? r[2] === 'u' : r[2] === 'c' || r[2] === 'd') && (!seen || seen.has(r[0].toLowerCase())))
  const idx = buildSubIndex([...pool.map((r) => r[0]), ...BOILERPLATE])
  const rows = []
  for (const [name, chaos, cat, restricted, stack, inPool] of pool) {
    if (kind === 'reward') {
      if (chaos < minChaos) continue
      if (poolOnly ? !inPool : restricted) continue
      rows.push({ name, chaos, cat, k: 1, sub: shortestUnique(name, idx) })
      continue
    }
    if (cat === 'd') {
      const half = Math.floor((stack || 0) / 2)
      if (half < 1 || chaos * half * mult < minChaos) continue
      rows.push({ name, chaos, cat, k: 1, count: half, sub: shortestUnique(name, idx) })
    } else {
      const max = stack || 20
      const k = Math.max(1, Math.ceil(minChaos / (chaos * mult) - 1e-9))
      if (k > max || k > 99) continue
      rows.push({ name, chaos, cat, k, sub: shortestUnique(name, idx) })
    }
  }
  rows.sort((a, b) => (kind === 'reward' ? b.chaos - a.chaos : a.k - b.k || b.chaos * (b.count ?? 1) - a.chaos * (a.count ?? 1)))
  const pages = []
  let cur = []
  for (const r of rows) {
    if (build([...cur, r], prefix).length <= MAX_LEN) {
      cur.push(r)
    } else {
      if (cur.length) pages.push(cur)
      if (pages.length >= maxPages) {
        cur = []
        break
      }
      cur = [r]
    }
  }
  if (cur.length) pages.push(cur)
  const covered = pages.reduce((n, p) => n + p.length, 0)
  return { rows, pages: pages.map((p) => ({ rows: p, regex: build(p, prefix) })), uncovered: rows.length - covered }
}
