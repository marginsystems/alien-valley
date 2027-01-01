import { PLASMA } from './plasma.ts';
import { SCENE } from './scene.ts';

export const OUTSIDE = `${SCENE}
${PLASMA}
uniform sampler2D uHeaps;
uniform vec2 uPane;
uniform vec3 uFlow;

vec4 photographed(vec3 d, float t, vec2 gx, vec2 gy) {
  vec3 q = d * t;
  vec2 m = land(q.xz);
  float c = thick(m, textureGrad(uClouds, onMap(m), gx, gy).r);
  if (c < 0.001) return vec4(0.0);
  float k = 1.0 - exp(-6.0 * c);
  float up = sunUp(q);
  vec3 direct = uSunLight / PI * sunAt(LAYER, up) * c / k * day(up) * 1.45;
  return vec4(direct + uSunLight * vec3(0.012, 0.017, 0.026) * (0.3 + up), 1.0) * k;
}

float brightness(vec2 uv, float lod) {
  return dot(textureLod(uGround, uv, lod).rgb, vec3(0.33));
}

float finerLand(vec2 m, float foot) {
  float fine = smoothstep(0.34, 0.05, foot);
  if (fine <= 0.0) return 1.0;
  vec2 folded = abs(mod(m * 6.7 / 260.0 + vec2(1.3, 0.7), 4.0) - 2.0) - 1.0;
  vec2 uv = onMap(folded * 260.0);
  float lod = log2(max(foot * 6.7 / TEXEL, 1.0)) + 0.4;
  float share = brightness(uv, lod) / brightness(uv, max(lod, 4.0));
  return mix(1.0, clamp(share, 0.45, 1.7), fine * 0.75);
}

vec3 groundLight(vec3 d, float t, vec2 gx, vec2 gy) {
  vec3 p = d * t;
  vec2 m = land(p.xz);
  float foot = t * uDot;
  vec3 c = textureGrad(uGround, onMap(m), gx, gy).rgb * finerLand(m, foot);
  float up = sunUp(p);
  vec3 sun = sunAt(0.0, up) * day(up);

  vec2 off = land(p.xz + uSun.xz / max(up, 0.12) * 6.2);
  float lod = max(1.7, log2(foot / TEXEL) + 0.8);
  float shade = uNear > 0.5 ? heap(off, lod).x : thick(off, textureLod(uClouds, onMap(off), lod).r);
  return c / PI * uSunLight * (sun * exp(-3.2 * shade) + vec3(0.060, 0.072, 0.090) * (0.35 + up));
}

vec4 inCloud(vec3 d) {
  vec3 flow = normalize(uFlow);
  float n = 0.0;
  float share = 1.0;
  float open = 1.0;
  float shade = 0.0;
  for (int i = 0; i < 4; i++) {
    float g = float(i);
    float drawn = 0.30 + 0.16 * g;
    vec3 p = d * 0.10 * pow(2.1, g);
    p -= flow * dot(p, flow) * (1.0 - drawn);
    p += flow * uTime * 0.85 * drawn + g * 0.31;
    float soft = texture(uBillows, p).g;
    float round = textureLod(uBillows, p * 1.7 + 0.2, 1.0).r;
    n += share * (soft - 0.59) * (i == 0 ? 0.35 : 1.1);
    share *= 0.72;
    float ragged = (soft * 0.7 + round * 0.3 - 0.56) * (1.0 - uCloud) * 1.5;
    float k = smoothstep(0.0, 0.22 + 0.1 * g, ragged + uCloud * 1.65 - 0.50 - 0.05 * g);
    shade += open * k * (round - 0.48);
    open *= 1.0 - k;
  }
  float mu = dot(d, uSun);
  float light = mix(1.35, 1.75, uCloud) + 0.30 * d.y + 0.55 * exp((mu - 1.0) * 5.0) + 0.55 * exp((mu - 1.0) * 26.0);
  float thin = 1.0 - uCloud;
  light *= max(1.0 + (0.42 + 0.45 * thin) * n + (0.12 + 0.60 * thin) * shade, 0.80);
  vec3 warm = mix(vec3(1.0), uSunLight / uSunLight.g, 0.55);
  vec3 cool = mix(vec3(0.965, 0.985, 1.015), vec3(0.90, 0.96, 1.05), clamp(-4.0 * thin * shade, 0.0, 1.0));
  vec3 tint = mix(cool, warm, clamp(0.25 + 0.6 * exp((mu - 1.0) * 3.0), 0.0, 1.0));
  return vec4(light * tint, 1.0 - open);
}

vec4 heapsBehind(vec2 uv) {
  vec2 o = 0.7 / vec2(textureSize(uHeaps, 0));
  vec4 sum = texture(uHeaps, uv + o) + texture(uHeaps, uv - o);
  sum += texture(uHeaps, uv + vec2(o.x, -o.y)) + texture(uHeaps, uv + vec2(-o.x, o.y));
  return sum * 0.25;
}

void main() {
  vec3 d = normalize(vRay);
  vec3 sphere = shell(d.y, 0.0);
  vec3 layer = shell(d.y, LAYER);
  bool hit = sphere.z > 0.0 && d.y < 0.0;
  float t = hit ? sphere.x : max(-(PLANET + uHigh) * d.y, 0.0);
  float high = layer.z > 0.0 ? layer.x : t;
  vec2 groundUv = onMap(land(d.xz * t));
  vec2 gx = dFdx(groundUv);
  vec2 gy = dFdy(groundUv);
  vec2 cloudUv = onMap(land(d.xz * high));
  vec2 hx = dFdx(cloudUv);
  vec2 hy = dFdy(cloudUv);
  vec3 c = vec3(0.0);

  if (uCloud < 0.999) {
    vec3 through;
    vec3 glow = air(d, 0.0, hit ? t : 1e5, through);
    float a = acos(clamp(dot(d, uSun), -1.0, 1.0));
    if (hit) c = groundLight(d, t, gx, gy) * through + glow;
    else c = glow + through * uSunLight * 1300.0 * smoothstep(uDot, -uDot, a - 0.0052);

    if (uNear < 1.0 && layer.z > 0.0 && d.y < 0.0) {
      vec4 s = photographed(d, high, hx, hy) * (1.0 - uNear);
      if (s.a > 0.0) {
        glow = air(d, 0.0, high, through);
        c = c * (1.0 - s.a) + s.rgb * through + glow * s.a;
      }
    }
    if (uNear > 0.0) {
      vec4 s = heapsBehind(gl_FragCoord.xy * uPane) * uNear;
      c = c * (1.0 - s.a) + s.rgb;
    }
    float glare = 0.10 * exp(-a * 34.0) + 0.030 * exp(-a * 9.0) + 0.006 * exp(-a * 2.6);
    c += uSunLight * sunAt(uHigh, uSun.y) * glare * (1.0 - uCloud);
  }

  if (uHeat > 0.0) {
    vec4 p = plasma(d);
    float blinded = 1.0 - (1.0 - uHeat) * (1.0 - uHeat);
    float blueness = smoothstep(0.0, 0.45, (c.b - c.r) / (c.b + 1e-4));
    float drowned = blueness * (1.0 - exp(-p.a * 9.0) * (1.0 - 0.7 * blinded));
    c = mix(c, dot(c, vec3(0.30, 0.55, 0.15)) * vec3(1.12, 0.93, 0.72), drowned);
    c = c * (1.0 - blinded * vec3(0.50, 0.56, 0.64)) * exp(-p.a * vec3(0.4, 1.2, 2.1)) + p.rgb;
  }
  if (uCloud > 0.0) {
    vec4 w = inCloud(d);
    float k = max(w.a * smoothstep(0.0, 0.10, uCloud), smoothstep(0.55, 1.0, uCloud));
    c = mix(min(c, vec3(40.0)), w.rgb, uCloud > 0.999 ? 1.0 : k);
  }

  gl_FragColor = vec4(max(c, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += grain();
}
`;
