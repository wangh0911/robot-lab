// Dimensions (metres) of the movable stock. Box long axis is world X when placed.
export const cargo = {
  ...Object.fromEntries(
    Object.entries({ 红: 0xe74039, 蓝: 0x1974ee, 绿: 0x0ba96e, 黄: 0xffb500 }).map(([key, hex]) => [
      key,
      { name: key + '色方块', hex, w: 0.068, h: 0.068, d: 0.068, mass: 0.08 },
    ]),
  ),
  杯: { name: '杯子', hex: 0xe74039, w: 0.076, h: 0.116, d: 0.076, mass: 0.075, round: true },
  盒: { name: '盒子', hex: 0x1974ee, w: 0.104, h: 0.048, d: 0.068, mass: 0.09 },
}
export const nameOf = (key) => cargo[key]?.name || key + '号点'
