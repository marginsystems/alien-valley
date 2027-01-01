import * as T from 'three';
import { LOOSE } from './model.ts';
import { CEILING, FLOOR } from './plan.ts';
import type { Point3 } from '../world/types.ts';
import type { MeshOf } from './build.ts';
import type { Paint } from './paint.ts';
import type { Packed } from './shape.ts';

export interface LooseOptions {
  bins: Record<string, Packed>;
  mesh: MeshOf;
  paint: Paint;
  hull: T.Group;
}

const STEP = 1 / 120;
function pendulum(long: number, calm: number): Pendulum {
  const a = { x: 0, z: 0, vx: 0, vz: 0 },
    w = 9.81 / long;
  return {
    a,
    push(x, z) {
      a.vx += x / long;
      a.vz += z / long;
    },
    step(ax, az) {
      a.vx += (-w * Math.sin(a.x) - calm * a.vx + az / long) * STEP;
      a.vz += (-w * Math.sin(a.z) - calm * a.vz - ax / long) * STEP;
      a.x += a.vx * STEP;
      a.z += a.vz * STEP;
      for (const k of ['x', 'z'] as const)
        if (Math.abs(a[k]) > 0.55) {
          a[k] = 0.55 * Math.sign(a[k]);
          a[('v' + k) as 'vx' | 'vz'] *= -0.2;
        }
    },
  };
}
export interface Pendulum {
  a: { x: number; z: number; vx: number; vz: number };
  push(x: number, z: number): void;
  step(ax: number, az: number): void;
}

export interface LooseThing {
  m: T.Mesh;
  at: Point3 & { long: number };
  swing: Pendulum;
  turn: number;
}

export interface LooseNow {
  storm: number;
  within: number;
  tall?: number;
}

export interface Loose {
  items: LooseThing[];
  events: { of: number; level: number }[];
  kick(k: number): void;
  update(dt: number, now: LooseNow): void;
  dispose(): void;
}

