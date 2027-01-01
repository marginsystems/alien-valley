import { Drive, S } from '../../src/ride/drive.ts';
import { valley } from '../../test/pod/ground.ts';
const g = valley();
for (const [n, at] of g.starts.entries()) {
  const d = new Drive(g, at),
    took = { push: 0, rise: 0, ahead: 0, walls: 0, keel: 0 };
  let steer = 0,
    back = 0,
    slow = 0,
    way = 0,
    i = 0;
  const walls = d.walls,
    springs = d.springs,
    step = d.step;
  let v0 = 0,
    vw = 0;
  d.walls = function (this: Drive) {
    vw = this.now[S.v];
    took.push += vw - v0 < -0.05 ? v0 - vw : 0;
    walls.call(this);
    took.walls += Math.max(0, Math.abs(vw) - Math.abs(this.now[S.v]));
    vw = this.now[S.v];
  };
  d.springs = function (this: Drive, ...a: Parameters<Drive['springs']>) {
    springs.apply(this, a);
    took.keel += Math.max(0, Math.abs(vw) - Math.abs(this.now[S.v]));
  };
  d.step = function (this: Drive) {
    v0 = this.now[S.v];
    step.call(this);
  };
  const hist: number[] = [];
  for (let t = 0; t < 60; t += 1 / 60) {
    const was = d.now[S.v];
    d.update(1 / 60, { drive: back > 0 ? -1 : 1, steer: back > 0 ? -steer : steer });
    const v = d.now[S.v];
    way += Math.abs(v) / 60;
    hist.push(Math.abs(v - was));
    back -= 1 / 60;
    slow = Math.abs(v) < 0.7 ? slow + 1 / 60 : 0;
    if (slow > 0.8 && back < -1) {
      back = 2;
      slow = 0;
    }
    if (i++ % 12) continue;
    let best = 1e9;
    for (let k = -3; k <= 3; k++) {
      const st = k / 3,
        bend = st * 0.11;
      let cost = Math.abs(st) * 0.15 + Math.abs(st - steer) * 0.1,
        yaw = d.now[S.yaw],
        x = d.now[S.x],
        z = d.now[S.z],
        last = g.height(x, z);
      for (let q = 0; q < 26; q++) {
        yaw += bend * (q < 14 ? 1 : 0);
        x += Math.sin(yaw);
        z += Math.cos(yaw);
        const h = g.height(x, z);
        for (const side of [-2.4, 0, 2.4])
          cost +=
            (Math.max(0, g.stone(x + Math.cos(yaw) * side, z - Math.sin(yaw) * side) - 0.25) * 3) / (1 + q * 0.08);
        cost += (Math.max(0, Math.abs(h - last) - 0.3) * 2) / (1 + q * 0.08);
        last = h;
        const e = Math.max(Math.abs(x), Math.abs(z)) - (g.half - 6);
        if (e > 0) cost += e * 0.5;
      }
      if (cost < best) {
        best = cost;
        steer = st;
      }
    }
  }
  hist.sort((a, b) => b - a);
  console.log(
    `start ${n}: ${(way / 60).toFixed(1)} m/s, speed lost to`,
    Object.fromEntries(Object.entries(took).map(([k, v]) => [k, +v.toFixed(0)])),
    'hardest frames',
    hist
      .filter((_, i) => i % 6 === 0)
      .slice(0, 8)
      .map((v) => v.toFixed(2))
      .join(' '),
  );
}
