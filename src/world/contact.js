// The sky an animal hides from the ground under it. Feet stand in a tight dark seam, a belly throws a wide soft one.
// Every frame the bodies near the focus are drawn once from straight below: their lowest and highest point over
// every spot of ground. The ground then looks around in that small picture.
import * as THREE from 'three';

// Set by the quality: how many ways to look, in how many steps.
const WAYS = [4, 6, 9], STEPS = [3, 4, 5];
export const contactDefines = quality => ({ CONTACT_WAYS: WAYS[quality], CONTACT_GROW: (30 ** (1 / (STEPS[quality] - 1))).toFixed(3) });
export const contactLoops = quality => ({ uWays: { value: WAYS[quality] }, uSteps: { value: STEPS[quality] } });

export const CONTACT = /* glsl */`
uniform highp sampler2D uBodies;
uniform int uWays, uSteps;
uniform vec4 uBodiesAt;                              // middle x and z, height zero, half width
// How much of the sky is hidden at a point of the ground, 0..1.
float hidden(vec3 p) {
  vec2 q = (p.xz - uBodiesAt.xy) / uBodiesAt.w;
  float edge = max(abs(q.x), abs(q.y));
  if (edge > .98 || uBodiesAt.w <= 0.) return 0.;
  float h = p.y - uBodiesAt.z, sum = 0.;
  float turn = fract(sin(dot(floor(p.xz * 260.), vec2(12.9898, 78.233))) * 43758.5453) * 6.2832 / float(CONTACT_WAYS);
  for (int i = 0; i < uWays; i++) {
    float a = turn + float(i) * 6.2832 / float(CONTACT_WAYS), most = 0.;
    vec2 way = vec2(cos(a), sin(a));
    for (int j = 0; j < uSteps; j++) {
      // Steps grow outwards: fine at the foot, wide under the belly.
      float r = uBodiesAt.w * .013 * pow(CONTACT_GROW, float(j));
      vec2 b = textureLod(uBodies, (q + way * r / uBodiesAt.w) * vec2(.5, -.5) + .5, 0.).rg * vec2(1., -1.);
      if (b.y < b.x) continue;
      float lo = max(b.x - h, 0.), hi = max(b.y - h, 0.), rr = r * r;
      most = max(most, hi * hi / (hi * hi + rr) - lo * lo / (lo * lo + rr));
    }
    sum += most;
  }
  return sum / float(CONTACT_WAYS) * (1. - smoothstep(.7, .98, edge));
}
`;

const FAR = 1e4;

export function createContact(size) {
  const target = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  // Lowest point in the colour, highest in alpha: red keeps the smallest, green the smallest of minus the height.
  const zero = { value: 0 };
  const material = new THREE.ShaderMaterial({
    name: 'valley contact',
    side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { uZero: zero },
    vertexShader: /* glsl */`
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      uniform float uZero;
      varying float vHigh;
      void main() {
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        vec4 at = modelMatrix * vec4(transformed, 1.);
        vHigh = at.y - uZero;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: 'varying float vHigh; void main() { gl_FragColor = vec4(vHigh, -vHigh, 0., 1.); }',
  });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 100);
  camera.up.set(0, 0, -1);
  const where = new THREE.Vector4(0, 0, 0, 0), clear = new THREE.Color(), was = new THREE.Color();
  return {
    texture: target.texture, where,
    // `own` are the valley's meshes, which are not to be drawn here.
    draw(renderer, scene, focus, radius, own) {
      const half = 1.12 ** Math.ceil(Math.log(radius * 1.5) / Math.log(1.12)), grain = 2 * half / size;
      const x = Math.round(focus.x / grain) * grain, z = Math.round(focus.z / grain) * grain;
      where.set(x, z, focus.y, half);
      zero.value = focus.y;
      camera.left = camera.bottom = -half; camera.right = camera.top = half; camera.far = half * 8;
      camera.position.set(x, focus.y + half * 4, z); camera.lookAt(x, focus.y, z);
      camera.updateProjectionMatrix();
      const shown = own.map(o => o.visible), auto = renderer.shadowMap.autoUpdate, before = renderer.getRenderTarget();
      const override = scene.overrideMaterial, back = scene.background, alpha = renderer.getClearAlpha(), reset = renderer.info.autoReset, tidy = renderer.autoClear;
      renderer.getClearColor(was);
      for (const o of own) o.visible = false;
      renderer.shadowMap.autoUpdate = false; scene.overrideMaterial = material; scene.background = null; renderer.info.autoReset = false; renderer.autoClear = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(clear.setRGB(FAR, FAR, FAR), 1); renderer.clear(true, false, false);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      renderer.setClearColor(was, alpha);
      renderer.shadowMap.autoUpdate = auto; scene.overrideMaterial = override; scene.background = back; renderer.info.autoReset = reset; renderer.autoClear = tidy;
      own.forEach((o, i) => { o.visible = shown[i]; });
    },
    dispose() { target.dispose(); material.dispose(); },
  };
}
