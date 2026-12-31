import * as T from './vendor/three.module.min.js'
import {makeLoom,loomView} from './loom24.mjs'
import {makeSoftware} from './software.mjs'
import {buildCartridge} from './cartridge24.mjs'
import cutD from './cutPlus24.mjs'
import {make24} from './model24.mjs'
export const groups=['整机装配','履带及侧梁','双肩驱动','电控总成','双腕和夹爪','单侧止跌器','单侧夹爪','单侧制动器','蜗杆与摩擦组','回灌与均热板','W35-C 退爪器剖视','头部与雷达','L20 线束与制动线','24D 轻量化与防坠']
const views=[
 [0,.317,.062,.388,.73,.265],
 [0,.103,.021,.32,.61,.37],
 [0,.346,0,.247,.82,.32],
 [0,.211,-.03,.235,.83,.53],
 [0,.274,.27,.338,.68,.23],
 [.218,.376,.295,.047,.83,.46],
 [.218,.246,.332,.096,.34,.52],
 [.157,.336,-.01,.126,1.00,.42],
 [.173,.364,-.023,.067,1.05,.24],
 [0,.282,.017,.19,-.78,.58],
 [0,0,.008,.014,1.92,.88],
 [0,.418,-.03,.29,1.02,.35]]
const driveViews=[
 [0,.317,.062,.422,.73,.265],
 [.161,.35,-.01,.116,1.02,.39],
 [.192,.371,.043,.078,1.26,-.09],
 [.226,.378,.29,.045,1.02,.38],
 [.233,.378,.29,.029,1.50,.10],
 [0,.503,.012,.151,.63,.27],
 [0,.535,0,.151,.59,.38],
  [.22,.375,.284,.039,.96,.30],
  [.239,.378,.29,.048,1.18,.27],
  [.241,.378,.288,.044,.60,.29],
  [.218,.247,.318,.129,.53,.52],
  [0,.317,.062,.422,.73,.265]]
const frameView=s=>s.part===12?loomView(s.mode,s.focus):s.part===13?driveViews[s.mode]:views[s.part]
export function createViewer(canvas, panel) {
 const scene=new T.Scene(),bot=make24(scene),cam=new T.OrthographicCamera(-1,1,1,-1,.001,12)
 let loom,dModel
 const lab=buildCartridge(true)
 lab.root.scale.setScalar(.001)
 scene.add(lab.root)
 scene.background=new T.Color(0xe2edeb)
 scene.add(new T.HemisphereLight(0xffffff,0xb6cacf,2.05))
 const sun=new T.DirectionalLight(0xfff2da,2.3);sun.position.set(3,5,3);scene.add(sun)
 const rim=new T.DirectionalLight(0xd0f9ff,.9);rim.position.set(-3,2,-4);scene.add(rim)
 let renderer
 try {
  const gl=!new URLSearchParams(location.search).has('cpu')&&canvas.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true})
  if(!gl)throw Error('cpu')
  renderer=new T.WebGLRenderer({canvas,context:gl})
 }catch{renderer=makeSoftware(canvas)}
 let yaw=.73,tilt=.265,scale=1,drag=null,frame=0,last=-1,state
 function reset(){
  if(!state)return
  const v=frameView(state);yaw=v[4];tilt=v[5];scale=1;request()
 }
 function draw(){
  frame=0
  if(!state||canvas.hidden)return
  const W=panel.clientWidth,H=panel.clientHeight
  if(W<2||H<2)return
  const pixels=renderer.software?Math.min(1,900/W):Math.min(1.75,devicePixelRatio||1)
  const width=Math.round(W*pixels),height=Math.round(H*pixels)
  if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false)
  const {part,angle,slide,open,explode,pan}=state
  lab.root.visible=part===10
  if(part===13)dModel??=make24(scene,cutD)
  if(dModel)dModel.root.visible=part===13
  const robot=part===13?dModel:bot
  bot.root.visible=part!==10&&part!==13&&(part!==12||state.mode!==1)
  if(part===12){
   loom??=makeLoom(scene)
   loom.show(state.mode,state.focus)
  }
  if(loom)loom.root.visible=part===12
  if(part===10)lab.pose(state.release,explode,state.cutaway)
  else robot.isolate(part,state.mode,state.focus)
  const [x,y,z,r]=part===10&&state.cutaway===2?[.002,0,-.002,.023]:frameView(state)
  const off=part===6?slide/1000:part===4?slide/2000:0
  const margin=part===1?1.14:part===4?1.13:1
  const offset=part===13?([0,57,95,139,137,0,0,0,32,32,132,0][state.mode]):part===6?132:part===7||part===8?57:part===5?132:0
  const at=new T.Vector3(x+explode*offset/1000,y-off+(part===13&&[5,6].includes(state.mode)?explode*.12:0),z+((part===5||part===6||part===13&&[3,4,10].includes(state.mode))?explode*.082:0))
  const dy=(r+(part===4?off:0))*(1+explode*(part===10?1.45:part===13&&[8,9].includes(state.mode)?1:part===13&&state.mode===2?.86:.32))*Math.max(1,margin*H/W)/scale
  Object.assign(cam,{top:dy,bottom:-dy,right:dy*W/H,left:-dy*W/H})
  cam.position.setFromSphericalCoords(3,Math.PI/2-tilt,yaw).add(at)
  cam.lookAt(at);cam.updateProjectionMatrix()
  const a={angle,slide:slide/1000,gap:(open-66)/62}
  robot.pose({truth:{x:0,y:0,a:-Math.PI/2},physics:{base:{translation:()=>({y:.15})},roll:[0,0]},arms:[a,a],pan,tilt:state.tilt,explode})
  renderer.render(scene,cam)
 }
 function request(){if(!frame)frame=requestAnimationFrame(draw)}
 new ResizeObserver(request).observe(panel)
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}
 canvas.onlostpointercapture=()=>drag=null
 canvas.onpointermove=e=>{
  if(!drag)return
  yaw-=(e.clientX-drag[0])*.008;tilt=Math.max(-1.5,Math.min(1.5,tilt+.008*(e.clientY-drag[1])))
  drag=[e.clientX,e.clientY];request()
 }
 canvas.onwheel=e=>{e.preventDefault();scale=Math.max(.4,Math.min(6,scale*Math.exp(-e.deltaY/850)));request()}
 canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','+','-'].includes(e.key))return
  e.preventDefault()
  if(e.key==='Home')return reset()
  yaw+=e.key==='ArrowRight'?.15:e.key==='ArrowLeft'?-.15:0
  tilt=Math.min(1.45,Math.max(-1.45,tilt+(e.key==='ArrowUp'?.12:e.key==='ArrowDown'?-.12:0)))
  scale=Math.min(6,Math.max(.4,scale*(e.key==='+'?1.15:e.key==='-'?.87:1)));request()
 }
 return {reset,renderer:renderer.software?'软件 3D':'WebGL 2',show(s){
  state=s
  const key=[12,13].includes(s.part)?[s.part,s.focus,s.mode].join('-'):s.part
  if(key!==last){last=key;reset()}
  request()
 }}
}
