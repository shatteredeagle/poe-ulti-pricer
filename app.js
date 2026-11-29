import { generate, MAX_LEN } from './regex.js'
const q = (r) => `"${r}"` // spaces need quotes in the stash search

const $ = (s) => document.querySelector(s)
const state = { kind: 'reward', data: null, seen: new Set(JSON.parse(localStorage.getItem('seen') ?? '[]')) }
const HINT = {
  reward: 'Matches Ultimatums that reward a specific unique worth more than your number (sacrifice a unique, get a better one). Ignores what you sacrificed.',
  sacrifice: '"Doubles sacrificed ..." Ultimatums. Cards use a half stack, so each card has one fixed value; currency counts vary up to a full stack. Matches those where doubling adds more than your number.',
}
const fmt = (n) => (n >= 100 ? Math.round(n) : n.toFixed(1))

async function load() {
  state.data = await (await fetch('prices.json')).json()
  const d = state.data
  $('#meta').textContent = `League: ${d.league}. Divine = ${fmt(d.divine)}c.`
  $('#stamp').textContent = `Prices from ${new Date(d.updated * 1000).toLocaleString()}.`
  render()
}

function minChaos() {
  const v = parseFloat($('#min').value) || 0
  return document.querySelector('input[name=unit]:checked').value === 'd' ? v * state.data.divine : v
}

function render() {
  const d = state.data
  if (!d) return
  document.querySelectorAll('.rewonly').forEach((e) => (e.style.display = state.kind === 'reward' ? '' : 'none'))
  document.querySelectorAll('.saconly').forEach((e) => (e.style.display = state.kind === 'sacrifice' ? '' : 'none'))
  $('#kindhint').textContent = HINT[state.kind]
  const seen = $('#seenonly').checked ? state.seen : null
  const res = generate(d.items, {
    kind: state.kind,
    minChaos: minChaos(),
    mode: $('#mode').value,
    poolOnly: $('#poolonly').checked,
    seen,
  })
  state.res = res
  const out = $('#out')
  out.innerHTML = ''
  if (!res.pages.length) {
    out.innerHTML = '<p class="warn">Nothing qualifies. Lower the number or widen the options.</p>'
    return
  }
  const total = res.rows.length
  const head = document.createElement('p')
  head.className = 'sub'
  head.textContent = `${total} item${total === 1 ? '' : 's'} qualify, ${res.pages.length} regex page${res.pages.length === 1 ? '' : 's'}. Use one page at a time in the stash search.`
  out.append(head)
  if (res.uncovered) out.insertAdjacentHTML('beforeend', `<p class="warn">${res.uncovered} lower-priority items did not fit in ${res.pages.length} pages. Raise the number to shrink the list.</p>`)
  res.pages.forEach((p, i) => {
    const el = document.createElement('div')
    el.className = 'page'
    el.innerHTML = `<div class="pagehead"><span>Page ${i + 1} of ${res.pages.length} · ${p.rows.length} names · ${q(p.regex).length}/${MAX_LEN + 2}</span><button class="copy">Copy</button></div><code class="regex"></code><div class="names"></div>`
    el.querySelector('code').textContent = q(p.regex)
    el.querySelector('.names').textContent = p.rows.slice(0, 12).map((r) => (state.kind !== 'sacrifice' ? r.name : r.count ? `${r.name} x${r.count}` : r.k > 1 ? `${r.name} x${r.k}+` : r.name)).join(', ') + (p.rows.length > 12 ? ` +${p.rows.length - 12} more` : '')
    const copy = async () => {
      await navigator.clipboard.writeText(q(p.regex))
      const b = el.querySelector('button')
      b.textContent = 'Copied'
      b.classList.add('done')
      setTimeout(() => ((b.textContent = 'Copy'), b.classList.remove('done')), 1200)
    }
    el.querySelector('button').onclick = copy
    el.querySelector('code').onclick = copy
    out.append(el)
  })
  check()
}

// ---- check pasted item(s)
function lookup(name) {
  const n = name.toLowerCase().replace(/[’']/g, "'")
  let best = null
  for (const [nm, c] of state.data.items) if (nm.toLowerCase().replace(/[’']/g, "'") === n && (!best || c < best)) best = c
  return best
}
function check() {
  const box = $('#check')
  const text = $('#paste').value
  box.innerHTML = ''
  if (!text.trim() || !state.res) return
  const blocks = text.split(/(?=Item Class:)/).filter((b) => /Inscribed Ultimatum/i.test(b))
  const res = []
  for (const b of blocks.length ? blocks : [text]) {
    const sac = /Requires Sacrifice:\s*(.+?)\s*(?:x\s*(\d+))?\s*$/im.exec(b)
    const rew = /^Reward:\s*(.+)$/im.exec(b)
    if (sac) state.seen.add(sac[1].trim().toLowerCase())
    if (rew && !/doubles/i.test(rew[1])) state.seen.add(rew[1].trim().toLowerCase())
    const count = sac?.[2] ? +sac[2] : 1
    const unit = sac ? lookup(sac[1]) : null
    const doubles = rew && /doubles/i.test(rew[1])
    const rv = rew && !doubles ? lookup(rew[1]) : null
    const value = doubles ? (unit != null ? unit * count : null) : rv
    const page = state.res.pages.findIndex((p) => new RegExp(p.regex, 'i').test(b))
    res.push({ sac, rew, count, unit, doubles, value, page, b })
  }
  localStorage.setItem('seen', JSON.stringify([...state.seen]))
  for (const r of res) {
    const el = document.createElement('div')
    el.className = 'res'
    const val = r.value != null ? `${fmt(r.value)}c ${r.doubles ? 'doubling profit' : 'reward'}` : 'could not price'
    el.innerHTML = `<div>${r.sac ? `Sacrifice ${r.sac[1]} x${r.count}` : 'No sacrifice line'} → ${r.rew ? r.rew[1] : 'no reward line'}</div><div><b class="${r.value >= minChaos() ? 'g' : 'b'}">${val}</b> · ${r.page >= 0 ? `caught by page ${r.page + 1}` : 'not caught by the current regex'}</div>`
    box.append(el)
  }
}

document.querySelectorAll('.tab').forEach((t) => (t.onclick = () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === t))
  state.kind = t.dataset.kind
  render()
}))
for (const sel of ['#min', '#mode', '#seenonly', '#poolonly', 'input[name=unit]']) document.querySelectorAll(sel).forEach((e) => e.addEventListener('input', render))
$('#paste').addEventListener('input', check)
load()
