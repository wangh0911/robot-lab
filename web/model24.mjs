import * as T from "./vendor/three.module.min.js";
import {buildCartridge} from './cartridge24.mjs'
import base24 from "./sim24/cad.mjs";
const V = new T.Matrix4();
function spin(m, a, y, z=0) {
  return m
    .premultiply(V.makeTranslation(0, -y, -z))
    .premultiply(V.makeRotationX((-a * Math.PI) / 180))
    .premultiply(V.makeTranslation(0, y, z));
}
export function transform(m, e, angle, stroke, width, pan, tilt) {
  m.set(...e.mat, 0, 0, 0, 1);
  const j = e.joint;
  if (['B04','B05','B07','BRV','K04','K05'].includes(e.id))spin(m,-angle*64/18,349.2)
  if (['S05','S07','S11','S13','S19','K06'].includes(e.id)) {
    const x=Math.sign(e.mat[3])*173
    m.premultiply(V.makeTranslation(-x,0,31.2))
      .premultiply(V.makeRotationY(60*angle*Math.PI/180))
      .premultiply(V.makeTranslation(x,0,-31.2))
  }
  if (j === "head" || j === "yaw") {
    if (j === "head") spin(m, tilt, 535);
    m.premultiply(V.makeRotationY((pan * Math.PI) / 180));
  } else if (j !== "fixed") {
    if (stroke>0 && ["W32","W33","W37","W41","D01","D08","D11","W34","LC1","LC2","LC3","LC4"].includes(e.id)){
      spin(m,stroke*180/(8*Math.PI),378,Math.sqrt(288**2-84**2)+8)
    }
    if(e.id==="D02")spin(m,-.8*stroke*180/(8*Math.PI),378,Math.sqrt(288**2-84**2)+8+(e.centre??14.19))
    if(e.id==="W38"&&stroke>0)m.premultiply(V.makeTranslation(0,0,1.1))
    const x = j.startsWith("finger")
      ? (Number(j.slice(6)) * (width - 128)) / 2
      : 0;
    const y = j.startsWith("stage")
      ? (-stroke * Number(j.at(-1))) / 3
      : j === "hand" || j.startsWith("finger")
        ? -stroke
        : 0;
    m.premultiply(V.makeTranslation(x, y, 0));
    spin(m, angle, 382);
  }
  return m;
}
export function make24(scene,upgrade) {
  const cad=upgrade?{instances:upgrade.instances,parts:{...base24.parts,...upgrade.parts}}:base24;
  const root = new T.Group();
  root.scale.setScalar(0.001);
  scene.add(root);
  const parts = Object.fromEntries(
    Object.entries(cad.parts).map(([k, p]) => {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(p.pos, 3));
      g.setIndex(p.idx);
      g.computeVertexNormals();
      return [
        k,
        new T.Mesh(
          g,
          new T.MeshStandardMaterial({
            color: "#" + p.color,
            side: T.DoubleSide,
          }),
        ),
      ];
    }),
  );
  const cartridges=new Map();
  const meshes = cad.instances.map((e) => {
    let m;
    if(e.id==='W35'){
      const c=buildCartridge();cartridges.set(e.tag,c)
      m=new T.Group();m.add(c.root);c.root.position.z=-9;
    }else m=e.id==='W38'?new T.Group():parts[e.geo||e.id].clone();
    m.matrixAutoUpdate = false;
    root.add(m);
    return m;
  });
  return {
    root,
    isolate(part,mode,focus) {
      const group = [
        null,
        /^(T|K07|P03|P01|P08|P12)/,
        /^(B|S|K0[1-68]|P04)/,
        /^(E0[2346789]|E10|P05)/,
        /^(W|G|A03)/,
        /^(W3|W4)/,
        /^(G)/,
        /^(B|S|K0[1-68])/,
        /^(S0[4567]|S1[01389]|S2|K0[268])/,
        /^(E0[789])/,
        null,
        /^(H|P13)/,
        mode>=2?/^(B0[12]|E10)$/:focus==='port'?/^$/:focus==='J13'?/^(H09|H10|H11|E02)$/:/^(E0[1234678]|E10|H0[59]|H11|T07|B0[12]|C05|S08)$/,

      ][part];
      cad.instances.forEach((e, i) => {
        if(upgrade&&part===13){
          const k=e.id,pos=e.mat[3]>0
          if(mode>=10){
            const use=!e.study?!e.trialChanged&&k!=='HL3':e.study==='P3'
            meshes[i].visible=use&&(mode===11||e.side===1&&/^G/.test(k))
            return
          }
          if(e.study||mode>6){
            meshes[i].visible=mode===7&&e.study==='J'&&/^(W3[14]|LJ|D0[18])/.test(k)||
             mode===8&&e.study==='P2'||mode===9&&e.study==='P2'&&/^(D0[128]|D11|W34|LC[1-5]|LJ)/.test(k)
            return
          }
          if(k==='HL3'){meshes[i].visible=mode===6;return}
          meshes[i].visible=mode===0||
            (mode===1&&pos&&/^(S|K0[1-68]|B|R|P09)/.test(k))||
            (mode===2&&pos&&(/^(RS|S0[1-4]|A02|P09|RB|RC|RW|K03)/.test(k)||k==='A01'&&e.mat[3]<220))||
            (mode===3&&pos&&/^(W3|W4|D)/.test(k))||
            (mode===4&&pos&&/^(D0[124-8]|D11|W3[12347]|W41)$/.test(k))||
            (mode===5&&/^H(0[2-8]|L)/.test(k))||(mode===6&&/^(HL1|H04)$/.test(k))
          return
        }
        meshes[i].visible = (!group || group.test(e.id)) && (!(part>=5&&part<=8) || e.mat[3]>0);
      });
    },
    pose(r) {
      root.position.set(
        r.truth.x,
        r.physics.base.translation().y - 0.15,
        -r.truth.y,
      );
      root.rotation.y = Math.PI / 2 + r.truth.a;
      cad.instances.forEach((e, i) => {
        const m = meshes[i],
          a = r.arms[(e.side || Math.sign(e.mat[3])) < 0 ? 1 : 0];
        transform(
          m.matrix,
          e,
          a.angle,
          1000 * a.slide,
          66 + 62 * a.gap,
          r.pan,
          r.tilt,
        );
        if(e.id==='W35'){
          const active=r.armGuard?.stages?.[e.side<0?1:0];
          const phi=1000*a.slide/8, pitch=Math.PI/24;
          const off=Math.abs(phi-pitch*Math.round(phi/pitch));
          const opening=active==null?(a.slide>0?1.1:0):([5,7].includes(active)?1.1:off>.012?.61:0)
          cartridges.get(e.tag).pose(opening)
        }
        if (e.id === "W36") {
          // Deployed tether on centreline. Upper end fixed in stage zero.
          const stroke=1000*a.slide;
          m.matrix.multiply(V.makeTranslation(0,0,stroke/2))
          m.matrix.multiply(V.makeScale(1,1,1+stroke/111))
        }
        const travel=r.physics.roll[e.mat[3]>0?0:1]*65
        if (['T01','T04','T11','T12','T13','K07'].includes(e.id))
          spin(m.matrix,-travel/(74*5/(2*Math.PI))*180/Math.PI,65,-165)
        if (['T02','T03'].includes(e.id))
          spin(m.matrix,-travel/(cad.parts[e.id].size[0]/2)*180/Math.PI,e.mat[7],e.mat[11])
        if(r.explode){
          const outward=Math.sign(e.mat[3])||e.side||1, id=e.id[0]
          if(e.study==='J'||e.study==='P2'){
            const sep={W31:0,LJ1:-10,LJ2:8,W34:0,D08:0,D01:54,D02:54,D03:54,D04:54,D09:54,D10:54,D11:0,
              D05:5,D06:54,LC1:20,LC2:7,LC3:69,LC4:79,LC5:39,LC6:39,LC7:54}
            m.matrix.premultiply(V.makeTranslation(r.explode*(sep[e.id]||0),0,0))
            m.matrixWorldNeedsUpdate=true
            return
          }
          if(upgrade&&(e.id.startsWith('D')||/^L[JC]/.test(e.id))){
            m.matrix.premultiply(V.makeTranslation(r.explode*outward*(132+(/D0[23]|D10/.test(e.id)?13:5)),0,r.explode*82))
            m.matrixWorldNeedsUpdate=true
            return
          }
          const dz=['W','G'].includes(id)?82:0
          const dy=id==='H'?120:id==='E'?53:id==='T'?-65:0
          const offset=id==='K'||id==='S'||id==='B'||id==='R'?57:id==='T'?115:['A','W','G'].includes(id)?132:0
          m.matrix.premultiply(V.makeTranslation(r.explode*outward*offset,r.explode*dy,r.explode*dz))
        }
        m.matrixWorldNeedsUpdate = true;
      });
    },
  };
}
