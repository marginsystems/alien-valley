import * as T from 'three';
import type { CabinMood } from './cabin/index.ts';
import type { Warning } from './cabin/screens.ts';
import { mix, smooth } from './curve.ts';
import type { FallLight } from './fall/index.ts';
import { LYING } from './frame.ts';
import { BANG, IMPACT, type Beat } from './story.ts';

export interface ValleyLight {
  sunDirection: { value: T.Vector3 };
  sunColor: { value: T.Color };
  skyColor: { value: T.Color };
  groundColor: { value: T.Color };
  hazeColor: { value: T.Color };
  hazeDensity: { value: number };
}

export const WHITE = new T.Color(1.58, 1.59, 1.61);
const SPACE_SUN = 0.6;
const BEACON_TURN = 5.4;
const EYES_IN_THE_DARK = 2.4;

export function emptyMood(): CabinMood {
  return {
    day: 1,
    eyes: 1,
    emergency: 0.5,
    alarm: 0,
    alarmTurn: 0,
    screens: 1,
    doorLamp: 0,
    sky: new T.Color(0),
    outdoors: new T.Color(0),
    sun: new T.Color(0),
    sunWay: new T.Vector3(0, 1, 0),
    air: 0,
    open: 0,
    weight: new T.Vector3(),
    haze: new T.Color(0),
    hazeDensity: 0,
    screen: {
      high: 120,
      speed: 7600,
      heading: 0,
      pitch: 0,
      roll: 0,
      heat: 0,
      time: 0,
      noise: 0,
      power: 1,
      warnings: new Set(),
      blink: false,
      podWay: 0,
      podFar: Infinity,
      hatch: 'shut',
    },
  };
}

const TROUBLES: readonly (readonly [from: number, till: number, name: Warning])[] = [
  [10.5, 23, 'heat'],
  [BANG + 0.2, 99, 'engine'],
  [BANG + 0.7, 99, 'power'],
  [BANG + 1.1, 24, 'attitude'],
  [23.6, IMPACT, 'pod'],
  [24.7, IMPACT, 'crawler'],
  [26.6, IMPACT, 'terrain'],
  [IMPACT, 99, 'hull'],
];

export function troubles(time: number): ReadonlySet<Warning> {
  return new Set(TROUBLES.filter(([from, till]) => time >= from && time < till).map(([, , name]) => name));
}

const inverse = new T.Quaternion();
const level = new T.Vector3();

export function setBeat(mood: CabinMood, now: Beat, time: number, turn: T.Quaternion): void {
  mood.day = now.day;
  mood.emergency = now.emergency;
  mood.alarm = now.alarm;
  mood.alarmTurn = time * BEACON_TURN;
  mood.screens = now.screens;
  mood.doorLamp = now.doorLamp;
  level.set(0, -9.81 * now.weight, 0).applyQuaternion(inverse.copy(turn).invert());
  mood.weight.copy(level);
  mood.weight.z += now.drag * 9.81;
  const { screen } = mood;
  screen.high = now.high * 1000;
  screen.speed = now.speed;
  screen.heading = now.heading;
  screen.pitch = now.pitch;
  screen.roll = now.roll;
  screen.heat = now.heat;
  screen.time = time;
  screen.noise = now.noise;
  screen.power = now.screens;
  screen.warnings = troubles(time);
  screen.blink = Math.sin(time * 9) > -0.2;
}

const sunWay = new T.Vector3();

function aimSun(mood: CabinMood, sun: T.Vector3, turn: T.Quaternion): void {
  mood.sunWay.copy(sunWay.copy(sun).applyQuaternion(inverse.copy(turn).invert()).normalize());
}

export function flyingLight(mood: CabinMood, outside: FallLight, sun: T.Vector3, turn: T.Quaternion): void {
  aimSun(mood, sun, turn);
  mood.sky.copy(outside.glow).multiplyScalar(outside.flicker).add(outside.sky);
  mood.sun.copy(outside.sun).multiplyScalar(SPACE_SUN);
  mood.outdoors.copy(mood.sky);
  mood.air = 0.01;
  mood.eyes = 1;
  mood.open = 0;
  mood.haze.set(0);
  mood.hazeDensity = 0;
  mood.screen.hatch = 'shut';
  mood.screen.podWay = 0;
  mood.screen.podFar = Infinity;
}

export interface ValleyState {
  cloud: number;
  open: number;
  dust: number;
  turn?: T.Quaternion;
}

export function valleyLight(
  mood: CabinMood,
  valley: ValleyLight,
  { cloud, open, dust, turn = LYING }: ValleyState,
): void {
  const white = smooth(0, 1, cloud);
  aimSun(mood, valley.sunDirection.value, turn);
  mood.sky.copy(valley.skyColor.value).lerp(valley.groundColor.value, 0.45).lerp(WHITE, white);
  mood.outdoors.copy(valley.skyColor.value).lerp(valley.groundColor.value, 0.5);
  mood.eyes = mix(1, EYES_IN_THE_DARK, 1 - white);
  mood.sun.copy(valley.sunColor.value).multiplyScalar((1 - white) ** 2 / Math.PI);
  mood.haze.copy(valley.hazeColor.value);
  mood.hazeDensity = valley.hazeDensity.value;
  mood.air = mix(0.006, 0.045, dust);
  mood.open = open;
}
