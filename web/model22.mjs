import * as T from "./vendor/three.module.min.js";
import cad from "./sim22/cad.mjs";
const V = new T.Matrix4();
function spin(m, a, y) {
  return m
    .premultiply(V.makeTranslation(0, -y, 0))
    .premultiply(V.makeRotationX((-a * Math.PI) / 180))
    .premultiply(V.makeTranslation(0, y, 0));
}
export function transform(m, e, angle, stroke, width, pan, tilt) {
  m.set(...e.mat, 0, 0, 0, 1);
  const j = e.joint;
  if (j === "head" || j === "yaw") {
    if (j === "head") spin(m, tilt, 535);
    m.premultiply(V.makeRotationY((pan * Math.PI) / 180));
  } else if (j !== "fixed") {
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
export function make22(scene) {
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
  const meshes = cad.instances.map((e) => {
    const m = parts[e.id].clone();
    m.matrixAutoUpdate = false;
    root.add(m);
    return m;
  });
  return {
    root,
    pose(r) {
      root.position.set(
        r.truth.x,
        r.physics.base.translation().y - 0.15,
        -r.truth.y,
      );
      root.rotation.y = Math.PI / 2 + r.truth.a;
      cad.instances.forEach((e, i) => {
        const m = meshes[i],
          a = r.arms[e.side === -1 ? 1 : 0];
        transform(
          m.matrix,
          e,
          a.angle,
          1000 * a.slide,
          66 + 62 * a.gap,
          r.pan,
          r.tilt,
        );
        if (["T01", "T02", "T03"].includes(e.id))
          m.matrix.multiply(
            V.makeRotationZ(
              (-r.physics.roll[e.mat[3] > 0 ? 0 : 1] * 65) /
                (cad.parts[e.id].size[0] / 2),
            ),
          );
        m.matrixWorldNeedsUpdate = true;
      });
    },
  };
}
