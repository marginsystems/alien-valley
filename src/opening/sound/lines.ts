import { LENGTHS } from './lengths.ts';

export const TEXTS = {
  wake: 'Good morning. You have been asleep for eleven years.',
  view: 'That is it, below us. Nobody has ever stood there.',
  heat: 'It will get bright outside. That is only air.',
  bang: 'That was not planned.',
  lost: 'We have lost the left engine. I will land us anyway.',
  drop: 'I am letting the pod and the crawler go first. You will need them.',
  brace: 'Please hold on to your seat.',
  count: 'Ground in three. Two.',
  alive: 'Hello? Good. You are breathing.',
  air: 'The air outside is good. I am opening the hatch.',
  soft: 'Walk softly. They have never seen one of us.',
  pod: 'The research pod came down close by. Its light is on. Follow the sound.',
  left: 'A little to your left.',
  right: 'A little to your right.',
  behind: 'It is behind you.',
  near: 'Almost there.',
  slow: 'Slowly. It has not noticed you yet.',
  wreck: 'I have looked better.',
  home: 'Welcome home. Nothing gets in here that you do not let in.',
  scan: 'Your scanner is awake. Point it at something alive, and hold still.',
  crawler: 'The crawler came down to the north, on the way to the stone arch. I have switched on its lamps.',
  beside: 'The crawler is right outside the pod. I have switched on its lamps.',
  drive: 'It is warm and it is charged. Take it as far as you like.',
  end: 'Go and see who lives here.',
} as const;

export type LineId = keyof typeof TEXTS;

export interface Line {
  text: string;
  secs: number;
}

export const LINE_IDS = Object.keys(TEXTS) as LineId[];

export const LINES = Object.fromEntries(LINE_IDS.map((id) => [id, { text: TEXTS[id], secs: LENGTHS[id] }])) as Record<
  LineId,
  Line
>;
