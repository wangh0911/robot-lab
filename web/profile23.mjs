import b from "./sim23/balance.mjs";
import { B } from "./spec17.mjs";
import { armPoint } from "./spec15.mjs";
export const assist = (degrees) => 2.75 - (0.55 * degrees * Math.PI) / 180;
const [kg, x, y, z] = b.fixed;
export const chassis23 = {
  ...B,
  plateHull: new Float32Array(
    [
      [-210, -54],
      [93, -54],
      [210, -31],
      [210, 54],
      [-210, 54],
    ].flatMap(([z, y]) =>
      [-1, 1].flatMap((i) => [i * 0.0015, y * 0.001, z * 0.001]),
    ),
  ),
  crawl: true,
  hull: new Float32Array(
    [
      [-165, 65, 65],
      [105, 30, 30],
      [209, 71, 42],
    ].flatMap(([z, y, r]) =>
      [-1, 1].flatMap((sign) =>
        Array.from({ length: 48 }, (_, i) => [
          sign * 0.03,
          (y - r * Math.cos((i * Math.PI) / 24)) / 1000,
          (z + r * Math.sin((i * Math.PI) / 24)) / 1000,
        ]).flat(),
      ),
    ),
  ),
  wristSpeed: (Math.PI * 0.004 * 80) / 60,
  arm: b.arm[0] * 1000,
  armY: b.arm[2] / 1000,
  lever: b.arm[3] / 1000,
  fixed: kg,
  sy: (kg * y) / 1000,
  sz: (kg * z) / 1000,
  ratio: 3,
  eta: 0.86,
  mount: { x: 0.1365, y: 0.076, z: 0.025 },
  sidePlate: { w: 420, h: 108, t: 3 },
  front: 0.105,
  radius: 0.055,
  limit: 0.88,
  assist,
  slideFraction: b.wrist / b.arm[0],
  motor: {
    R: 12 / 7,
    K: (12 - (0.35 * 12) / 7) / ((122 * Math.PI) / 30),
    I0: 0.35,
    eta: 0.627,
    maxI: 1.95,
  },
};
export function transmission(angle = 0, slide = 0, grams = 250, mu = 0.45) {
  const d = chassis23,
    load = grams / 1000,
    g = 9.81;
  const gravity =
    g *
    (b.arm[0] *
      armPoint(angle, slide * d.slideFraction, d.lever, 0.382 - d.armY).z +
      load * armPoint(angle, slide).z);
  const spring = assist(angle),
    required =
      Math.max(Math.abs(1.5 * gravity - spring), Math.abs(gravity - spring)) /
      (d.ratio * d.eta);
  const clamp = (1.5 * load * g) / (2 * mu);
  return {
    gravity,
    spring,
    required,
    clamp,
    screw: (clamp * 2 * 0.002) / (2 * Math.PI * 0.35 * 0.8),
    drum: (1.5 * (load + b.wrist) * g * 0.004) / (2 * 0.7),
  };
}
export const profile23 = {
  id: "D23",
  oriented: true,
  label: "D23 软件冻结版",
  mass: kg + 2 * b.arm[0],
  halfWidth: 0.23,
  halfLength: 0.26,
  torque: (a, s, m) => transmission(a, s, m * 1000).required,
  limit: 0.88,
  wristSpeed: (Math.PI * 0.004 * 80) / 60,
  jawRate: (80 * 2) / (60 * 31),
  accel: 0.95,
};
