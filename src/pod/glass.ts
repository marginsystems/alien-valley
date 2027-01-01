import * as T from 'three';
import { DOOR, PANE, HULL } from './plan.ts';
import { DESK } from './model.ts';
import { splitShadow, type Paint } from './paint.ts';
import type { Board, BoardUniforms } from './board.ts';
import type { OwnShadow } from './own.ts';
import type { Pair } from './shape.ts';

export interface GlassOptions {
  paint: Paint;
  own?: OwnShadow;
}

const haze = `
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor * gl_FragColor.a, 1. - exp(-hazeDensity * length(vViewPosition)));`;
function pane(outline: Pair[], z: number, _sag = 0) {
  const shape = new T.Shape();
  outline.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const g = new T.ShapeGeometry(shape);
  g.translate(0, 0, z);
  return g;
}
const round = (x0: number, y0: number, x1: number, y1: number, r: number, n = 10) => {
  const out: Pair[] = [];
  for (const [cx, cy, a] of [
    [x1 - r, y1 - r, 0],
    [x0 + r, y1 - r, 1],
    [x0 + r, y0 + r, 2],
    [x1 - r, y0 + r, 3],
  ])
    for (let i = 0; i <= n; i++) {
      const t = ((a + i / n) * Math.PI) / 2;
      out.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
    }
  return out;
};

export interface Glass {
  window: T.Mesh;
  port: T.Mesh;
  material: T.MeshStandardMaterial;
  update(dt: number, storm: number, now: number): void;
  dispose(): void;
}

export interface ScreenUniforms extends BoardUniforms {
  uGlow: T.IUniform<number>;
  uPod: T.IUniform<T.Matrix4>;
  uLampIn: T.IUniform<T.Color>;
  groundColor: T.IUniform<T.Color>;
  skyColor: T.IUniform<T.Color>;
  uGrain: T.IUniform<T.Texture>;
}

export interface Screen {
  mesh: T.Mesh;
  uniforms: ScreenUniforms;
  update(k: number, within: number): void;
  dispose(): void;
}

export function createGlass({ paint }: GlassOptions): Glass {
  const U = paint.uniforms,
    own = { uStorm: { value: 0 }, uNow: { value: 0 }, uSmear: { value: 0 } };
  const material = new T.MeshStandardMaterial({
    color: 0x000000,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  });
  material.name = 'pod glass';
  material.onBeforeCompile = (s) => {
    Object.assign(
      s.uniforms,
      {
        uGrain: U.uGrain,
        uOwn: U.uOwn,
        uOwnMatrix: U.uOwnMatrix,
        uOwnTexel: U.uOwnTexel,
        uPod: U.uPod,
        uReach: U.uReach,
        sunDirection: U.sunDirection,
        sunColor: U.sunColor,
        skyColor: U.skyColor,
        groundColor: U.groundColor,
        hazeColor: U.hazeColor,
        hazeDensity: U.hazeDensity,
        uLampIn: U.uLampIn,
        uDoor: U.uDoor,
      },
      own,
    );
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform mat4 uPod; varying vec3 vPod, vLand, vOut; varying vec2 vAt;',
      )
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvLand = (modelMatrix * vec4(transformed, 1.)).xyz; vPod = (uPod * vec4(vLand, 1.)).xyz; vOut = normalize((modelMatrix * vec4(normal, 0.)).xyz); vAt = position.xy;',
      );
    s.fragmentShader = splitShadow(s.fragmentShader, T.ShaderChunk)
      .replace(
        '#include <common>',
        `#include <common>
      uniform sampler2D uGrain; uniform highp sampler2DShadow uOwn; uniform mat4 uOwnMatrix, uPod; uniform float uOwnTexel, uReach, hazeDensity, uStorm, uNow, uSmear, uDoor; uniform vec3 sunDirection, sunColor, skyColor, groundColor, hazeColor, uLampIn; varying vec3 vPod, vLand, vOut; varying vec2 vAt; float pdShade = 1.;
      float pdOwn(vec3 at, vec3 n) { vec4 q = uOwnMatrix * vec4(at + sunDirection * uOwnTexel * 3., 1.); if (any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q.xy, vec2(1.)))) return 1.; return texture(uOwn, q.xyz); }
      float pdBox(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        `
      { vec3 wn = transformNormalByInverseViewMatrix(normal, viewMatrix), wv = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix), wr = reflect(-wv, wn); bool within = dot(wv, vOut) < 0.; vec3 seen;
        if (within) { vec3 r = (uPod * vec4(wr, 0.)).xyz; seen = uLampIn * .006 + groundColor * .02; float far = (${HULL.deep.toFixed(3)} - vPod.z) / max(r.z, .02); vec2 h = vPod.xy + r.xy * far - vec2(0., ${((DOOR.low + DOOR.high) / 2).toFixed(3)}); seen += (groundColor * .8 + skyColor * .15) * smoothstep(.03, -.03, pdBox(h, vec2(${DOOR.half.toFixed(3)}, ${((DOOR.high - DOOR.low) / 2).toFixed(3)}), .13)) * smoothstep(0., .6, uDoor); }
        else seen = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
        radiance += seen * (within ? .9 : 1.7); }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      { // Dirt: a veil of dust, thicker low down and in the corners, wiped in arcs; in a storm new sand runs across it.
        vec4 a = texture(uGrain, vAt * 1.1), b = texture(uGrain, vAt * 4.3 + .3), c = texture(uGrain, vAt * 13.);
        float rim = smoothstep(-.16, .02, pdBox(vAt - vec2(0., ${((PANE.low + PANE.high) / 2).toFixed(3)}), vec2(${PANE.half.toFixed(3)}, ${((PANE.high - PANE.low) / 2).toFixed(3)}), .16));
        float veil = .012 + .05 * smoothstep(.45, .95, a.r) * b.g + .22 * rim * (.35 + .65 * b.r) + .05 * smoothstep(.75, .95, c.g) * a.r;
        vec2 run = vec2(vAt.x * 1.7 + uNow * 1.9, vAt.y * 3.2 + .22 * sin(vAt.x * 5. + uNow * 1.3)); float sand = texture(uGrain, run).g * texture(uGrain, run * vec2(.31, .43) + vec2(uNow * .37, .1)).r;
        veil += uSmear * (.10 + .30 * a.r * b.g + .25 * rim) + uStorm * .55 * smoothstep(.22, .55, sand);
        veil = clamp(veil, 0., .92); vec3 soil = mix(vec3(.40, .26, .155), vec3(.52, .37, .24), b.r);
        float facing = dot(vOut, sunDirection), sun = pdOwn(vLand, vOut) * pdShade; vec3 E = sunColor * sun * (max(facing, 0.) + .55 * max(-facing, 0.)) / PI + skyColor * .45 + groundColor * .4;
        // Fine dust glows when one looks through it towards the sun.
        vec3 look = normalize(vLand - cameraPosition); E += sunColor * sun * .10 * pow(max(dot(look, sunDirection), 0.), 12.);
        vec3 mirror = reflectedLight.directSpecular + reflectedLight.indirectSpecular; float tint = .07; outgoingLight = soil * E * veil + mirror * (1. - veil); diffuseColor.a = veil + (1. - veil) * tint; }
      #include <opaque_fragment>${haze}`,
      )
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  const h = PANE.half + 0.012,
    window = new T.Mesh(pane(round(-h, PANE.low - 0.012, h, PANE.high + 0.012, PANE.corner), 0), material);
  window.position.z = -HULL.deep + 0.052;
  window.geometry.rotateY(Math.PI);
  window.receiveShadow = true;
  window.renderOrder = 3;
  window.name = 'window';
  const port = new T.Mesh(pane(round(-0.137, -0.137, 0.137, 0.137, 0.1369, 12), 0), material);
  port.position.set(0, -0.66, 0.045);
  port.receiveShadow = true;
  port.renderOrder = 3;
  return {
    window,
    port,
    material,
    update(dt, storm, now) {
      own.uStorm.value = storm;
      own.uNow.value = now % 4096;
      own.uSmear.value +=
        (storm * 0.8 - own.uSmear.value) * (1 - Math.exp(-dt * (storm > own.uSmear.value ? 0.1 : 0.02)));
    },
    dispose() {
      material.dispose();
    },
  };
}

