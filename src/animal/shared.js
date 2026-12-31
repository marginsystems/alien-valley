import * as T from 'three'

// A single shared body for a group. Keep the Worker construction at each
// call site so the bundler can see the literal script name.
export async function growShared(worker, seed, signal) {
  let cancel
  try {
    return await new Promise((resolve, reject) => {
      cancel = () => reject(signal.reason)
      if (signal?.aborted) { cancel(); return }
      signal?.addEventListener('abort', cancel, {once: true})
      worker.onmessage = e => resolve(e.data)
      worker.onerror = e => reject(new Error(e.message))
      worker.onmessageerror = () => reject(new Error('Could not read the animal body'))
      worker.postMessage(seed)
    })
  } finally {
    signal?.removeEventListener('abort', cancel)
    worker.terminate()
  }
}

// Winged and burrowing animals have a single full-detail surface. Keep an
// independent draw range for their shadow and the ground's contact pass.
export function sharedBody(body) {
  const geometry = new T.BufferGeometry()
  for (const [key, size] of Object.entries({position: 3, normal: 3, grain: 3, tone: 4, part: 4, bone: 4, weight: 4})) {
    const name = key === 'bone' ? 'skinIndex' : key === 'weight' ? 'skinWeight' : key
    geometry.setAttribute(name, new T.BufferAttribute(body[key], size))
  }
  geometry.setIndex(new T.BufferAttribute(body.index, 1))
  const shadow = new T.BufferGeometry(), hidden = new T.MeshBasicMaterial({colorWrite: false, depthWrite: false})
  for (const [name, a] of Object.entries(geometry.attributes)) shadow.setAttribute(name, a)
  shadow.setIndex(geometry.index)
  geometry.computeBoundingBox()
  const {min, max} = geometry.boundingBox
  const wear = {looks: [geometry], shades: [shadow], span: [min.z, max.z]}
  function shadowFor(mesh, skin) {
    const shade = new T.SkinnedMesh(shadow, hidden)
    shade.bind(mesh.skeleton, mesh.bindMatrix)
    shade.boundingSphere = mesh.boundingSphere
    shade.castShadow = true
    shade.customDepthMaterial = skin.depth
    shade.onBeforeShadow = () => shadow.setDrawRange(0, Infinity)
    mesh.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, m.name === 'valley contact' ? 0 : Infinity)
    shade.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, m.name === 'valley contact' ? Infinity : 0)
    mesh.add(shade)
    return shade
  }
  function dispose() {
    geometry.dispose()
    shadow.dispose()
    hidden.dispose()
  }
  return {geometry, wear, shadowFor, dispose}
}
