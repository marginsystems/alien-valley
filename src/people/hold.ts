import { Matrix4, Quaternion as Q, Vector3 as V } from 'three';
import { WRIST } from '../tool/shape.ts';
import { J, REST } from './body.ts';
const along = new V(...WRIST.along).normalize(),
  fingers = along.clone().negate(),
  palm = new V(-1, 0, 0),
  m = new Matrix4();
palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
const thumb = new V().crossVectors(fingers, palm);
const tool = new Q().setFromRotationMatrix(m.makeBasis(fingers, palm, thumb)),
  rest = new Q().setFromRotationMatrix(m.makeBasis(new V(-1, 0, 0), new V(0, -1, 0), new V(0, 0, 1)));
export const HAND = tool.clone().multiply(rest.clone().invert());
export const WRIST_AT = new V(...WRIST.at).addScaledVector(along, -0.034);
export const toHand = (p: V): V => p.clone().sub(WRIST_AT).applyQuaternion(HAND.clone().invert()).add(REST[J.hand_r]);
export const toTool = (p: V): V => p.clone().sub(REST[J.hand_r]).applyQuaternion(HAND).add(WRIST_AT);
