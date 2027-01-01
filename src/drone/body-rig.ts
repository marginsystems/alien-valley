import * as T from 'three';
import { BONE } from './body-model.ts';
import type { Plan } from './body-model.ts';
import { Spring, clamp } from './math.ts';
import type { Warden } from './warden.ts';

const UP = new T.Vector3(0, 1, 0);
const RIGHT = new T.Vector3(1, 0, 0);
const AHEAD = new T.Vector3(0, 0, 1);
const HALF_TURN = new T.Quaternion().setFromAxisAngle(UP, Math.PI);
const CENTRE = new T.Vector3();
const UNIT = new T.Vector3(1, 1, 1);
const PODS = [0, 1, 2, 3] as const;

export class BodyRig {
  declare readonly skeleton: T.Skeleton;
  readonly eye = new T.Vector3();
  readonly look = new T.Vector3(0, 0, 1);
  declare readonly podPivots: readonly T.Vector3[];
  declare private readonly matrices: Float32Array;
  declare private readonly fanHeight: number;
  declare private readonly lensDistance: number;
  declare private readonly tilt: { lowest: number; highest: number };
  declare private readonly swingLimit: number;
  private readonly swings = PODS.map(() => new Spring());
  private readonly frame = new T.Quaternion();
  private readonly yoke = new T.Quaternion();
  private readonly ball = new T.Quaternion();
  private readonly turn = new T.Quaternion();
  private readonly joint = new T.Quaternion();
  private readonly place = new T.Vector3();
  private readonly matrix = new T.Matrix4();
  private fanAngle = 0;

  constructor(plan: Plan) {
    const still = new T.Bone();
    const identity = new T.Matrix4();
    this.skeleton = new T.Skeleton(
      Array.from({ length: BONE.count }, () => still),
      Array.from({ length: BONE.count }, () => identity),
    );
    this.skeleton.computeBoneTexture();
    this.skeleton.update = () => undefined;
    if (!this.skeleton.boneMatrices) throw new Error('The skeleton has no matrices to write to');
    this.matrices = this.skeleton.boneMatrices;
    this.podPivots = plan.pivots.pod.map((pivot) => new T.Vector3(...pivot).multiplyScalar(plan.unit));
    this.fanHeight = plan.pivots.fan[1] * plan.unit;
    this.lensDistance = plan.pivots.eye[2] * plan.unit;
    this.tilt = {
      lowest: T.MathUtils.degToRad(plan.limits.tilt[0]),
      highest: T.MathUtils.degToRad(plan.limits.tilt[1]),
    };
    this.swingLimit = T.MathUtils.degToRad(plan.limits.swing);
  }

  pose(warden: Warden, dt: number): void {
    this.leanFrame(warden);
    this.pointEye(warden);
    this.swingPods(warden, dt);
    if (this.skeleton.boneTexture) this.skeleton.boneTexture.needsUpdate = true;
  }

  dispose(): void {
    this.skeleton.dispose();
  }

  private write(bone: number, rotation: T.Quaternion, place: T.Vector3): void {
    this.matrix.compose(place, rotation, UNIT).toArray(this.matrices, bone * 16);
  }

  private leanFrame({ lean, yaw, bank, nod }: Warden): void {
    this.place.set(Math.sin(lean.x), 1, Math.sin(lean.z)).normalize();
    this.frame.setFromUnitVectors(UP, this.place).multiply(this.turn.setFromAxisAngle(UP, yaw));
    this.frame.multiply(this.turn.setFromAxisAngle(RIGHT, nod)).multiply(this.turn.setFromAxisAngle(AHEAD, bank));
    this.write(BONE.frame, this.frame, CENTRE);
  }

  private pointEye(warden: Warden): void {
    const { x, y, z } = warden.look;
    this.look.set(x, y, z).applyQuaternion(this.turn.copy(this.frame).invert());
    const pan = Math.atan2(this.look.x, this.look.z);
    const tilt = clamp(Math.asin(clamp(this.look.y, -1, 1)), this.tilt.lowest, this.tilt.highest);
    this.yoke.copy(this.frame).multiply(this.turn.setFromAxisAngle(UP, pan));
    this.write(BONE.yoke, this.yoke, CENTRE);
    this.ball.copy(this.yoke).multiply(this.turn.setFromAxisAngle(RIGHT, -tilt));
    this.write(BONE.ball, this.ball, CENTRE);
    this.joint.copy(this.ball).multiply(this.turn.setFromAxisAngle(AHEAD, warden.irisTurn));
    this.write(BONE.iris, this.joint, CENTRE);
    this.look.copy(AHEAD).applyQuaternion(this.ball);
    this.eye.copy(this.look).multiplyScalar(this.lensDistance);
  }

  private swingPods(warden: Warden, dt: number): void {
    const { lean, yaw, spin, age, velocity } = warden;
    const forwardLean = lean.x * Math.sin(yaw) + lean.z * Math.cos(yaw);
    const effort = Math.min(1, Math.hypot(velocity.x, velocity.z) / 4);
    this.fanAngle += dt * (52 + 26 * effort + 7 * Math.abs(spin));
    for (const pod of PODS) {
      const right = pod < 2;
      const steering = (right ? -1 : 1) * spin * 0.15;
      const trembling = 0.035 * Math.sin(age * 2.7 + pod * 1.9);
      const wanted = clamp(forwardLean * 1.5 + steering + trembling, -this.swingLimit, this.swingLimit);
      const spring = this.swings[pod]!;
      if (dt > 0) spring.toward(wanted, 130, dt, 0.9);
      else spring.jump(wanted);
      const swing = clamp(spring.value, -this.swingLimit, this.swingLimit);
      this.place.copy(this.podPivots[pod]!).applyQuaternion(this.frame);
      this.joint.copy(this.frame).multiply(this.turn.setFromAxisAngle(RIGHT, swing));
      if (!right) this.joint.multiply(HALF_TURN);
      this.write(BONE.pod + pod, this.joint, this.place);
      const hub = UP.clone().applyQuaternion(this.joint).multiplyScalar(this.fanHeight);
      this.place.add(hub);
      this.joint.multiply(this.turn.setFromAxisAngle(UP, this.fanAngle * (pod % 2 ? 1 : -1) + pod));
      this.write(BONE.fan + pod, this.joint, this.place);
    }
  }
}
