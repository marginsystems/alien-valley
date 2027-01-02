import * as T from 'three';
import { airFragment, beamVertex, flareFragment, flareVertex, patchFragment } from './beam-shader.ts';
import { HeightWindow, WINDOW } from './height-window.ts';
import { approach, smoothstep } from './math.ts';
import { ALARM_RED, SCAN_BLUE, turnOfLight } from './scan-light.ts';
import { grain } from '../pod/grain.ts';
import { EYE } from './tuning.ts';
import type { Flat } from './types.ts';
import type { Warden } from './warden.ts';

const SHADOWED_BEAMS = 2;
const SHADOWS_WITHIN = 95;
const SEEN_WITHIN = 260;
const LEVEL_GROUND_AHEAD = 13;

export interface BeamSource {
  warden: Warden;
  eye: T.Vector3;
  look: T.Vector3;
}

export interface BeamView {
  insidePod: boolean;
  haze: number;
  wind?: Flat;
}

type Sides = readonly [outside: T.ShaderMaterial, within: T.ShaderMaterial];

const blending = {
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  premultipliedAlpha: true,
  blending: T.CustomBlending,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
} as const;
const veil = { ...blending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } as const;

function hideFromDepthPasses(mesh: T.Mesh, scene: T.Scene): void {
  let shown = false;
  Object.defineProperty(mesh, 'visible', {
    get: () => shown && !scene.overrideMaterial,
    set: (value: boolean) => {
      shown = value;
    },
  });
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);
}

class Beam {
  readonly uniforms;
  declare readonly air: T.Mesh;
  declare readonly patch: T.Mesh;
  declare private readonly airSides: Sides;
  declare private readonly patchSides: Sides;
  private readonly offset = new T.Vector3();
  private readiness = 0;

  constructor(
    scene: T.Scene,
    cone: T.BufferGeometry,
    blank: HeightWindow,
    shared: Record<string, T.IUniform>,
    steps: number,
  ) {
    this.uniforms = {
      uEye: { value: new T.Vector3() },
      uSide: { value: new T.Vector3(1, 0, 0) },
      uUp: { value: new T.Vector3(0, 1, 0) },
      uAhead: { value: new T.Vector3(0, 0, 1) },
      uBeam: { value: new T.Vector4(EYE.spread, EYE.reach, 0, 0) },
      uHeights: { value: blank.heights },
      uHorizon: { value: blank.horizon },
      uLand: { value: new T.Vector4(1 / (WINDOW.points * WINDOW.cell), 0, 0, 0) },
      uYaw: { value: 0 },
      uSweep: { value: new T.Vector3() },
      uHaze: { value: 0 },
      uPulse: { value: 0 },
      uDazzle: { value: 0 },
      ...shared,
    };
    this.airSides = this.bothSides('warden beam', airFragment, steps);
    this.patchSides = this.bothSides('warden patch', patchFragment, steps);
    this.patch = new T.Mesh(cone, this.patchSides[0]);
    this.patch.renderOrder = 955;
    this.air = new T.Mesh(cone, this.airSides[0]);
    this.air.renderOrder = 956;
    for (const mesh of [this.patch, this.air]) hideFromDepthPasses(mesh, scene);
  }

  show(
    source: BeamSource,
    view: T.Vector3,
    window: HeightWindow | null,
    ready: boolean,
    dt: number,
    seen: BeamView,
  ): void {
    const { warden, eye, look } = source;
    this.readiness = approach(this.readiness, window && !ready ? 0 : 1, 6, dt);
    const light = warden.beam * warden.flicker * (window ? this.readiness : 1);
    this.visible = light > 0.004 && eye.distanceTo(view) < SEEN_WITHIN;
    if (!this.visible) return;
    const { uEye, uSide, uUp, uAhead, uBeam, uYaw, uSweep, uHaze } = this.uniforms;
    uEye.value.copy(eye);
    uAhead.value.copy(look);
    uSide.value.set(look.z, 0, -look.x).normalize();
    uUp.value.crossVectors(look, uSide.value);
    uBeam.value.set(EYE.spread, warden.reach, light, warden.alarm);
    uYaw.value = warden.eyeYaw;
    uHaze.value = seen.haze;
    this.uniforms.uPulse.value = (warden.sheet * 1.5) % 1;
    this.sweepSheet(uSweep.value, warden);
    this.uniforms.uDazzle.value = this.dazzle(source, view);
    this.wear(!seen.insidePod && this.surrounds(source, view) ? 1 : 0);
  }