export function createLoose({ bins, mesh, paint, hull }: LooseOptions): Loose {
  const U = paint.uniforms,
    items = (
      [
        ['bulb', LOOSE.bulb, 1.1],
        ['tag', LOOSE.tag, 0.8],
        ['strap', LOOSE.strap[0], 1.6],
        ['strap', LOOSE.strap[1], 1.7],
        ['bulb', LOOSE.bulb2, 1.2],
      ] as const
    ).map(([n, at, calm], i) => {
      const m = mesh(bins[n], paint.material);
      m.position.set(at.x, at.y, at.z);
      m.rotation.order = 'ZXY';
      m.castShadow = false;
      if (i === 3) m.rotation.y = 0.5;
      hull.add(m);
      return { m, at, swing: pendulum(at.long * (1 + 0.13 * i), calm), turn: 0 };
    });
  const events: Loose['events'] = [];
  let rest = 0,
    now = 0,
    quiet = 0,
    seed = 6271;
  const luck = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    bulbs = [items[0], items[4]];

  const n = 460,
    born = new Float32Array(n * 3),
    luckOf = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const k = i % 5,
      t = luck() * 2 - 1;
    born.set(
      k === 0
        ? [t * 1.12, CEILING - 0.01, -1.0]
        : k === 1
          ? [t * 1.12, CEILING - 0.01, 1.02]
          : k === 2
            ? [1.13, CEILING - 0.01, t]
            : k === 3
              ? [-0.75 + 0.02 * t, CEILING - 0.14, t * 0.85]
              : [t * 0.52, 2.75, 1.21],
      i * 3,
    );
    luckOf.set([luck(), luck(), luck(), luck()], i * 4);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(born, 3));
  g.setAttribute('luck', new T.BufferAttribute(luckOf, 4));
  const fall = {
    uNow: { value: 0 },
    uMuch: { value: 0 },
    uScale: { value: 700 },
    uLampIn: U.uLampIn,
    groundColor: U.groundColor,
    skyColor: U.skyColor,
  };
  const dust = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: fall,
      transparent: true,
      depthWrite: false,
      vertexShader: `
    attribute vec4 luck; uniform float uNow, uMuch, uScale; varying float vA, vSoft;
    void main() { vSoft = step(.80, luck.z); // every fifth is a small cloud, the rest are grains
      float spot = floor(position.x * 3.) + floor(position.z * 3.) * 7., beat = .5 + .5 * sin(uNow * (.5 + .3 * fract(spot * .37)) + spot * 2.4), life = 1.5 + luck.x * 1.6, t = fract(uNow / life + luck.y), s = t * life, reach = mix(min(4.4 * s * s * .5, .9 * s * (.8 + .5 * luck.z)), .26 * s, vSoft); // grains reach their speed soon
      vec3 p = position; p.y -= reach; p.xz += (vec2(luck.z, luck.w) - .5) * (.04 + .22 * t) * (1. + vSoft) + .03 * vec2(sin(s * 3. + luck.w * 6.), cos(s * 2.6 + luck.z * 6.)) * t;
      vA = smoothstep(.0, .06, t) * smoothstep(1., .55, t) * smoothstep(.25, .85, beat * uMuch * 1.3) * mix(.45 + .55 * luck.w, .10, vSoft); if (p.y < ${FLOOR.toFixed(2)}) vA = 0.;
      vec4 e = viewMatrix * modelMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; gl_PointSize = clamp(mix(.0032 + .0052 * luck.z * luck.z, .05 + .12 * t, vSoft) * uScale / max(-e.z, .25), 1.2, 160.); if (vSoft > .5) vA *= smoothstep(.3, .8, -e.z);
    }`,
      fragmentShader: `uniform vec3 uLampIn, groundColor, skyColor; varying float vA, vSoft;
    void main() { float r = length(gl_PointCoord - .5) * 2., a = vA * mix(smoothstep(1., .3, r) * .8, pow(max(0., 1. - r), 1.5), vSoft); if (a < .004) discard; gl_FragColor = vec4(vec3(.42, .29, .18) * (uLampIn * .018 + groundColor * .28 + skyColor * .12), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  dust.frustumCulled = false;
  dust.renderOrder = 4;
  dust.visible = false;
  hull.add(dust);
  return {
    items,
    events,
    kick(k) {
      for (const i of items) i.swing.push((luck() - 0.5) * k, -0.6 * k);
    },
    update(dt, { storm, within, tall = 720 }) {
      now += dt;
      rest = Math.min(rest + dt, 0.1);
      const g2 = storm * storm * 0.5;
      while (rest >= STEP) {
        rest -= STEP;
        const t = now - rest;
        for (const [i, o] of items.entries())
          o.swing.step(
            g2 *
              (1.5 * Math.sin(t * 4.1 + i) * Math.sin(t * 1.13) +
                0.9 * Math.sin(t * 7.3 + i * 2) * Math.sin(t * 0.71 + 1)),
            g2 *
              (1.2 * Math.sin(t * 3.7 + i * 1.4) * Math.sin(t * 0.93 + 2) +
                0.8 * Math.sin(t * 6.1) * Math.sin(t * 1.31)),
          );
      }
      quiet -= dt;
      for (const [i, o] of items.entries()) {
        const s = Math.sign(o.swing.a.x),
          v = Math.hypot(o.swing.a.vx, o.swing.a.vz);
        if (i > 0 && i < 4 && s !== o.turn && v > 0.35 && quiet <= 0) {
          events.push({ of: i, level: Math.min(1, v / 2) });
          quiet = 0.16;
        }
        o.turn = s;
      }
      for (const o of items) {
        o.m.rotation.x = o.swing.a.x;
        o.m.rotation.z = o.swing.a.z;
      }
      for (const [i, b] of bulbs.entries())
        U.uBulb.value[i]
          .set(0, -b.at.long + 0.02, 0)
          .applyEuler(b.m.rotation)
          .add(b.m.position);
      fall.uNow.value = now % 3600;
      fall.uMuch.value += (storm * within - fall.uMuch.value) * (1 - Math.exp(-dt * 1.4));
      fall.uScale.value = tall * 0.8;
      dust.visible = fall.uMuch.value > 0.01;
    },
    dispose() {
      g.dispose();
      dust.material.dispose();
    },
  };
}
