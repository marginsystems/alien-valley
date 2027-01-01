import * as T from 'three';
import type { Resident } from './types.ts';
const PAPER = '#cfc7b6',
  W = 720,
  H = 450;

export interface Studio {
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  sun: T.Vector3;
  draw: (camera: T.PerspectiveCamera) => void;
}
export interface Paper extends Omit<Studio, 'sun'> {
  only: T.Object3D;
  camera: T.PerspectiveCamera;
  W: number;
  H: number;
  foot: number;
  wide?: number;
}

export function plate(a: Resident, { renderer, scene, sun, draw }: Studio): HTMLCanvasElement {
  const w = a.walker,
    s = Math.sin(w.yaw),
    c = Math.cos(w.yaw);
  const left = new T.Vector3(c, 0, -s),
    side = left.dot(sun) >= 0 ? 1 : -1,
    way = left
      .multiplyScalar(side)
      .addScaledVector(new T.Vector3(s, 0, c), 0.38)
      .normalize();
  const { looks, span } = a.wear,
    tall = looks[0].boundingBox ?? (looks[0].computeBoundingBox(), looks[0].boundingBox!),
    up = Math.max(tall.max.y, 0.3),
    long = (span[1] - span[0]) * 0.935 + (tall.max.x - tall.min.x) * 0.36;
  const fov = 14,
    need = Math.max((long * 0.56) / (W / H), up * 0.62),
    far = need / Math.tan((fov * Math.PI) / 360),
    at = new T.Vector3((w.spine[0].p.x + w.head.base.x) / 2, 0, (w.spine[0].p.z + w.head.base.z) / 2);
  const mid = (span[0] + span[1]) / 2,
    floor = w.legs.reduce((sum, l) => sum + l.plant.y, 0) / w.legs.length;
  at.set(w.x + s * mid * 0.8, floor + up * 0.5, w.z + c * mid * 0.8);
  const camera = new T.PerspectiveCamera(fov, W / H, 0.1, far * 3);
  camera.position.copy(at).addScaledVector(way, far);
  camera.position.y += far * 0.06;
  camera.lookAt(at);
  camera.updateMatrixWorld();
  const ends = [
      ...w.legs.flatMap((l) => [l.knee, l.ankle, l.foot]),
      ...w.tail.slice(1).map((t) => t.p),
      w.head.base,
      w.head.base.clone().addScaledVector(w.head.dir, a.plan.head.length),
    ],
    q = new T.Vector3(),
    box = new T.Box3();
  let foot = 0.5 + (up * 0.5) / (2 * need),
    dist = camera.position.distanceTo(at);
  for (let i = 0; i < 2; i++) {
    box.makeEmpty();
    for (const e of ends) box.expandByPoint(q.copy(e).project(camera));
    if (Math.max(box.max.x, box.max.y, -box.min.x, -box.min.y) < 0.97) break;
    const high = Math.tan((fov * Math.PI) / 360) * dist,
      back = Math.max(1, (box.max.x - box.min.x) / 1.76, (box.max.y - box.min.y) / 1.7);
    camera.translateX((((box.max.x + box.min.x) / 2) * high * W) / H);
    camera.translateY(((box.max.y + box.min.y) / 2) * high);
    camera.translateZ(dist * (back - 1));
    dist *= back;
    camera.updateMatrixWorld();
    foot = 0.5 - q.set(at.x, floor, at.z).project(camera).y / 2;
  }
  const old = {
    geometry: a.mesh.geometry,
    scan: a.skin.scan?.y,
    seen: a.mesh.visible,
    eyes: a.eyes.map((e) => e.visible),
  };
  const worn = a.mesh.material,
    eyes = a.eyes.map((e) => e.material);
  if (a.veiled) {
    a.mesh.material = a.skin.material;
    for (const e of a.eyes) e.material = a.skin.eye;
  }
  a.mesh.visible = true;
  a.mesh.geometry = looks[0];
  for (const e of a.eyes) e.visible = true;
  if (a.skin.scan) a.skin.scan.y = 0;
  const page = onPaper({ renderer, scene, only: a.group, camera, draw, W, H, foot });
  a.mesh.material = worn;
  a.eyes.forEach((e, i) => {
    e.material = eyes[i];
  });
  a.mesh.geometry = old.geometry;
  a.mesh.visible = old.seen;
  a.eyes.forEach((e, i) => {
    e.visible = old.eyes[i];
  });
  if (a.skin.scan) a.skin.scan.y = old.scan!;
  return page;
}

export function onPaper({
  renderer,
  scene,
  only,
  camera,
  draw,
  W,
  H,
  foot,
  wide: far = 0.36,
}: Paper): HTMLCanvasElement {
  const box = renderer.getDrawingBufferSize(new T.Vector2()),
    k = Math.min(box.x / W, box.y / H),
    wide = Math.floor(W * k),
    high = Math.floor(H * k);
  const hidden = scene.children.filter((o) => o.visible && !(o as T.Light).isLight && o !== only),
    back = scene.background,
    colour = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha(),
    auto = renderer.shadowMap.autoUpdate;
  const before = scene.onBeforeRender,
    after = scene.onAfterRender;
  scene.onBeforeRender = scene.onAfterRender = () => {};
  for (const o of hidden) o.visible = false;
  scene.background = null;
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(PAPER, 1);
  const ratio = renderer.getPixelRatio(),
    view = renderer.getViewport(new T.Vector4()),
    cut = renderer.getScissorTest();
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setViewport(0, 0, wide / ratio, high / ratio);
  draw(camera);
  const page = document.createElement('canvas');
  page.width = W;
  page.height = H;
  const g = page.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(renderer.domElement, 0, box.y - high, wide, high, 0, 0, W, H);
  renderer.setViewport(view);
  renderer.setScissorTest(cut);
  renderer.setClearColor(colour, alpha);
  renderer.shadowMap.autoUpdate = auto;
  scene.background = back;
  scene.onBeforeRender = before;
  scene.onAfterRender = after;
  for (const o of hidden) o.visible = true;
  const shade = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, W * far);
  shade.addColorStop(0, '#8d806acc');
  shade.addColorStop(1, '#8d806a00');
  g.globalCompositeOperation = 'multiply';
  g.save();
  g.translate(0, foot * H);
  g.scale(1, 0.1);
  g.fillStyle = shade;
  g.fillRect(0, -W * 0.4, W, W * 0.8);
  g.restore();
  g.globalCompositeOperation = 'source-over';
  return page;
}
