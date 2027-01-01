import { Show, Words } from '../game/ui.ts';
import type { HudPart } from './host.ts';
import './opening.css';

const KEY = 'alien valley opening';

function make<K extends keyof HTMLElementTagNameMap>(tag: K, id: string, parent: Element): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.id = id;
  parent.append(element);
  return element;
}

const byId = (id: string): HTMLElement => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no #${id}`);
  return found;
};

export function landedBefore(): boolean {
  try {
    return localStorage.getItem(KEY) === 'done';
  } catch {
    return false;
  }
}

export function rememberLanding(): void {
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
    return;
  }
}

export function forgetLanding(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    return;
  }
}

export function waitInOrbit(): void {
  byId('veil').classList.add('orbit');
  byId('waitText').textContent = 'In orbit';
}

export interface ScreenHandlers {
  skip(): void;
  toPod(): void;
  fly(): void;
}

export class OpeningScreen {
  declare private readonly line: Words;
  declare private readonly skip: Show;
  declare private readonly card: Show;
  declare private readonly about: string;
  declare private readonly go: string;
  declare private readonly other: HTMLButtonElement;
  private lineFor = 0;
  private cardFor = 0;

  constructor(hud: HudPart, touch: boolean, handlers: ScreenHandlers) {
    const caption = make('div', 'caption', document.body);
    caption.setAttribute('aria-live', 'polite');
    const skip = make('button', 'skip', document.body);
    skip.type = 'button';
    skip.innerHTML = touch ? 'Skip' : '<kbd>Enter</kbd> Skip';
    skip.onclick = () => handlers.skip();
    const card = make('div', 'landed', document.body);
    card.innerHTML = '<h2>Alien Valley</h2>';
    this.other = document.createElement('button');
    this.other.type = 'button';
    this.other.id = 'way';
    byId('go').after(this.other);
    this.line = new Words(caption, { y: 8 });
    this.skip = new Show(skip, { y: 6 });
    this.card = new Show(card, { y: 14, k: 40 });
    hud.words.push(this.line);
    hud.shows.push(this.skip, this.card);
    this.about = byId('about').innerHTML;
    this.go = byId('go').textContent ?? '';
    this.other.onclick = () => (this.other.dataset.way === 'fly' ? handlers.fly() : handlers.toPod());
  }

  title(landing: boolean): void {
    byId('go').textContent = landing ? 'Begin the descent' : this.go;
    this.other.textContent = landing ? 'Start at the pod' : 'See the landing';
    this.other.dataset.way = landing ? 'pod' : 'fly';
    byId('about').innerHTML = landing
      ? 'Eleven years of flight end today. Below you lies a valley nobody has ever stood in. You came to study what lives there. <span id="kept"></span>'
      : this.about;
    document.body.classList.toggle('landing', landing);
    if (!landing) this.leaveOrbit();
  }

  leaveOrbit(): void {
    byId('veil').classList.remove('orbit');
  }

  say(text: string, secs: number): void {
    this.line.say(text);
    this.lineFor = secs + 0.9;
  }

  hush(): void {
    this.line.say('');
  }

  showCard(secs: number): void {
    this.cardFor = secs;
  }

  update(dt: number, canSkip: boolean): void {
    this.skip.set(canSkip);
    if (this.lineFor > 0 && (this.lineFor -= dt) <= 0) this.line.say('');
    this.cardFor = Math.max(0, this.cardFor - dt);
    this.card.set(this.cardFor > 0);
  }
}
