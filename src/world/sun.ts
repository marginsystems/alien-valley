import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightShadow } from 'three/addons/lights/SunLightShadow.js';

const TAKE = (from: string, blur: string) => `
				#if defined( SHADOWMAP_TYPE_PCF )
					if ( ${blur} < 2.2 ) {
						vec2 dot_ = ${blur} * 0.8 / sunLightShadow.shadowMapSize; float lit = 0.0;
						lit += texture( shadowMap, at.xyz ) + texture( shadowMap, at.xyz + vec3( 0.95, 0.31, 0.0 ) * vec3( dot_, 0.0 ) ) + texture( shadowMap, at.xyz + vec3( - 0.31, 0.95, 0.0 ) * vec3( dot_, 0.0 ) );
						lit += texture( shadowMap, at.xyz + vec3( - 0.95, - 0.31, 0.0 ) * vec3( dot_, 0.0 ) ) + texture( shadowMap, at.xyz + vec3( 0.31, - 0.95, 0.0 ) * vec3( dot_, 0.0 ) );
						${from} = mix( 1.0, lit * 0.2, sunLightShadow.shadowIntensity );
					} else
				#endif
					${from} = getShadow( shadowMap, sunLightShadow.shadowMapSize, sunLightShadow.shadowIntensity, 0.0, ${blur}, at );`;
const PICK = `
			vec3 shadowFoot = vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			vec4 tight = sunShadowCascade[ cascadeOffset ], wide = sunShadowCascade[ cascadeOffset + 1 ];
			vec4 at = sunShadowMatrix[ cascadeOffset ] * vec4( shadowFoot + vSunShadowWorldNormal * tight.w, 1.0 );
			vec2 off = abs( at.xy * vec2( 4.0, 2.0 ) - 1.0 );
			float leave = smoothstep( 0.80, 0.95, max( off.x, off.y ) ), shadow = 1.0, beyond = 1.0;
			if ( leave < 1.0 ) {${TAKE('shadow', 'tight.x')}
			}
			if ( leave > 0.0 ) {
				at = sunShadowMatrix[ cascadeOffset + 1 ] * vec4( shadowFoot + vSunShadowWorldNormal * wide.w, 1.0 );
				off = abs( at.xy * vec2( 4.0, 2.0 ) - vec2( 3.0, 1.0 ) );
				float end = smoothstep( 0.86, 0.98, max( off.x, off.y ) );
				if ( end < 1.0 ) {${TAKE('beyond', 'wide.x')}
					beyond = mix( beyond, 1.0, end );
				}
			}
			return mix( shadow, beyond, leave );

		}
`;
const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
if (!chunk.includes('vec4 tight = sunShadowCascade')) {
  const told = chunk.replace(
    /vec4 shadowWorldPosition = vec4\( vSunShadowWorldPosition\.xyz[\s\S]*?return shadow;\s*\}/,
    PICK.trim(),
  );
  if (told === chunk)
    throw new Error('This Three.js keeps the shadows of its sun in another way, look at src/world/sun.js');
  THREE.ShaderChunk.shadowmap_pars_fragment = told;
}
export const withSun = (code: string): string => {
  const at = 'getSunLightInfo( sunLight, directLight );',
    c = THREE.ShaderChunk.lights_fragment_begin;
  if (!c.includes(at)) throw new Error('This Three.js lights in another way, look at src/world/sun.js');
  return c.replace(at, `${at}\n\t\t${code}`);
};

const BEHIND = 90;
type ShadowCamera = THREE.OrthographicCamera & { _reversedDepth: boolean };

export interface ShadowWindow {
  a: number;
  b: number;
  half: number;
  grain: number;
}

