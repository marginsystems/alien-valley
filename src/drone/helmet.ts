import './helmet.css';
import { Spring, TAU, clamp } from './math.ts';
import { turnOfLight } from './scan-light.ts';

const SVG = 'http://www.w3.org/2000/svg';
const MARKS = 4;
const ARC_HALF_ANGLE = 0.36;
const ARC_RADIUS = 96;

type Rgb = readonly [number, number, number];
const IVORY: Rgb = [246, 240, 230];
const AMBER: Rgb = [255, 206, 112];
const RED: Rgb = [255, 96, 66];
const COOL_LIGHT: Rgb = [0.25, 0.63, 1];
const ALARM_LIGHT: Rgb = [1, 0.36, 0.23];

export interface Watcher {
  key: object;
  bearing: number;
  suspicion: number;
  locked: boolean;
}

export interface HelmetState {
  watchers: readonly Watcher[];
  light: number;
  alarm: number;
  cloak: { amount: number; charge: number; raised: boolean };
  showCloak: boolean;
}

const mix = (a: Rgb, b: Rgb, share: number): Rgb => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
];
const css = (colour: Rgb): string => `rgb(${colour.map(Math.round).join(' ')})`;
const ofPage = ([red, green, blue]: Rgb): Rgb => [red * 255, green * 255, blue * 255];
const share = (value: number): number => clamp(value, 0, 1);

