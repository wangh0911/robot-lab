import { revision } from './model17.mjs'
import { models, driveLoad } from './structure18.mjs'
export const profiles = Object.fromEntries(
  Object.entries(models).map(([id, d]) => [
    id,
    {
      id,
      label: id === 'L' ? 'B 轻量版' : 'B 版',
      mass: d.mass,
      halfLength: 0.26,
      halfWidth: 0.242,
      torque: (a, slide, mass) => driveLoad(a, slide, mass, d.spec),
      geometry: {
        ...revision,
        relieved: id === 'L',
        mount: d.spec.mount,
        plates: d.sheets,
        shoulder: (...args) => revision.shoulder(...args, d.height),
        truckParts: (...args) => revision.truckParts(...args, d.shaft),
      },
    },
  ]),
)
export function selectProfile() {
  const q = new URLSearchParams(location.search)
  const id = q.get('design') === 'L' ? 'L' : 'B'
  const profile = profiles[id]
  const el = document.getElementById('mechanical')
  el.textContent = profile.label + ' · ' + profile.mass.toFixed(2) + ' kg　/　结构校核 ↗'
  for (const a of document.querySelectorAll(
    'a[href="dispatch14.html"],a[href="home13.html"],#mechanical',
  )) {
    const u = new URL(a.href)
    u.searchParams.set('design', id)
    if (q.has('cpu')) u.searchParams.set('cpu', '1')
    a.href = u.href
  }
  return profile
}
