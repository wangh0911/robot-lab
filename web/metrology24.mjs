// Only a design worksheet. No measurements, control messages or motion authorization.
export const gaugeInputs=[
 ['play','总侧隙',12,28,'µm',1,.001],
 ['offset','加载偏置',0,70,'µm',1,.001],
 ['tip','鼻宽',442,482,'µm',1,.001],
 ['moving','动件质量',1.45,2.1,'g',.01,1],
 ['return','回位净力',1.9,2.8,'N',.01,1],
 ['response','响应',6,13,'ms',.1,1],
 ['future','预留总磨损',0,6,'µm',1,.001]
]

function shoulder({arm:[m,,y,z],wrist}){
 const h=.382-y/1000+.218*wrist/m
 const moment=9.81*Math.hypot(1.05*m*z/1000+.15*.384,1.05*m*h+.15*.367)
 const drag=60*2*32*.23*.00875*.92
 const lash=.07/24+.0014
 if(!(moment>=0&&moment<drag&&wrist>0))throw new RangeError('不可用的肩部静止条件')
 return Math.hypot(384,367)*(lash+(moment*lash+.001)/(drag-moment))
}

export function evaluateGauge(input,body,skew=0){
 if(![0,50,100].includes(skew))throw new RangeError('无效偏磨比例')
 if(!Array.isArray(input)||input.length!==8||!input.every(Number.isFinite))
  throw new RangeError('量测项目不完整')
 for(let j=0;j<7;j++){
  const [,,lo,hi,,,scale]=gaugeInputs[j]
  if(input[j]<lo*scale-1e-12||input[j]>hi*scale+1e-12)throw new RangeError('超出试算域')
 }
 const [clear,off,tip,mass,force,delay,wear,k]=input
 if(![0,1,2].includes(k))throw new RangeError('未知误差倍率')
 const ratio=(1+2*1.95/3.3)/2, c=clear+.001*k+wear
 const drift=wear*skew/200,face=wear/2+drift
 const direct=off+.002*k+wear*ratio+drift,derived=.013+c*ratio+drift
 const shift=Math.max(direct,derived), w=tip+.002*k, m=mass+.02*k, net=force-.05*k, ms=delay+.2*k
 const fields=[
  // label, units, indication, error, robust low/high, nominal limits, upper limit exclusive
  ['总侧隙','µm',clear*1000,k,(clear-.001*k)*1000,c*1000,16,24,true],
  ['尖端偏置','µm',off*1000,2*k,Math.max(0,off-.002*k)*1000,shift*1000,0,40,true],
  ['鼻宽','µm',tip*1000,2*k,(tip-.002*k)*1000,w*1000,450,470,false],
  ['动件','g',mass,.02*k,mass-.02*k,m,0,1.8,false],
  ['净力','N',force,.05*k,net,force+.05*k,2.3,null,false],
  ['响应','ms',delay,.2*k,delay-.2*k,ms,0,10,false]
 ]
 const rejected=[]
 for(const f of fields){
  const [name,,,,low,high,lo,hi,exclusive]=f
  const ok=low>=lo-1e-9&&(hi===null||(exclusive?high<hi-1e-9:high<=hi+1e-9))
  if(!ok)rejected.push(name)
  if(name==='总侧隙'&&face>=.002-1e-12)rejected.push('单面磨损')
  f.push(ok)
 }
 const v=16.756,g=9810,pitch=2*Math.PI/48+.0008,theta=.0385-Math.asin((w/2+shift)/10.25)
 const t=ms*.001+Math.sqrt(1.1*m/1e6/net)
 const s=v*t+.5*g*t*t
 const end=s+8.2*(pitch+2*(.0395-Math.asin(.225/11)))
 const need=Math.sqrt(.84*m/1e6/net)
 const window=2*theta*7.8/Math.sqrt(v*v+2*g*end)
 const margin=(window-need)*1000
 const capture=q=>(Math.sqrt(v*v+2*g*q)-v)/g
 let misses=0
 for(const r of [7.8,8.2]){
  for(let i=0;i<4096;i++){
   let caught=false
   for(let turn=0;turn<5;turn++){
    const mid=s+r*pitch*(turn+i/4096)
    const early=Math.max(t,capture(Math.max(0,mid-r*theta)))
    if(early+need<=capture(mid+r*theta)){caught=true;break}
   }
   if(!caught)misses++
  }
 }
 if(misses||margin<=0)rejected.push('入槽')
 const fall=shoulder(body)+end+.22+2.4
 const peak=9.81+1.45*((v/1000)**2+2*9.81*(end+.22)*.001)/(.002*2.10)
 const cord=(1.1*(body.wrist+.100)+.15)*peak
 const finger=.15*peak/.9
 if(!(fall<=10&&cord*2<=100&&finger<=5))rejected.push('载荷')
 const ok=rejected.length===0
 const edge=rejected.length===1&&rejected[0]==='尖端偏置'&&Math.abs(shift-.040)<1e-12
 return {ok,rejected,misses,margin,fall:ok?fall:null,boundary:edge?fall:null,skew,face,need:need*1000,window:window*1000,fields,
         result:[c,shift,w,m,net,ms],direct,derived,wear,k}
}
