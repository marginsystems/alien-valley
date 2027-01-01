import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { LINES, LINE_IDS } from '../../../src/opening/sound/lines.ts';
import type { LineId } from '../../../src/opening/sound/lines.ts';

const VOICES = {
  river: 'SAz9YHcvj6GT2YYXdXww',
  alice: 'Xb7hH8MSUJpSbSDYk0k2',
  lily: 'pFZP5JQG7iQjIQuC4Bku',
  sarah: 'EXAVITQu4vr4xnSDxMaL',
};
const MODELS = { m2: 'eleven_multilingual_v2', v4: 'eleven_v4' };

type VoiceName = keyof typeof VOICES;
type ModelName = keyof typeof MODELS;

interface Take {
  id: LineId;
  voice: VoiceName;
  model: ModelName;
  seed: number;
  file: string;
}

interface Spoken {
  audio_base64: string;
  alignment: unknown;
}

const VOICE_NAMES = Object.keys(VOICES) as VoiceName[];
const MODEL_NAMES = Object.keys(MODELS) as ModelName[];
const SEEDS = [4177, 4178, 4179];
const SETTINGS = { stability: 0.8, similarity_boost: 0.8, style: 0, use_speaker_boost: true, speed: 0.96 };

const [work, ...wanted] = process.argv.slice(2);
const key = process.env.ELEVENLABS_API_KEY;
if (!work || !key)
  throw new Error('usage: ELEVENLABS_API_KEY=... node tools/opening/sound/voice.ts <work folder> [try | line ...]');

async function speak({ id, voice, model, seed, file }: Take, apiKey: string): Promise<number> {
  if (existsSync(`${file}.mp3`)) return 0;
  const address = `https://api.elevenlabs.io/v1/text-to-speech/${VOICES[voice]}/with-timestamps`;
  const reply = await fetch(`${address}?output_format=mp3_44100_192`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ text: LINES[id].text, model_id: MODELS[model], seed, voice_settings: SETTINGS }),
  });
  if (!reply.ok) throw new Error(`${file}: ${reply.status} ${(await reply.text()).slice(0, 300)}`);
  const spoken = (await reply.json()) as Spoken;
  writeFileSync(`${file}.mp3`, Buffer.from(spoken.audio_base64, 'base64'));
  writeFileSync(`${file}.json`, JSON.stringify(spoken.alignment));
  return Number(reply.headers.get('character-cost') ?? 0);
}

function auditions(folder: string): Take[] {
  const ids: LineId[] = ['wake', 'lost'];
  return MODEL_NAMES.flatMap((model) =>
    VOICE_NAMES.flatMap((voice) =>
      ids.map((id) => ({ id, voice, model, seed: SEEDS[0], file: `${folder}/try-${model}-${voice}-${id}` })),
    ),
  );
}

function finals(folder: string, ids: LineId[]): Take[] {
  return ids.flatMap((id) =>
    SEEDS.map((seed) => ({
      id,
      voice: 'river' as const,
      model: 'v4' as const,
      seed,
      file: `${folder}/${id}-river-v4-${seed}`,
    })),
  );
}

const folder = `${work}/voice`;
mkdirSync(folder, { recursive: true });
const chosen = wanted.length ? LINE_IDS.filter((id) => wanted.includes(id)) : LINE_IDS;
let spent = 0;
for (const take of wanted[0] === 'try' ? auditions(folder) : finals(folder, chosen)) spent += await speak(take, key);
console.log('characters', spent);
