// From a number to a body with its skin laid out. Runs in a worker, or in the page where workers are not allowed.
import {grow} from './genome.js'
import {Walker} from './walker.js'
import {assemble} from './assemble.js'
import {layOut} from '../skin/fit.js'
import {lighter, steps} from './lighter.js'
const flat = {half: 1e4, height: () => 0}
export function raise({seed, wish, plain}) { const plan = grow(seed, wish), body = assemble(plan, new Walker(plan, flat)); body.light = steps(plan).map(size => lighter(body, size)); return {plan, body, laid: plain ? null : layOut(plan, body)} }