class Windows extends SunLightShadow {
  declare _cameras: ShadowCamera[];
  declare _matrices: THREE.Matrix4[];
  declare _frustums: THREE.Frustum[];
  declare _viewports: THREE.Vector4[];
  declare _cascadeData: THREE.Vector4[];
  declare _updateMatrix: (
    camera: THREE.Camera,
    matrix: THREE.Matrix4,
    frustum: THREE.Frustum,
    viewport: THREE.Vector4,
  ) => void;
  declare push: number[];
  declare seen: ShadowWindow[];
  declare right: THREE.Vector3;
  declare up: THREE.Vector3;
  declare way: THREE.Vector3;
  declare turned: THREE.Quaternion;
  declare apart: boolean | undefined;
  constructor(size: number, direction: THREE.Vector3) {
    super();
    this.mapSize.set(size, size);
    this.camera.layers.enable(1);
    for (const c of this._cameras) c.layers.enable(1);
    this.push = [0, 0];
    this.seen = [0, 1].map(() => ({ a: 0, b: 0, half: 0, grain: 0 }));
    this.turn(direction);
  }
  turn(direction: THREE.Vector3) {
    this.right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
    this.up = direction.clone().cross(this.right);
    this.way = direction.clone();
    this.turned = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(this.right, this.up, this.way),
    );
  }
  aim(i: number, at: THREE.Vector3, r: number, close = 1) {
    const grain = (2 * r) / this.mapSize.x,
      c = this._cameras[i];
    const a = Math.round(at.dot(this.right) / grain) * grain,
      b = Math.round(at.dot(this.up) / grain) * grain,
      seen = this.seen[i];
    seen.a = a;
    seen.b = b;
    seen.half = r;
    seen.grain = grain;
    c.position
      .copy(this.right)
      .multiplyScalar(a)
      .addScaledVector(this.up, b)
      .addScaledVector(this.way, at.dot(this.way) + BEHIND);
    c.quaternion.copy(this.turned);
    c.left = c.bottom = -r;
    c.right = c.top = r;
    c.near = 1;
    c.far = BEHIND + r * 3 + 20;
    this.push[i] = ((0.004 + grain * 1.2) * close) / (c.far - c.near);
    this._cascadeData[i].set(Math.min(5, Math.max(1.2, 0.011 / grain)), 0, 0, grain * 1.4 * close);
  }
  updateMatrices() {
    for (let i = 0; i < 2; i++) {
      const c = this._cameras[i],
        m = this._matrices[i];
      this._viewports[i].set(i, 0, 1, 1);
      c.coordinateSystem = this.camera.coordinateSystem;
      c._reversedDepth = this.camera.reversedDepth;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      this._updateMatrix(c, m, this._frustums[i], this._viewports[i]);
      m.elements[14] += c.reversedDepth ? this.push[i] : -this.push[i];
    }
  }
}

export type SunWindows = Windows;

export interface SunLamp {
  lamp: SunLight;
  tight: THREE.OrthographicCamera;
  windows: SunWindows;
  fit(view: THREE.Camera, foot: THREE.Vector3, focus: THREE.Vector3, radius: number): number;
  turn(direction: THREE.Vector3): void;
  dispose(): void;
}

export function createSun(size: number, direction: THREE.Vector3, colour: THREE.Color, strength: number): SunLamp {
  const lamp = new SunLight(colour, strength),
    windows = (lamp.shadow = new Windows(size, direction));
  lamp.name = 'sun';
  lamp.castShadow = true;
  lamp.position.copy(direction);
  const at = new THREE.Vector3(),
    ahead = new THREE.Vector3();
  return {
    lamp,
    tight: windows._cameras[0],
    windows,
    fit(view, foot, focus, radius) {
      const r = 1.18 ** Math.ceil(Math.log(Math.max(radius, 0.4) * 1.12) / Math.log(1.18));
      windows.apart = radius >= CLOSE * 0.8;
      if (!windows.apart) {
        windows.aim(0, focus, r);
        windows.aim(1, focus, Math.max(r * 3.5, 8));
      } else {
        const e = view.matrixWorld.elements,
          l = Math.hypot(e[8], e[10]) || 1;
        windows.aim(
          0,
          at.copy(foot).add(ahead.set(-e[8] / l, 0, -e[10] / l).multiplyScalar(CLOSE * 0.52)),
          CLOSE,
          0.25,
        );
        windows.aim(1, focus, r, 0.5);
      }
      return r;
    },
    turn(direction) {
      lamp.position.copy(direction);
      windows.turn(direction);
    },
    dispose() {
      lamp.dispose();
    },
  };
}
const CLOSE = 6.4;