  useWindow(window: HeightWindow): void {
    this.uniforms.uHeights.value = window.heights;
    this.uniforms.uHorizon.value = window.horizon;
    this.uniforms.uLand.value.set(1 / (WINDOW.points * WINDOW.cell), window.base, 1, 0);
  }

  useLevelGround(height: number): void {
    this.uniforms.uLand.value.set(1 / (WINDOW.points * WINDOW.cell), 0, 0, height);
  }

  set visible(value: boolean) {
    this.air.visible = value;
    this.patch.visible = value;
  }

  get visible(): boolean {
    return this.air.visible;
  }

  forget(): void {
    this.readiness = 0;
    this.visible = false;
  }

  showSide(side: 0 | 1): void {
    this.visible = true;
    this.uniforms.uBeam.value.z = 0.5;
    this.wear(side);
  }

  dispose(scene: T.Scene): void {
    scene.remove(this.air, this.patch);
    for (const material of [...this.airSides, ...this.patchSides]) material.dispose();
  }

  private bothSides(name: string, fragmentShader: string, steps: number): Sides {
    const options = {
      ...veil,
      name,
      uniforms: this.uniforms,
      vertexShader: beamVertex,
      fragmentShader,
      defines: { STEPS: steps },
    };
    return [
      new T.ShaderMaterial({ ...options, side: T.FrontSide }),
      new T.ShaderMaterial({ ...options, side: T.BackSide, depthTest: false }),
    ];
  }

  private wear(side: 0 | 1): void {
    this.air.material = this.airSides[side];
    this.patch.material = this.patchSides[side];
  }

  private sweepSheet(out: T.Vector3, warden: Warden): void {
    const phase = warden.sheet % 2;
    const share = phase < 1 ? phase : 2 - phase;
    out.set((smoothstep(0, 1, share) * 2 - 1) * 0.96, 1, phase < 1 ? 1 : -1);
  }

  private dazzle({ eye, look }: BeamSource, view: T.Vector3): number {
    const offset = this.offset.subVectors(view, eye);
    const along = offset.dot(look);
    if (along <= 0) return 0;
    const aside = Math.sqrt(Math.max(0, offset.lengthSq() - along * along));
    return smoothstep(2.6, 0.9, aside / (EYE.spread * along));
  }

  private surrounds({ warden, eye, look }: BeamSource, view: T.Vector3): boolean {
    const offset = this.offset.subVectors(view, eye);
    const along = offset.dot(look);
    const aside = Math.sqrt(Math.max(0, offset.lengthSq() - along * along));
    return along > -0.6 && along < warden.reach + 0.6 && aside < EYE.spread * Math.max(0, along) * 1.06 + 0.5;
  }
}

class Flares {
  private readonly quad = new T.InstancedBufferGeometry();
  declare private readonly place: T.InstancedBufferAttribute;
  declare private readonly shine: T.InstancedBufferAttribute;
  declare private readonly material: T.ShaderMaterial;
  declare private readonly mesh: T.Mesh;
  private readonly toView = new T.Vector3();

  constructor(scene: T.Scene, count: number) {
    this.quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.quad.setIndex([0, 1, 2, 0, 2, 3]);
    this.place = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.shine = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.quad.setAttribute('place', this.place);
    this.quad.setAttribute('shine', this.shine);
    this.material = new T.ShaderMaterial({
      ...veil,
      name: 'warden flare',
      vertexShader: flareVertex,
      fragmentShader: flareFragment,
    });
    this.mesh = new T.Mesh(this.quad, this.material);
    this.mesh.renderOrder = 957;
    hideFromDepthPasses(this.mesh, scene);
  }

  update(sources: readonly BeamSource[], view: T.Vector3): void {
    for (let i = 0; i < sources.length; i++) {
      const { warden, eye, look } = sources[i];
      const toView = this.toView.subVectors(view, eye);
      const distance = toView.length();
      const facing = distance > 0 ? Math.max(0, toView.dot(look) / distance) : 0;
      const light = warden.beam * warden.flicker;
      const glare = (0.1 + 0.6 * light) * (0.05 * facing + 0.95 * facing ** 14) + 0.05 * light;
      this.place.setXYZW(i, eye.x, eye.y, eye.z, 0.32 + Math.min(1.6, distance * 0.035) * (0.4 + light));
      const [r, g, b] = turnOfLight(SCAN_BLUE, ALARM_RED, warden.alarm);
      this.shine.setXYZW(i, r, g, b, glare);
    }
    this.quad.instanceCount = sources.length;
    this.mesh.visible = sources.length > 0;
    this.place.needsUpdate = this.shine.needsUpdate = true;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(scene: T.Scene): void {
    scene.remove(this.mesh);
    this.quad.dispose();
    this.material.dispose();
  }
}

export class Beams {
  declare private readonly scene: T.Scene;
  private readonly heightAt: (x: number, z: number) => number;
  declare private readonly samplesPerFrame: number;
  declare private readonly windows: HeightWindow[];
  declare private readonly beams: Beam[];
  declare private readonly flares: Flares;
  declare private readonly cone: T.BufferGeometry;
  private readonly drift = new T.Vector3();
  private readonly nearest: BeamSource[] = [];
  private readonly nearestDist: number[] = [];