function svg<Name extends keyof SVGElementTagNameMap>(
  name: Name,
  attributes: Record<string, string | number>,
): SVGElementTagNameMap[Name] {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function layer(id: string): HTMLDivElement {
  const element = document.createElement('div');
  element.id = id;
  element.setAttribute('aria-hidden', 'true');
  return element;
}

class WatcherMark {
  watcher: Watcher | null = null;
  key: object | null = null;
  declare readonly element: SVGSVGElement;
  declare private readonly bar: SVGPathElement;
  declare private readonly eye: SVGCircleElement;
  private readonly shown = new Spring();
  private readonly bearing = new Spring();
  private readonly fill = new Spring();
  private readonly alarm = new Spring();
  private readonly swell = new Spring();
  private lastVisibility = '';
  private lastOpacity = '';
  private lastTransform = '';
  private lastColour = '';
  private lastDash = '';
  private lastStrokeOpacity = '';

  constructor() {
    const x = Math.sin(ARC_HALF_ANGLE) * ARC_RADIUS;
    const y = -Math.cos(ARC_HALF_ANGLE) * ARC_RADIUS;
    const d = `M${-x} ${y}A${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${x} ${y}`;
    this.element = svg('svg', { viewBox: '-100 -100 200 200' });
    this.bar = svg('path', { d, pathLength: 100, 'stroke-dasharray': '0 100' });
    this.eye = svg('circle', { class: 'eye', cx: 0, cy: -84, r: 2.6 });
    this.element.append(svg('path', { d }), this.bar, this.eye);
  }

  update(dt: number): void {
    const { watcher, element } = this;
    const opacity = share(this.shown.toward(watcher ? 1 : 0, 150, dt, 1.75));
    if (watcher) this.pointTo(watcher.bearing, opacity, dt);
    const fill = share(this.fill.toward(watcher ? (watcher.locked ? 1 : watcher.suspicion) : 0, 220, dt));
    const alarm = share(this.alarm.toward(watcher?.locked ? 1 : 0, 120, dt));
    const swell = this.swell.toward(watcher?.locked ? 1 : 0, 170, dt, 1.1);
    const visibility = opacity < 0.002 ? 'hidden' : 'visible';
    if (visibility !== this.lastVisibility) element.style.visibility = this.lastVisibility = visibility;
    if (opacity < 0.002) return;
    const colour = css(mix(mix(IVORY, AMBER, share(fill * 1.6)), RED, alarm));
    const opacityText = opacity.toFixed(3);
    if (opacityText !== this.lastOpacity) element.style.opacity = this.lastOpacity = opacityText;
    const transform = `rotate(${this.bearing.value.toFixed(4)}rad) scale(${(0.92 + 0.08 * opacity + 0.06 * swell).toFixed(4)})`;
    if (transform !== this.lastTransform) element.style.transform = this.lastTransform = transform;
    if (colour !== this.lastColour) {
      this.bar.style.stroke = colour;
      this.eye.style.fill = colour;
      this.lastColour = colour;
    }
    const dash = `0 ${(50 - fill * 50).toFixed(2)} ${(fill * 100).toFixed(2)} 100`;
    if (dash !== this.lastDash) this.bar.setAttribute('stroke-dasharray', (this.lastDash = dash));
    const strokeOpacity = share(fill * 14).toFixed(2);
    if (strokeOpacity !== this.lastStrokeOpacity) this.bar.style.strokeOpacity = this.lastStrokeOpacity = strokeOpacity;
  }

  private pointTo(bearing: number, opacity: number, dt: number): void {
    const nearest = bearing + TAU * Math.round((this.bearing.value - bearing) / TAU);
    if (opacity < 0.03) this.bearing.jump(nearest);
    else this.bearing.toward(nearest, 260, dt);
  }
}

export class Helmet {
  private readonly marks = Array.from({ length: MARKS }, () => new WatcherMark());
  private readonly markBox = layer('wardens');
  private readonly lightEdge = layer('wardenLight');
  private readonly cloakEdge = layer('cloakEdge');
  private readonly chip = document.createElement('div');
  private readonly button = document.createElement('button');
  private readonly light = new Spring();
  private readonly alarm = new Spring();
  private readonly veil = new Spring();
  private readonly chipShown = new Spring();
  private readonly charge = new Spring(1);
  private readonly usable = new Spring(1);
  private lastLightOpacity = '';
  private lastLightShine = '';
  private lastCloakOpacity = '';
  private lastFull = '';
  private lastTint = '';
  private lastChipOpacity = '';
  private lastChipTransform = '';
  private lastChipVisibility = '';
  private lastButtonOpacity = '';

  private constructor(hud: Element, low: Element, pads: Element | null) {
    this.chip.id = 'cloak';
    this.chip.innerHTML = '<kbd>R</kbd><span>Cloak</span><i></i>';
    this.button.id = 'padCloak';
    this.button.type = 'button';
    this.button.innerHTML = '<span>Cloak</span>';
    this.markBox.append(...this.marks.map((mark) => mark.element));
    hud.prepend(this.lightEdge, this.cloakEdge);
    hud.append(this.markBox);
    low.append(this.chip);
    pads?.append(this.button);
  }

  static attach(): Helmet | null {
    const hud = document.querySelector('#hud');
    const low = document.querySelector('#low');
    return hud && low ? new Helmet(hud, low, document.querySelector('#pads')) : null;
  }

  update(dt: number, state: HelmetState): void {
    this.seatWatchers(state.watchers);
    for (const mark of this.marks) mark.update(dt);
    const light = share(this.light.toward(state.light, 90, dt));
    const alarm = share(this.alarm.toward(state.alarm, 70, dt));
    const lightOpacity = (light * 0.85).toFixed(3);
    if (lightOpacity !== this.lastLightOpacity) this.lightEdge.style.opacity = this.lastLightOpacity = lightOpacity;
    const lightShine = css(ofPage(turnOfLight(COOL_LIGHT, ALARM_LIGHT, alarm)));
    if (lightShine !== this.lastLightShine)
      this.lightEdge.style.setProperty('--shine', (this.lastLightShine = lightShine));
    const cloakOpacity = share(this.veil.toward(state.cloak.amount, 120, dt)).toFixed(3);
    if (cloakOpacity !== this.lastCloakOpacity) this.cloakEdge.style.opacity = this.lastCloakOpacity = cloakOpacity;
    this.showCloak(dt, state);
  }

  dispose(): void {
    for (const element of [this.markBox, this.lightEdge, this.cloakEdge, this.chip, this.button]) element.remove();
  }

  private seatWatchers(watchers: readonly Watcher[]): void {
    for (const mark of this.marks) {
      mark.watcher = watchers.find((watcher) => watcher.key === mark.key) ?? null;
      if (!mark.watcher) mark.key = null;
    }
    for (const watcher of watchers) {
      if (this.marks.some((mark) => mark.key === watcher.key)) continue;
      const free = this.marks.find((mark) => !mark.key);
      if (!free) return;
      free.key = watcher.key;
      free.watcher = watcher;
    }
  }

  private showCloak(dt: number, { cloak, showCloak }: HelmetState): void {
    const shown = share(this.chipShown.toward(showCloak ? 1 : 0, 150, dt, 1.75));
    const charge = share(this.charge.toward(cloak.charge, 160, dt));
    const usable = share(this.usable.toward(cloak.raised || cloak.charge >= 1 ? 1 : 0, 120, dt));
    const full = charge.toFixed(4);
    if (full !== this.lastFull) {
      this.lastFull = full;
      this.chip.style.setProperty('--full', full);
      this.button.style.setProperty('--full', full);
    }
    const tint = css(cloak.raised ? AMBER : IVORY);
    if (tint !== this.lastTint) {
      this.lastTint = tint;
      this.chip.style.setProperty('--tint', tint);
      this.button.style.setProperty('--tint', tint);
    }
    const chipOpacity = (shown * (0.62 + 0.38 * usable)).toFixed(3);
    if (chipOpacity !== this.lastChipOpacity) this.chip.style.opacity = this.lastChipOpacity = chipOpacity;
    const chipTransform = `translateY(${((1 - shown) * 8).toFixed(2)}px)`;
    if (chipTransform !== this.lastChipTransform) this.chip.style.transform = this.lastChipTransform = chipTransform;
    const chipVisibility = shown > 0.002 ? 'visible' : 'hidden';
    if (chipVisibility !== this.lastChipVisibility)
      this.chip.style.visibility = this.lastChipVisibility = chipVisibility;
    const buttonOpacity = (0.62 + 0.38 * usable).toFixed(3);
    if (buttonOpacity !== this.lastButtonOpacity) this.button.style.opacity = this.lastButtonOpacity = buttonOpacity;
  }
}
