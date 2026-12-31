// CLI only. The legacy page exports 30000 positions, recomputing a maximum
// over the entire array at 50 Hz. Retain its exact logger and all entries,
// maintaining the window maximum with a monotone double-ended queue.
import {Motion} from '../../web/motion12.mjs'
const legacy=Motion.prototype.logRoom,states=new WeakMap(),size=30000
Motion.prototype.logRoom=function(r){
 let s=states.get(this)
 if(!s){
  if(this.rows.length)throw Error('expected a fresh Motion')
  s={entries:this.rows,head:0,tail:0,q:[],i:0,scratch:[]}
  states.set(this,s)
 }
 const a=s.entries
 // Let the legacy function append to a one-record scratch array and perform
 // exactly the original additions before the oldest term is subtracted.
 this.rows=s.scratch
 try{legacy.call(this,r)}finally{this.rows=a}
 const row=s.scratch.pop()
 const t=s.i++,x=row[7],q=s.q
 if(t>=size){
  const oldest=a[t%size]
  this.sum-=(oldest[7]/1000)**2
  if(s.head<s.tail&&q[s.head%size][0]<=t-size)s.head++
 }
 a[t%size]=row
 while(s.head<s.tail&&q[(s.tail-1)%size][1]<=x)s.tail--
 q[s.tail++%size]=[t,x]
 if(t>=size)this.peak=q[s.head%size][1]/1000
}
// No dashboard in batch mode. Chronological view for tests and CSV readers.
export function historyOf(m){
 const s=states.get(m)
 if(!s||s.i<=size)return m.rows.slice()
 const k=s.i%size
 return m.rows.slice(k).concat(m.rows.slice(0,k))
}
