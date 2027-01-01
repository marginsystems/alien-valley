import * as T from 'three';
import { S } from './drive.ts';
import { AXLE, BELT, DIAL_MPS, HELM, K, STEER, TYRE, UNITS, WHEEL, hubX, swing } from './plan.ts';
import { DASH, DIALS, FEET } from './cabin.ts';
import { BONE, CLEATS, SLEEVES } from './model.ts';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const STRAIGHT = 2 * BELT.span,
  ARC = Math.PI * BELT.sprocket,
  ROUND = 2 * (STRAIGHT + ARC);
const A = new T.Matrix4(),
  B = new T.Matrix4(),
  C = new T.Matrix4(),
  P = new T.Vector3(),
  Q = new T.Vector3(),
  X = new T.Vector3(),
  Y = new T.Vector3(),
  Z = new T.Vector3();

const SINK = 0.028;
export class Rig {
  declare skeleton: T.Skeleton;
  declare data: Float32Array;
  declare wind: number;
  declare fan: number;
  declare needle: number;
  constructor() {
    this.skeleton = new T.Skeleton(
      Array.from({ length: BONE.count }, () => still),
      Array.from({ length: BONE.count }, () => same),
    );
    this.skeleton.computeBoneTexture();
    this.data = this.skeleton.boneMatrices!;
    this.skeleton.update = () => {};
    this.wind = 0;
    this.fan = 0;
    this.needle = 0;
  }
  put(i: number, m: T.Matrix4): void {
    const e = m.elements,
      d = this.data,
      o = i * 16;
    for (let c = 0; c < 4; c++) {
      d[o + c * 4] = e[c * 4] * K;
      d[o + c * 4 + 1] = e[c * 4 + 1] * K;
      d[o + c * 4 + 2] = e[c * 4 + 2] * K;
      d[o + c * 4 + 3] = e[c * 4 + 3];
    }
  }
  at(i: number, x: number, y: number, z: number): void {
    this.put(i, A.makeTranslation(x, y, z));
  }
  link(i: number, from: T.Vector3, to: T.Vector3, side: number, scale = 1): number {
    Y.subVectors(to, from);
    const l = Y.length();
    Y.multiplyScalar(1 / l);
    X.set(0, 0, side);
    Z.crossVectors(X, Y).normalize();
    X.crossVectors(Y, Z);
    A.makeBasis(X, Y, Z);
    if (scale !== 1) A.scale(V.setScalar(scale));
    A.setPosition(from);
    this.put(i, A);
    return l;
  }

