// How the glove holds the scanner. The glove of src/tool is made around the scanner's grip, in the scanner's own frame. The
// same shape goes onto the hand of the T pose, so this is the turn and the place between the two.
import {Matrix4, Quaternion as Q, Vector3 as V} from 'three'
import {WRIST} from '../tool/shape.js'
import {J, REST} from './body.js'
const along = new V(...WRIST.along).normalize(), fingers = along.clone().negate(), palm = new V(-1, 0, 0), m = new Matrix4()
palm.addScaledVector(fingers, -palm.dot(fingers)).normalize(); const thumb = new V().crossVectors(fingers, palm)
const tool = new Q().setFromRotationMatrix(m.makeBasis(fingers, palm, thumb)), rest = new Q().setFromRotationMatrix(m.makeBasis(new V(-1, 0, 0), new V(0, -1, 0), new V(0, 0, 1)))
// tool = HAND * hand: turns what is known of the right hand in the T pose into the scanner's frame.
export const HAND = tool.clone().multiply(rest.clone().invert())
export const WRIST_AT = new V(...WRIST.at).addScaledVector(along, -.034) // the joint itself, a little inside the glove
export const toHand = p => p.clone().sub(WRIST_AT).applyQuaternion(HAND.clone().invert()).add(REST[J.hand_r])
export const toTool = p => p.clone().sub(REST[J.hand_r]).applyQuaternion(HAND).add(WRIST_AT)
