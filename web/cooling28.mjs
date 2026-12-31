// Air network in SI. Fan shut-off pressure & losses are study inputs, not a supplier curve.
export function cooling({ambient=25,watts=14.5,block=0,fan=true,duct=true}={}){
 const u={ambient,watts,block,fan,duct,air:ambient,hot:ambient,lossTime:0,time:0,alarm:'',energy:0}
 u.advance=dt=>{
  if(![dt,u.air,u.ambient,u.watts,u.hot,u.block].every(Number.isFinite)||dt<=0||dt>2||u.block<0||u.block>1||u.watts<0){
   u.alarm='热模型输入异常';return u
  }
  const duty=u.fan?Math.min(1,Math.max(.48,.48+(u.hot-37)*.045)):0
  const aperture=Math.max(1e-9,.001056*(1-u.block))
  const R=1.18/2*(3/.00315**2+(u.duct?5.4:9)/aperture**2+2/.00181**2)
  const flow=duty*Math.sqrt(35/(R+35/(13.7*.000471947)**2))
  const fresh=flow*(u.duct?.89:.63)
  const fanW=2.6*duty**3
  const thermal=.28+1/(1/(Math.max(fresh,1e-12)*1185)+.14)
  u.time+=dt;u.power=fanW;u.energy+=dt*fanW/3600;u.cfm=fresh/.000471947;u.duty=duty
  u.air+=dt*(u.watts+fanW-thermal*(u.air-u.ambient))/450
  u.hot+=dt*(u.air+.28*u.watts-u.hot)/95
  u.lossTime=u.cfm<1.05?u.lossTime+dt:0
  if(!u.alarm){
   if(!u.fan)u.alarm='风扇失速'
   else if(u.lossTime>=5)u.alarm='有效风量低'
   else if(u.hot>=56)u.alarm='热点超温'
  }
  return u
 }
 return u.advance(.02)
}
