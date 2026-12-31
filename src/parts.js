// World, skin, storm, pod and scanner are built apart. Until one of them is here, a plain stand-in takes its place.
import * as plain from './animal/standin.js'
import * as bare from './game/standin.js'
const all = import.meta.glob(['./world/index.js', './skin/index.js', './storm/index.js', './pod/index.js', './tool/index.js', './ride/index.js', './heat/index.js', './people/index.js']), ask = new URLSearchParams(globalThis.location?.search)
const from = async (folder, name, other) => all[`./${folder}/index.js`] && !ask.get('bare')?.includes(folder) ? (await all[`./${folder}/index.js`]())[name] : other
export const createWorld = await from('world', 'createWorld', plain.createWorld)
export const createSkin = await from('skin', 'createSkin', plain.createSkin)
export const createStorm = await from('storm', 'createStorm', bare.createStorm)
export const createPod = await from('pod', 'createPod', bare.createPod)
export const createTool = await from('tool', 'createTool', bare.createTool)
// These three came with the second update. Without them one walks, sees plain light and is alone.
export const createRides = await from('ride', 'createRides', null)
export const createHeat = await from('heat', 'createHeat', null)
export const createPeople = await from('people', 'createPeople', null)
