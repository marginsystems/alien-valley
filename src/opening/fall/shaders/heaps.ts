import { SCENE } from './scene.ts';

export const HEAPS = `${SCENE}
float heads(vec3 w, float foot, bool all) {
  float towers = textureLod(uBillows, w.yzx / 18.7 + 0.6, 0.0).r;
  float shoulders = textureLod(uBillows, w / 5.3, max(0.0, log2(foot / 0.055))).r;
  float curls = all ? textureLod(uBillows, w.zxy / 1.45 + 0.3, max(0.0, log2(foot / 0.015))).r : 0.455;
  return towers * 0.40 + shoulders * 0.38 + curls * 0.22;
}

vec3 inBillows(vec2 m, float h) {
  return vec3(m.x, h * 1.15, m.y);
}

vec3 heapLight(vec3 q, vec2 m, float h, float lod, float foot, float n, float amp, float x, float up) {
  vec2 to = land(q.xz + uSun.xz) - m;
  float rise = uSun.y;
  float close = heads(inBillows(m + to * 0.36, h + rise * 0.36), foot, true);
  float further = heads(inBillows(m + to * 1.52, h + rise * 1.52), max(foot, 0.06), false);
  float tower = crown(heap(m + to * 1.76, lod + 1.0)) - h - rise * 1.76 + (further - 0.60) * amp;
  float wall = crown(heap(m + to * 4.8, lod + 2.0)) - h - rise * 4.8;

  float block = max(0.0, x * 0.7) + max(0.0, (close - n) * amp * 2.2 + 0.22);
  block += max(0.0, tower) * 0.9 + max(0.0, wall - 0.3) * 0.5;
  float open = clamp((h - BASE) / max(up - BASE, 0.8), 0.0, 1.0) * (0.45 + 0.75 * n);

  vec3 sun = sunAt(h, sunUp(q)) * uSunLight / PI;
  vec3 direct = sun * (0.55 * exp(-block * 2.0) + 0.09 * exp(-block * 0.45));
  return direct + uSunLight * vec3(0.0085, 0.0120, 0.0175) * (0.25 + 1.1 * open);
}

vec4 unreached(vec3 d, float t) {
  vec3 q = d * t;
  vec2 m = land(q.xz);
  float foot = t * uDot;
  float lod = max(0.0, log2(foot / TEXEL));
  vec2 c = heap(m, lod);
  float up = crown(c);
  float h = max(up - 0.3, BASE);
  float n = heads(inBillows(m, h), foot, false);
  float k = (1.0 - exp(-9.0 * c.x)) * (1.0 - 0.5 * smoothstep(130.0, 280.0, t));
  return vec4(heapLight(q, m, h, lod, foot, n, 1.0, 0.3, up), k);
}

vec4 heaps(vec3 d, float ground, out float far) {
  vec4 sum = vec4(0.0);
  far = 0.0;
  vec3 top = shell(d.y, TOP);
  vec3 low = shell(d.y, BASE);
  float a = 0.0;
  float b = min(top.y, ground);
  if (uHigh > TOP) {
    if (top.z <= 0.0 || d.y > 0.0) return sum;
    a = top.x;
  }
  if (low.z > 0.0 && d.y < 0.0 && uHigh > BASE) b = min(b, low.x);
  b = min(b, a + 300.0);

  float t = a + grainAt(gl_FragCoord.xy) * (0.25 + a * 0.006);
  float steep = 1.0 / (abs(d.y) + 0.34);
  float before = -1.0;
  float stepped = 0.0;
  bool found = false;

  for (int i = 0; i < HEAP_STEPS; i++) {
    if (t >= b || sum.a > 0.985) break;
    vec3 q = d * t;
    vec2 m = land(q.xz);
    float h = height(d, t);
    float foot = t * uDot;
    float lod = max(0.0, log2(foot / TEXEL));
    vec2 c = heap(m, lod);
    float up = crown(c);
    float x = min(up - h, c.x * 9.0 - 0.15);
    float amp = (1.3 + 3.0 * min(c.y * 1.6, 1.0)) * smoothstep(1.6, 0.2, foot);
    float clear = -x - 0.4 * amp;
    if (clear > 0.5) {
      stepped = max(max(foot * 1.2, 0.11 + t * 0.0035), clear * 0.6 * steep);
      before = x;
      found = false;
      t += stepped;
      continue;
    }
    float n = heads(inBillows(m, h), foot, x > -1.8);
    x = min(x + (n - 0.60) * amp, (h - BASE) * 1.6 + (n - 0.4) * 0.5);

    if (x > 0.0 && !found && stepped > 0.0) {
      found = true;
      t -= stepped * clamp(x / (x - before), 0.0, 0.95);
      continue;
    }
    if (x < -0.5) found = false;

    float s = max(foot * 1.2, 0.11 + t * 0.0035);
    if (x > 0.0) {
      s += 0.10 * min(x, 2.0);
      float k = 1.0 - exp(-min(x / 0.22, 1.0) * mix(2.0, 6.0, min(c.x * 2.0, 1.0)) * s);
      k *= 1.0 - 0.8 * smoothstep(130.0, 280.0, t);
      float share = (1.0 - sum.a) * k;
      sum.rgb += share * heapLight(q, m, h, lod, foot, n, amp, x, up);
      far += share * t;
      sum.a += share;
    } else {
      s = max(s, -x * 0.55 * steep);
    }
    t += s;
    stepped = s;
    before = min(x, -0.01);
  }

  if (t < b && sum.a < 0.985) {
    float last = clamp(shell(d.y, LAYER).x, t, b);
    vec4 rest = unreached(d, last);
    float share = (1.0 - sum.a) * rest.a;
    sum += vec4(rest.rgb * share, share);
    far += share * last;
  }

  far = sum.a > 0.0 ? far / sum.a : b;
  return sum;
}

void main() {
  vec3 d = normalize(vRay);
  vec3 sphere = shell(d.y, 0.0);
  float ground = sphere.z > 0.0 && d.y < 0.0 ? sphere.x : 1e5;
  float far;
  vec4 c = heaps(d, ground, far);
  if (c.a > 0.985) c /= c.a;
  if (c.a > 0.0) {
    vec3 through;
    vec3 glow = air(d, 0.0, far, through);
    c.rgb = c.rgb * through + glow * c.a;
  }
  gl_FragColor = c;
}
`;
