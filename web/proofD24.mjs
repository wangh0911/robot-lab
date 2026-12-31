// Fixture-only fault injection. Passing PG alone is intentionally insufficient.
import {GuardD24} from './profileD24.mjs'
export const inputsD=Object.freeze({
  pgA:true,pgB:true,supplyA:true,supplyB:true,isolatedReturns:true,fourPoleProof:true,continuityProof:true,
  aPlus:10.5,aMinus:10.5,bPlus:10.8,bMinus:10.8,permanentUm:0
})
export const injectD=Object.freeze({
  '未坐实就伸腕':{seatForce:0},'阻尼丧失':{payout:0},'没有限力曲线':{forceCurve:false},
  '夹持不足':{forceGrip:5.2},'支点刚度低':{seatStiff:2400},'托垫压痕到限':{permanentUm:8},
  '转肩超速':{speed:.351},'阻尼器到复查点':{drumCycles:30000},'轴系过软':{torsion:1.31},
  '锁舌未及时退磁':{latchMs:9.71},'卸载预扭过大':{releasedNm:-.51},
  '诊断地跨接':{isolatedReturns:false},'A 负极线阻大':{aMinus:101.064},'B 正极断线':{bPlus:null},
  '两路 PG 高但缺回线监测':{continuityProof:false},'未留分极测量记录':{fourPoleProof:false},
  '单腕正常升降':{}
})
export class FixtureD extends GuardD24{
  constructor(){super();Object.assign(this.io,inputsD)}
  safe(){
    const err=super.safe()
    if(err)return err
    const q=this.io
    for(const k of ['pgA','pgB','supplyA','supplyB','isolatedReturns','fourPoleProof','continuityProof'])
      if(q[k]!==true)return '回线或隔离凭据无效'
    for(const [k,t]of [['aPlus',12.064],['aMinus',12.064],['bPlus',12.421],['bMinus',12.421]]){
      if(!Number.isFinite(q[k])||q[k]<=0||q[k]>t)return '回路线阻超界或无读数'
    }
    if(!Number.isFinite(q.permanentUm)||q.permanentUm<0||q.permanentUm>=8)return '托垫压痕到限或读数无效'
    return ''
  }
}
