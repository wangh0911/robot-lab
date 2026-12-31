import { drawing } from './diagram08.mjs'
import { headers, pins, groups, lists, csv, budget } from './board08.mjs'
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)]
$('#schematic').innerHTML = drawing()
let tab = 0,
  filter = '',
  selected = ''
function node(tag, text, parent) {
  const el = document.createElement(tag)
  el.textContent = text
  parent.append(el)
  return el
}
for (const [side, arr] of headers.entries()) {
  const box = $(side ? '#right' : '#left')
  for (const [i, g] of arr.entries()) {
    const signal = pins.find((p) => p[1] === g)
    const name = signal?.[2] ?? (Number.isInteger(g) ? 'IO' + g : g)
    const b = node('button', '', box)
    node('span', name, b)
    node('b', i + 1, b)
    b.title = (side ? 'J3' : 'J1') + '.' + (i + 1) + ' ' + (signal ? 'GPIO' + g + ' · ' : '') + name
    const group = signal ? groups[signal[0]] : typeof g === 'string' && g !== 'RST' ? groups[7] : ''
    b.disabled = !group
    b.dataset.group = group
    b.dataset.signal = name
    b.onclick = () => {
      filter = group
      selected = name
      $('#query').value = ''
      render()
      const row = $('tr.active') || $('.list')
      if (row.getBoundingClientRect().bottom > innerHeight || row.getBoundingClientRect().top < 0)
        row.scrollIntoView({ block: 'center' })
    }
  }
}
function render() {
  $('#desk').hidden = tab >= 2
  $('#schematic').hidden = tab !== 3
  $('#print').textContent = tab === 3 ? '打印系统图' : '打印接线表'
  $('#check').hidden = tab !== 2
  $('aside').hidden = tab !== 0
  $('#desk').classList.toggle('wide', tab === 1)
  for (const b of all('[data-tab]')) b.setAttribute('aria-pressed', +b.dataset.tab === tab)
  if (tab >= 2) return
  const [head, ...rows] = lists[tab]
  $('#listTitle').textContent = tab ? '分批采购清单' : '线束与端子'
  $('#filters').replaceChildren()
  for (const group of ['', ...new Set(rows.map((r) => r[0]))]) {
    const b = node('button', group || '全部', $('#filters'))
    b.setAttribute('aria-pressed', filter === group)
    b.onclick = () => {
      filter = group
      selected = ''
      $('#query').value = ''
      render()
    }
  }
  for (const b of all('#pcb button')) {
    b.classList.toggle('lit', !b.disabled && (!filter || filter === b.dataset.group))
    b.classList.toggle('selected', b.dataset.signal === selected)
  }
  const term = $('#query').value.trim().toLowerCase()
  const results = rows.filter(
    (row) => (!filter || filter === row[0]) && row.join(' ').toLowerCase().includes(term),
  )
  $('#count').textContent = results.length + ' / ' + rows.length + ' 项'
  $('#empty').hidden = !!results.length
  $('thead').replaceChildren()
  const tr = node('tr', '', $('thead'))
  for (const col of head) node('th', col, tr)
  $('tbody').replaceChildren()
  for (const row of results) {
    const tr = node('tr', '', $('tbody'))
    if (row[2] === selected) tr.className = 'active'
    row.forEach((v, i) => (node('td', v, tr).dataset.label = head[i]))
  }
}
function switchTab(n, group = '') {
  tab = n
  filter = group
  selected = ''
  $('#query').value = ''
  render()
}
for (const b of all('[data-tab]')) b.onclick = () => switchTab(+b.dataset.tab)
for (const b of all('[data-section]')) b.onclick = () => switchTab(0, groups[b.dataset.section])
$('#safety').onclick = () => switchTab(2)
$('#query').oninput = () => {
  selected = ''
  filter = ''
  render()
}
$('#download').onclick = () => {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([csv(lists[tab])], { type: 'text/csv;charset=utf-8' }))
  a.href = url
  a.download = tab ? 'SIM08采购清单.csv' : 'SIM08接线表.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
$('#print').onclick = () => {
  if (tab !== 3) switchTab(0)
  window.print()
}
function calculate() {
  const inputs = ['vin', 'logic', 'servo', 'motor', 'eff'].map((k) => $('#' + k))
  const values = inputs.map((x) => x.valueAsNumber)
  const result = inputs.every((x) => x.validity.valid) && budget(...values)
  $('#amps').textContent = result ? result.total.toFixed(2) + ' A' : '—'
  $('#watt').textContent = result
    ? result.watts.toFixed(1) + ' W　·　VBAT 分压 ' + result.adc.toFixed(2) + ' V'
    : ''
  const notes = []
  if (values[1] >= 5) notes.push('逻辑支路达到或超过 5 A')
  if (values[2] >= 9) notes.push('舵机支路达到或超过 9 A')
  if (values[3] >= 5.5) notes.push('核对电机堵转与热保护')
  $('#calcNote').textContent = !result
    ? '请填写完整，母线限 9 至 12.6 V，效率为 1 至 100%。'
    : notes.join('。') || '估算仅供分路核算，实际允许电流需按温升和负载测试确定。'
}
for (const i of all('#check input')) i.oninput = calculate
calculate()
render()
