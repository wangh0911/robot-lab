import p3 from './assemblyPlus24.mjs'
import {profileP3} from './pickupP3.mjs'
import matched from './assemblyR6.mjs'
import {profileR6} from './safer24.mjs'
import d24 from './sim24/cadD.mjs'
import {profileD24} from './profileD24.mjs'
import { profile24 } from './profile24.mjs'
import { make24 } from './model24.mjs'
// The existing room renderer has a named plug-in slot for a full CAD assembly.
export function selectProfile() {
  const el = document.getElementById('mechanical')
  const variant=new URLSearchParams(location.search).get('variant')
  const useP3=variant==='P3',useR6=variant==='R6',isD=useP3||useR6||variant==='D'
  const spec=useP3?profileP3:useR6?profileR6:isD?profileD24:profile24
  if(isD){
    for(const a of document.querySelectorAll('a[href*="24.html"]')){
      const u=new URL(a.href)
      if(u.pathname.endsWith('lab24.html'))u.hash=useP3?'p3':'br12'
      else u.searchParams.set('variant',variant)
      a.href=u
    }
  }
  el.textContent = (useP3?'24D-P3 · ':useR6?'24D-R6 · ':isD?'24D · ':'D24 · ')+spec.mass.toFixed(3)+' kg　/　返回耐久验证 ↗'
  el.title = (useP3?'P3 试装，夹爪 60 rpm，按假设的传感器与选配条件回放。':useR6?'R6 回放保留较重的 24D 质量，CAD 少 0.286 克。收腕限速 6 mm/s。':'')+'仿真质量。虚拟相机包含深度，未等效验证单目相机。'
  if (new URLSearchParams(location.search).has('cpu')) {
    for(const a of document.querySelectorAll('a[href*="24.html"]')){
      const u=new URL(a.href)
      u.searchParams.set('cpu','1');a.href=u
    }
  }
  return {...spec,geometry:{make22:scene=>make24(scene,useP3?p3:useR6?matched:isD?d24:null)}}
}