  constructor(options: { scene: T.Scene; quality: number; count: number; heightAt: (x: number, z: number) => number }) {
    const { scene, quality, count, heightAt } = options;
    this.scene = scene;
    this.heightAt = heightAt;
    this.samplesPerFrame = quality ? 700 : 420;
    this.windows = Array.from({ length: SHADOWED_BEAMS }, () => new HeightWindow(heightAt));
    this.cone = new T.ConeGeometry(1 / Math.cos(Math.PI / 36), 1, 36, 1, false)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, 0.5);
    const shared = { uGrain: { value: grain(4) }, uDrift: { value: this.drift } };
    this.beams = Array.from(
      { length: count },
      () => new Beam(scene, this.cone, this.windows[0]!, shared, quality ? 20 : 9),
    );
    this.flares = new Flares(scene, count);
  }

  update(dt: number, sources: readonly BeamSource[], view: T.Vector3, seen: BeamView): void {
    this.drift.x += (seen.wind?.x ?? 0.6) * 0.35 * dt;
    this.drift.y -= 0.05 * dt;
    this.drift.z += (seen.wind?.z ?? 0.3) * 0.35 * dt;
    this.shareWindows(sources, view);
    this.beams.forEach((beam, i) => {
      const source = sources[i];
      if (source) this.light(dt, beam, source, view, seen);
      else beam.visible = false;
    });
    this.flares.update(sources, view);
  }

  warm(sources: readonly BeamSource[], draw: () => void): void {
    sources.forEach((_, i) => this.beams[i]?.showSide(i % 2 ? 1 : 0));
    draw();
  }

  forget(): void {
    for (const window of this.windows) window.release();
    for (const beam of this.beams) beam.forget();
    this.flares.hide();
  }

  dispose(): void {
    for (const beam of this.beams) beam.dispose(this.scene);
    for (const window of this.windows) window.dispose();
    this.flares.dispose(this.scene);
    this.cone.dispose();
  }

  private shareWindows(sources: readonly BeamSource[], view: T.Vector3): void {
    const nearest = this.nearest;
    const dists = this.nearestDist;
    nearest.length = 0;
    dists.length = 0;
    const limitSq = SHADOWS_WITHIN * SHADOWS_WITHIN;
    for (let i = 0; i < sources.length; i++) {
      const source = sources[i];
      const dSq = source.eye.distanceToSquared(view);
      if (dSq >= limitSq) continue;
      let at = nearest.length;
      while (at > 0 && dSq < dists[at - 1]) at--;
      if (at < SHADOWED_BEAMS) {
        for (let j = Math.min(nearest.length, SHADOWED_BEAMS - 1); j > at; j--) {
          nearest[j] = nearest[j - 1];
          dists[j] = dists[j - 1];
        }
        nearest[at] = source;
        dists[at] = dSq;
      }
    }
    for (const window of this.windows) {
      if (window.owner && !nearest.some((source) => source.warden === window.owner)) window.release();
    }
    for (const source of nearest) {
      if (this.windows.some((window) => window.owner === source.warden)) continue;
      this.windows.find((window) => !window.owner)?.assign(source.warden, source.eye.y - 5);
    }
  }

  private light(dt: number, beam: Beam, source: BeamSource, view: T.Vector3, seen: BeamView): void {
    const { warden, eye } = source;
    warden.sheet += dt * (0.42 + 0.75 * warden.alarm);
    const window = this.windows.find((candidate) => candidate.owner === warden) ?? null;
    const ready = window?.fill(eye.x, eye.z, this.samplesPerFrame) ?? false;
    beam.show(source, view, window, ready, dt, seen);
    if (!beam.visible) return;
    if (window && ready) {
      window.castHorizon(eye, warden.eyeYaw);
      beam.useWindow(window);
    } else {
      beam.useLevelGround(
        this.heightAt(eye.x + warden.look.x * LEVEL_GROUND_AHEAD, eye.z + warden.look.z * LEVEL_GROUND_AHEAD),
      );
    }
  }
}
