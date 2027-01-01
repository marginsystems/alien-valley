import { smoothstep } from './math.ts';

export type LightColour = readonly [red: number, green: number, blue: number];

export const SCAN_BLUE: LightColour = [0.03, 0.56, 1];
export const SCAN_LINE: LightColour = [0.74, 0.97, 1];
export const ALARM_RED: LightColour = [1, 0.16, 0.06];
export const ALARM_LINE: LightColour = [1, 0.66, 0.46];

export const glslColour = (colour: LightColour): string => `vec3(${colour.map((part) => part.toFixed(4)).join(', ')})`;

const CALM_BELOW = 0.5;
const PALE: LightColour = [1, 0.92, 0.84];

const blend = (from: LightColour, to: LightColour, share: number): LightColour => [
  from[0] + (to[0] - from[0]) * share,
  from[1] + (to[1] - from[1]) * share,
  from[2] + (to[2] - from[2]) * share,
];

export const turnOfLight = (calm: LightColour, alarm: LightColour, level: number): LightColour => {
  const share = smoothstep(CALM_BELOW, 1, level);
  return share < 0.5 ? blend(calm, PALE, share * 2) : blend(PALE, alarm, share * 2 - 1);
};

export const glslTurnOfLight = /* glsl */ `
vec3 turnOfLight(vec3 calm, vec3 alarm, float level) {
  float share = smoothstep(${CALM_BELOW.toFixed(2)}, 1., level);
  vec3 pale = ${glslColour(PALE)};
  return share < .5 ? mix(calm, pale, share * 2.) : mix(pale, alarm, share * 2. - 1.);
}
`;