  pose(s: Float64Array, dt = 0, work = 0): void {
    const cos = Math.max(0.6, Math.cos(s[S.pitch]) * Math.cos(s[S.roll])),
      sp = Math.sin(s[S.pitch]),
      cp = Math.cos(s[S.pitch]),
      sr = Math.sin(s[S.roll]),
      cr = Math.cos(s[S.roll]);
    let w = 0,
      b = 0;
    this.put(BONE.hull, A.identity());
    this.wind += dt * 5;
    this.fan += dt * (6 + 22 * work);
    this.at(BONE.spinner, 0, 0, 0);
    this.put(BONE.spinner, A.makeRotationY(this.wind * 0.7).setPosition(0.82, 2.8, 4.55));
    this.put(BONE.cups, A.makeRotationY(-this.wind * 1.3).setPosition(1.06, 3.2, 4.55));
    for (let i = 0; i < 4; i++) {
      const x = i & 1 ? -1.98 : 1.98,
        z = i & 2 ? -3.65 : 3.65;
      this.put(BONE.fan + i, A.makeRotationX(this.fan * (i & 1 ? 1 : -1)).setPosition(x, 0.68, z));
    }
    const ux = sr * cp,
      uy = cr * cp,
      uz = -sp;
    for (const u of UNITS) {
      const i = u.i,
        wy = s[S.y] + u.x * K * sr * cp - u.z * K * sp,
        y = clamp((s[S.hub + i] - wy) / cos / K, u.low - 0.1, u.top + 0.4);
      if (u.wheel) {
        const a = swing(y),
          side = u.side,
          x = side * hubX(y),
          camber = side * a,
          steer = s[S.steer] * (u.end > 0 ? STEER.front : STEER.rear),
          k = w++;
        B.makeRotationZ(camber).multiply(C.makeRotationY(steer)).setPosition(x, y, u.z);
        this.put(BONE.portal + k, A.copy(B).multiply(C.makeTranslation(-side * 0.72, 0, 0)));
        const d = this.data,
          o = (BONE.press + k) * 16;
        d[o] = ux;
        d[o + 1] = uy;
        d[o + 2] = uz;
        d[o + 3] = Math.max(0, s[S.squash + i] - SINK);
        d[o + 4] = x * K;
        d[o + 5] = y * K;
        d[o + 6] = u.z * K;
        d[o + 7] = TYRE * K;
        d[o + 8] = B.elements[0];
        d[o + 9] = B.elements[1];
        d[o + 10] = B.elements[2];
        d[o + 11] = WHEEL.half * K;
        this.put(BONE.wheel + k, B.multiply(C.makeRotationX(s[S.spin + i])));
        this.put(BONE.swing + k, A.makeRotationZ(camber).setPosition(side * AXLE.x, AXLE.y, u.z));
        const c = Math.cos(a),
          n = Math.sin(a),
          dx = side * AXLE.x;
        for (let q = 0; q < 2; q++) {
          const z = u.z + (q ? -0.44 : 0.44),
            j = k * 2 + q;
          P.set(side * 1.56, 0.08, z);
          Q.set(dx + side * (1.18 * c - 0.28 * n), AXLE.y + 1.18 * n + 0.28 * c, z);
          const l = this.link(BONE.upper + j, P, Q, side, 0.9);
          this.link(BONE.lower + j, Q, P, -side, 0.9);
          Y.subVectors(P, Q).multiplyScalar(1 / l);
          W.copy(Q).addScaledVector(Y, 0.21);
          this.link(BONE.springLow + j, W, P, -side);
          W.copy(P).addScaledVector(Y, -0.46);
          A.setPosition(W);
          this.put(BONE.springTop + j, A);
        }
        P.set(side * 1.38, -0.22, u.end * 4.55);
        Q.set(dx + side * (0.7 * c - 0.04 * n), AXLE.y + 0.7 * n + 0.04 * c, u.z - u.end * 0.175);
        Z.subVectors(Q, P).normalize();
        X.set(1, 0, 0);
        Y.crossVectors(Z, X).normalize();
        X.crossVectors(Y, Z);
        A.makeBasis(X, Y, Z);
        A.setPosition(P);
        this.put(BONE.rodA + k, A);
        A.setPosition(Q);
        this.put(BONE.rodB + k, A);
      } else {
        const k = b++,
          x = u.x,
          tilt = clamp(-s[S.tilt + i] - s[S.pitch], -0.62, 0.62),
          side = u.side,
          way = s[side > 0 ? S.left : S.right] / K,
          st = Math.sin(tilt),
          ct = Math.cos(tilt);
        const on = (bone: number, z: number, h: number, turn: number) =>
            this.put(bone, A.makeRotationX(turn + tilt).setPosition(x, y + h * ct - z * st, u.z + h * st + z * ct)),
          roll = way / BELT.sprocket;
        on(BONE.bogie + k, 0, 0, 0);
        for (let q = 0; q < 2; q++) {
          on(BONE.sprocket + k * 2 + q, q ? -BELT.span : BELT.span, 0, roll);
          on(BONE.carrier + k * 2 + q, q ? -0.42 : 0.42, 0.295, -way / 0.098);
        }
        for (let q = 0; q < 3; q++) on(BONE.roller + k * 3 + q, (q - 1) * 0.42, -0.268, way / 0.152);
        for (let q = 0; q < CLEATS; q++) {
          let d = ((((q * ROUND) / CLEATS + way) % ROUND) + ROUND) % ROUND,
            z: number,
            h: number,
            a: number;
          if (d < STRAIGHT) {
            z = d - BELT.span;
            h = BELT.sprocket;
            a = 0;
          } else if ((d -= STRAIGHT) < ARC) {
            a = d / BELT.sprocket;
            z = BELT.span + Math.sin(a) * BELT.sprocket;
            h = Math.cos(a) * BELT.sprocket;
          } else if ((d -= ARC) < STRAIGHT) {
            z = BELT.span - d;
            h = -BELT.sprocket;
            a = Math.PI;
          } else {
            a = Math.PI + (d - STRAIGHT) / BELT.sprocket;
            z = -BELT.span + Math.sin(a) * BELT.sprocket;
            h = Math.cos(a) * BELT.sprocket;
          }
          on(BONE.cleat + k * CLEATS + q, z, h, a);
        }
        for (let q = 0; q < 2; q++) {
          const j = k * 2 + q,
            lx = side * (q ? 1.38 : 2.68),
            top = q ? -0.4 : -0.59,
            low = y + 0.249,
            span = Math.max(0.75, top - low - 0.1);
          this.at(BONE.saddle + j, side * (q ? 1.42 : 2.7), y, u.z);
          this.at(BONE.seatLow + j, lx, low, u.z);
          this.at(BONE.seatTop + j, lx, top, u.z);
          for (let e = 0; e < SLEEVES; e++)
            this.at(BONE.sleeve + j * SLEEVES + e, lx, low + 0.05 + (e * (span - 0.72)) / (SLEEVES - 1), u.z);
        }
      }
    }
    this.put(
      BONE.yoke,
      A.makeRotationX(HELM.tilt)
        .multiply(B.makeRotationZ(-s[S.steer] * HELM.lock))
        .setPosition(...HELM.at),
    );
    const face = (x: number, y: number, z: number, turn: number) =>
      A.makeTranslation(0, DASH.y, DASH.z)
        .multiply(B.makeRotationX(DASH.tilt))
        .multiply(C.makeRotationZ(turn).setPosition(x, y - 1.02, -0.025 - z));
    this.needle += (work - this.needle) * Math.min(1, dt * 7);
    this.put(
      BONE.needle,
      face(DIALS[0][0], DIALS[0][1], 0.028, (0.5 - Math.min(1, Math.abs(s[S.v]) / DIAL_MPS)) * -4.4),
    );
    this.put(BONE.needle + 1, face(DIALS[1][0], DIALS[1][1], 0.028, (0.5 - this.needle) * -4.4));
    for (const u of UNITS) {
      const i = u.i,
        wy = s[S.y] + u.x * K * sr * cp - u.z * K * sp,
        y = (s[S.hub + i] - wy) / cos / K,
        col = (u.side > 0 ? 1 : -1) * (u.wheel ? 1.5 : 0.5);
      this.put(
        BONE.slider + i,
        face(
          FEET + col * 0.085,
          1.1 + (u.end > 0 ? 0.078 : -0.078) + clamp((y - u.rest) * 0.09, -0.055, 0.055),
          0.016,
          0,
        ),
      );
    }
    this.skeleton.boneTexture!.needsUpdate = true;
  }
  dispose(): void {
    this.skeleton.dispose();
  }
}
const still = new T.Bone(),
  same = new T.Matrix4(),
  V = new T.Vector3(),
  W = new T.Vector3();
