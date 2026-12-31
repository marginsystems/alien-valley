// Ground and skin are built apart. Until they are here, the stand-ins take their place.
import * as plain from './animal/standin.js'
const world = import.meta.glob('./world/index.js'), skin = import.meta.glob('./skin/index.js')
const w = Object.values(world)[0], s = Object.values(skin)[0]
export const createWorld = w ? (await w()).createWorld : plain.createWorld
export const createSkin = s ? (await s()).createSkin : plain.createSkin