export function createScreen({ board, paint }: { board: Board; paint: Paint }): Screen {
  const s = DESK.screen,
    U = paint.uniforms,
    uniforms = {
      ...board.uniforms,
      uGlow: { value: 1 },
      uPod: U.uPod,
      uLampIn: U.uLampIn,
      groundColor: U.groundColor,
      skyColor: U.skyColor,
      uGrain: U.uGrain,
    };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `uniform mat4 uPod; varying vec2 vUv; varying vec3 vPod, vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vPod = (uPod * w).xyz; vN = (uPod * modelMatrix * vec4(normal, 0.)).xyz; vV = (uPod * vec4(cameraPosition - w.xyz, 0.)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D uSheetA, uSheetB, uGrain; uniform float uTurn, uGlow; uniform vec3 uLampIn, groundColor, skyColor; varying vec2 vUv; varying vec3 vPod, vN, vV;
    float box(vec2 p, vec2 h) { vec2 q = abs(p) - h; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
    void main() {
      vec3 n = normalize(vN), v = normalize(vV), r = reflect(-v, n); vec3 sheet = mix(texture2D(uSheetA, vUv).rgb, texture2D(uSheetB, vUv).rgb, uTurn); vec2 e = min(vUv, 1. - vUv); float edge = smoothstep(0., .012, min(e.x * 1.6, e.y));
      vec3 c = sheet * uGlow * vec3(1., .985, .93) * (.82 + .18 * smoothstep(.0, .3, min(e.x, e.y))) * edge;
      float f = .03 + .5 * pow(1. - max(dot(n, v), 0.), 5.); vec3 seen = uLampIn * .01;
      if (r.z < -.02) { vec2 h = vPod.xy + r.xy * (-${HULL.deep.toFixed(3)} - vPod.z) / r.z - vec2(0., ${((PANE.low + PANE.high) / 2).toFixed(3)}); seen += mix(groundColor, skyColor, smoothstep(0., .1, r.y)) * smoothstep(.05, -.05, box(h, vec2(${PANE.half.toFixed(3)}, ${((PANE.high - PANE.low) / 2).toFixed(3)}))); }
      vec4 g = texture2D(uGrain, vUv * vec2(1.6, 1.)); c = c * (1. - f) + seen * f + (seen * .02 + .004) * smoothstep(.5, .9, g.r);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(s.w, s.h), material);
  mesh.geometry.translate(0, 0, 0.004);
  mesh.name = 'screen';
  return {
    mesh,
    uniforms,
    update(k) {
      uniforms.uGlow.value = 0.34 + 0.22 * k;
    },
    dispose() {
      material.dispose();
    },
  };
}
