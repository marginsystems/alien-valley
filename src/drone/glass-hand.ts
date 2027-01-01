import * as T from 'three';

const CHUNK = '#include <opaque_fragment>';
const GLASS = /* glsl */ `
{
  float turned = 1. - abs(dot(normalize(normal), normalize(vViewPosition))), rim = smoothstep(.35, 1., turned);
  diffuseColor.a *= mix(1., .05 + .42 * rim, uCloak);
  outgoingLight = mix(outgoingLight, outgoingLight * .55 + vec3(.32, .35, .36) * rim, uCloak * .8);
}
${CHUNK}
`;

const isMesh = (object: T.Object3D): object is T.Mesh => object instanceof T.Mesh;

interface Fitting {
  mesh: T.Mesh;
  plain: T.Material;
  glass: T.Material;
}

export class GlassHand {
  private readonly cloak: T.IUniform<number> = { value: 0 };
  private readonly fittings: Fitting[] = [];
  private readonly glassOf = new Map<T.Material, T.Material>();
  private worn = false;

  constructor(hand: T.Object3D) {
    hand.traverse((object) => {
      if (!isMesh(object)) return;
      const { material } = object;
      if (!(material instanceof T.MeshStandardMaterial) || material.transparent) return;
      this.fittings.push({ mesh: object, plain: material, glass: this.glassFor(material) });
    });
  }

  set(amount: number): void {
    this.cloak.value = amount;
    const wear = amount > 0.002;
    if (wear === this.worn) return;
    this.worn = wear;
    for (const { mesh, plain, glass } of this.fittings) mesh.material = wear ? glass : plain;
  }

  dispose(): void {
    this.set(0);
    for (const glass of this.glassOf.values()) glass.dispose();
  }

  private glassFor(plain: T.MeshStandardMaterial): T.Material {
    const known = this.glassOf.get(plain);
    if (known) return known;
    const glass = plain.clone();
    const key = plain.customProgramCacheKey();
    glass.name = `${plain.name} cloaked`;
    glass.transparent = true;
    glass.defines = { ...plain.defines };
    glass.onBeforeCompile = (program, renderer) => {
      plain.onBeforeCompile(program, renderer);
      program.uniforms.uCloak = this.cloak;
      if (!program.fragmentShader.includes(CHUNK)) throw new Error(`This Three.js has no ${CHUNK}`);
      program.fragmentShader = `uniform float uCloak;\n${program.fragmentShader.replace(CHUNK, GLASS)}`;
    };
    glass.customProgramCacheKey = () => `${key} cloaked`;
    this.glassOf.set(plain, glass);
    return glass;
  }
}
