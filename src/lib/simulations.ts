// 工艺参数小模拟：用简化模型演示「改一个参数，结果怎么变」。
// 数值是量级示意，不替代工艺文件；界面上必须标注这一点。
export interface SimulationOutput {
  depthNm: number;
  depthBand: [number, number];
  concentration: number;
  channeling: boolean;
  note: string;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// 硼注入硅的近似射程：能量越高打得越深；倾角小于 3° 时按沟道效应放大
export function implantProfile(energyKev: number, dose: number, tiltDeg: number): SimulationOutput {
  const energy = clamp(energyKev, 1, 200);
  const tilt = clamp(tiltDeg, 0, 10);
  const base = 12 * Math.pow(energy, 0.62);
  const channeling = tilt < 3;
  const depthNm = Math.round(base * (channeling ? 2.4 : 1));
  const concentration = dose / Math.max(depthNm, 1);
  return {
    depthNm,
    depthBand: [Math.round(depthNm * 0.85), Math.round(depthNm * 1.15)],
    concentration,
    channeling,
    note: channeling
      ? '倾角太小，离子沿通道钻得更深，结深不可控'
      : '倾角把通道堵住，结深随能量单调变化',
  };
}

// 保护膜：涂布量决定胶多不多，熟化时间决定交联够不够；过交联会变脆、剥离力回落
export function adhesivePeel(coatingGm2: number, cureMinutes: number) {
  const coating = clamp(coatingGm2, 5, 60);
  const cure = clamp(cureMinutes, 30, 240);
  const coatFactor = 0.55 + coating / 45;
  const ratio = cure / 120;
  const cureFactor = ratio <= 1 ? 0.45 + 0.55 * ratio : Math.max(0.4, 1 - (ratio - 1) * 0.55);
  const peelN = Math.round(1.1 * coatFactor * cureFactor * 100) / 100;
  const status =
    ratio > 1.5
      ? '过交联：胶层偏脆，剥离力回落'
      : ratio < 0.75
        ? '欠交联：易残胶、剥离力不足'
        : '接近平台区';
  return {
    peelN,
    peelBand: [Math.round(peelN * 0.9 * 100) / 100, Math.round(peelN * 1.1 * 100) / 100],
    status,
    note: status,
  };
}

export const simulations = {
  'implant-profile': {
    title: '能量与剂量怎么改变结深',
    note: '示意模型：只反映趋势，真实结深以工艺标定为准',
    controls: [
      { key: 'energy', label: '注入能量', unit: 'keV', min: 1, max: 200, step: 1, initial: 40 },
      { key: 'dose', label: '注入剂量', unit: '×10¹⁴/cm²', min: 1, max: 100, step: 1, initial: 20 },
      { key: 'tilt', label: '倾角', unit: '°', min: 0, max: 10, step: 1, initial: 7 },
    ],
  },
  'adhesive-peel': {
    title: '涂布量与熟化时间怎么决定剥离力',
    note: '示意模型：只反映趋势，真实剥离力以实测曲线为准',
    controls: [
      { key: 'coating', label: '涂布量', unit: 'g/m²', min: 5, max: 60, step: 1, initial: 25 },
      { key: 'cure', label: '熟化时间', unit: 'min', min: 30, max: 240, step: 5, initial: 120 },
    ],
  },
} as const;

export type SimulationModel = keyof typeof simulations;
