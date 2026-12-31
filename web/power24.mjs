// Digital twin of the external hardwired permit chain. No GPIO, relay or serial I/O.
// A real safety chain needs independent feedback, hardware latching and an independent test.
export const relays = ['K0','K1','Kp']
const flags={off:'未上电',charge:'预充',join:'主回路闭合',proof:'断开预充',run:'允许驱动',lock:'锁停'}
export class Power24 {
  constructor(){this.stage='off';this.t=0;this.err='';this.good=0;this.edge=true;this.lastReset=true}
  get state(){return flags[this.stage]}
  get command(){
    const on=['charge','join','proof','run'].includes(this.stage)
    return {K0:on,K1:['join','proof','run'].includes(this.stage),
      Kp:['charge','join'].includes(this.stage),enable:this.stage==='run'}
  }
  change(stage,reason=''){this.stage=stage;this.t=0;this.err=reason;this.good=0;return this.command}
  lock(reason){return this.change('lock',reason)}
  step(io,dt){
    if (!io || typeof io!=='object') io={}
    // Held switches, missing samples and keys pressed at boot cannot authorize a restart.
    const edge=io.arm===true&&!this.edge, reset=io.reset===true&&!this.lastReset
    this.edge=io.arm!==false
    this.lastReset=io.reset!==false
    const closed=relays.every(k=>io[k]===false)
    const ok=Number.isFinite(dt)&&dt>0&&dt<=.005&&typeof io.arm==='boolean'&&typeof io.reset==='boolean'&&typeof io.disconnected==='boolean'
      &&[io.star,io.independent,io.pack,io.temp,io.Ia,io.Ib].every(Number.isFinite)
      &&relays.every(k=>typeof io[k]==='boolean')&&typeof io.cmdA==='boolean'&&typeof io.cmdB==='boolean'
    const hard=io.stopA===true&&io.stopB===true&&io.coldA===true&&io.coldB===true&&io.chain===true
    if(this.stage==='lock'){
      if(reset&&!this.edge&&ok&&closed&&hard&&io.disconnected===true
        &&!io.cmdA&&!io.cmdB&&Math.abs(io.Ia)<=.5&&Math.abs(io.Ib)<=.5&&Math.abs(io.star-io.independent)<=.15
        &&io.star>=0&&io.independent>=0&&Math.max(io.star,io.independent)<1&&io.temp<55) {
        return this.change('off')
      }
      return this.command
    }
    if(!ok)return this.lock('采样或反馈异常')
    if(io.reset&&this.stage!=='off')return this.lock('运行中复位请求')
    if(!hard||io.temp>=70)return this.lock('急停、温控或许可断开')
    if(Math.min(io.star,io.independent)<-.05||Math.abs(io.star-io.independent)>.15)return this.lock('双路采样不符')
    if(Math.max(io.star,io.independent)>=14.8)return this.lock('母线过压')
    if((!io.cmdA&&Math.abs(io.Ia)>.5)||(!io.cmdB&&Math.abs(io.Ib)>.5))return this.lock('泄放管非指令导通')
    if((io.cmdA&&io.Ia<.4)||(io.cmdB&&io.Ib<.4))return this.lock('泄放命令无电流')
    if(this.stage==='off'){
      if(!closed)return this.lock('断态触点粘连')
      if(!edge||io.reset!==false)return this.command
      if(Math.max(io.star,io.independent)>=1||io.disconnected!==false)return this.lock('残压或隔离未复核')
    }
    if(io.disconnected!==false||io.pack<9.6||io.pack>12.7)return this.lock('电池或隔离异常')
    if(io.pgA!==true||io.pgB!==true||io.fuseA!==true||io.fuseB!==true)return this.lock('泄放支路未就绪')
    if(this.stage==='off')return this.change('charge')
    this.t+=dt
    const del=Math.max(Math.abs(io.pack-io.star),Math.abs(io.pack-io.independent))
    if(this.stage==='charge'){
      if(io.K1)return this.lock('主触点提前导通')
      if(this.t>.50)return this.lock('预充超时')
      if(this.t>.055&&(!io.K0||!io.Kp))return this.lock('预充回路拒动')
      this.good=io.K0&&io.Kp&&del<=.35?this.good+dt:0
      if(this.good>=.020&&this.t>=.080)return this.change('join')
    }else if(this.stage==='join'){
      if(!io.K0||!io.Kp||del>.40)return this.lock('主回路压差异常')
      if(io.K1)return this.change('proof')
      if(this.t>.055)return this.lock('K1拒动')
    }else if(this.stage==='proof'){
      if(!io.K0||!io.K1||del>.4)return this.lock('接管失败')
      if(this.t>.055&&io.Kp)return this.lock('Kp粘连')
      if(this.t>.025&&!io.Kp){
        if(Math.min(io.star,io.independent)<9.6)return this.lock('接管时欠压')
        return this.change('run')
      }
    }else if(!io.K0||!io.K1||io.Kp||Math.min(io.star,io.independent)<9.6)return this.lock('运行回读或欠压异常')
    return this.command
  }
}
