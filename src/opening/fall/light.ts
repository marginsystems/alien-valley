import { clamp, lerp, seeded, smooth } from '../../animal/random.ts';
import { RADIUS } from './shaders/common.ts';

export type Rgb = [number, number, number];

export interface LightState {
  high: number;
  heat: number;
  cloud: number;
  sun: { y: number };
}

export interface PlainLight {
  sky: Rgb;
  sun: Rgb;
  glow: Rgb;
  flicker: number;
}

interface Brightness {
  high: number;
  sky: Rgb;
}

const VALLEY_SUN: Rgb = [3.08, 2.93, 2.74];
export const SUNLIGHT = VALLEY_SUN.map((v) => v * Math.PI) as Rgb;

const BLUE_DEEP = 8;
const DUST_DEEP = 2.6;
const BLUE: Rgb = [0.028768, 0.06696, 0.164176];
const DUST: Rgb = [0.0286, 0.032032, 0.03861];

const OUTSIDE: Brightness[] = [
  { high: 8, sky: [0.435, 0.435, 0.455] },
  { high: 12, sky: [0.44, 0.422, 0.43] },
  { high: 20, sky: [0.41, 0.385, 0.392] },
  { high: 30, sky: [0.335, 0.305, 0.32] },
  { high: 45, sky: [0.375, 0.34, 0.34] },
  { high: 60, sky: [0.357, 0.282, 0.274] },
  { high: 80, sky: [0.342, 0.267, 0.258] },
  { high: 120, sky: [0.328, 0.258, 0.247] },
];
const CALIBRATED_SUN = 0.327;
const IN_CLOUD: Rgb = [1, 1.008, 1.022];
const BURNING: Rgb = [1.35, 0.45, 0.135];
const BURNING_RISE: Rgb = [2.6, 2.9, 1.7];
const DIMMED_BY_FIRE: Rgb = [0.46, 1, 2.15];

export function lens(sunUp: number): number {
  return Math.pow(0.33 / Math.max(sunUp, 0.15), 0.35);
}

const dice = seeded(77);
const rolls = Array.from({ length: 256 }, () => dice.next() * 2 - 1);

function wave(t: number): number {
  const i = Math.floor(t);
  const f = t - i;
  return lerp(rolls[i & 255], rolls[(i + 1) & 255], f * f * (3 - 2 * f));
}

export function flicker(time: number): number {
  return 1 + 0.17 * wave(time * 7.3) + 0.11 * wave(time * 17.7 + 40) + 0.1 * wave(time * 2.1 + 90);
}

function slant(up: number, deep: number): number {
  const c = Math.sqrt((Math.PI * 0.5 * RADIUS) / deep);
  return c / ((c - 1) * Math.max(up, 0.02) + 1);
}

export function sunThroughAir(high: number, up: number): Rgb {
  const blue = Math.exp(-high / BLUE_DEEP) * slant(up, BLUE_DEEP);
  const dust = Math.exp(-high / DUST_DEEP) * slant(up, DUST_DEEP);
  return BLUE.map((v, i) => Math.exp(-v * blue - DUST[i] * dust)) as Rgb;
}

export function plainLight(): PlainLight {
  return { sky: [0, 0, 0], sun: [0, 0, 0], glow: [0, 0, 0], flicker: 1 };
}

function skyBrightness(high: number, channel: number): number {
  let i = 0;
  while (i < OUTSIDE.length - 2 && high > OUTSIDE[i + 1].high) i++;
  const below = OUTSIDE[i];
  const above = OUTSIDE[i + 1];
  return lerp(below.sky[channel], above.sky[channel], clamp((high - below.high) / (above.high - below.high), 0, 1));
}

export function lightOf(state: LightState, flick: number, out: PlainLight): PlainLight {
  const high = clamp(state.high, OUTSIDE[0].high, 120);
  const heat = clamp(state.heat, 0, 1);
  const cloud = clamp(state.cloud, 0, 1);
  const up = clamp(state.sun.y, 0.05, 1);
  const white = smooth(0.08, 0.42, cloud);
  const whiteness = 1.44 + 0.18 * cloud;
  const air = sunThroughAir(high, up);
  const day = ((up / CALIBRATED_SUN) ** 0.62 * lens(up)) / lens(CALIBRATED_SUN);
  const fire = 1 + (flick ** 1.4 - 1) * smooth(0, 0.2, heat);
  const sunShare = (1 - 0.55 * heat) * (1 - white);
  for (let i = 0; i < 3; i++) {
    const outside = skyBrightness(high, i) * day * (1 - heat) ** DIMMED_BY_FIRE[i];
    out.sky[i] = lerp(outside, whiteness * IN_CLOUD[i], white);
    out.sun[i] = VALLEY_SUN[i] * air[i] * sunShare;
    out.glow[i] = BURNING[i] * heat ** BURNING_RISE[i];
  }
  out.flicker = fire;
  return out;
}
