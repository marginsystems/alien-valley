export const LIMITS = Object.freeze({
  hipFlexion: [-20, 130.4],
  hipAbduction: [-30, 45],
  hipTwist: [-45, 45],
  kneeFlexion: [0, 137.7],
  ankle: [-54.6, 30],
  toeExtension: [-10, 70],
  shoulderFlexion: [-60, 168.8],
  shoulderAbduction: [-10, 90],
  elbowFlexion: [0, 144.6],
  wristFlexion: [-70, 80],
  wristDeviation: [-20, 30],
  neckYaw: [-60, 60],
  spineYaw: [-45, 45],
});
export const RAD = Math.PI / 180;

export function limit(name: keyof typeof LIMITS, degrees: number, soft = 4): number {
  const [lo, hi] = LIMITS[name];
  if (degrees > hi - soft) return hi - soft * Math.exp((hi - soft - degrees) / soft);
  if (degrees < lo + soft && name !== 'kneeFlexion' && name !== 'elbowFlexion')
    return lo + soft * Math.exp((degrees - lo - soft) / soft);
  return Math.max(lo, degrees);
}
