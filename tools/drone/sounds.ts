import { mkdirSync, writeFileSync } from 'node:fs';

interface Sound {
  text: string;
  seconds: number;
  influence: number;
  loop?: boolean;
}

const TAKES = [1, 2, 3];
const SOUNDS: Record<string, Sound> = {
  hum: {
    text: 'Steady low hum of a small hovering alien machine: two deep detuned electric tones slowly beating against each other, soft air through ducted fans, a faint glassy resonance on top. Eerie, dry, close, constant level, no melody, no rhythm.',
    seconds: 8,
    influence: 0.55,
    loop: true,
  },
  scan: {
    text: 'An alien scanning beam sweeping slowly over the ground: airy phasing shimmer with a cold glassy overtone and a fine granular ticking underneath. Eerie, hollow, constant level, no melody, no impact.',
    seconds: 6,
    influence: 0.5,
    loop: true,
  },
  alert: {
    text: 'An alien guard machine has spotted an intruder: two harsh falling metallic calls, half animal cry and half siren, with a deep sub thump on the first and a short ringing tail. Menacing, dry, no reverb wash.',
    seconds: 2.6,
    influence: 0.5,
  },
  notice: {
    text: 'A small machine eye notices something: a quick servo whirr, then one short rising questioning chirr of a strange insect-like synthesizer. Curious and unsettling, dry, close.',
    seconds: 1.3,
    influence: 0.55,
  },
  lost: {
    text: 'A small alien machine has lost its target: one low falling uncertain tone that wobbles and dies away, a soft servo whirr. Eerie, dry.',
    seconds: 1.8,
    influence: 0.55,
  },
  seize: {
    text: 'Data torn out of a hand held device by a beam: a fast sucking electric crackle that rises, then snaps off with a dull pop and a falling glassy glitch. Dry, close.',
    seconds: 1.8,
    influence: 0.5,
  },
  cloakOn: {
    text: 'A suit bends the light around itself: a soft inward breath of air, a glassy shimmer closing in, a low tone sinking under it. Smooth, close, dry, no impact.',
    seconds: 1.4,
    influence: 0.5,
  },
  cloakOff: {
    text: 'A suit lets the light back in: a short outward breath of air, a glassy shimmer opening and fading, a tiny electric tick at the end. Smooth, close, dry.',
    seconds: 1.2,
    influence: 0.5,
  },
};

const [out, ...names] = process.argv.slice(2);
const key = process.env.ELEVENLABS_API_KEY;
if (!out) throw new Error('node tools/drone/sounds.ts <out> [names]');
if (!key) throw new Error('ELEVENLABS_API_KEY is missing');
mkdirSync(out, { recursive: true });

async function record(name: string, sound: Sound, take: number, apiKey: string): Promise<void> {
  const response = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_192', {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      text: sound.text,
      duration_seconds: sound.seconds,
      prompt_influence: sound.influence,
      loop: sound.loop ?? false,
      model_id: 'eleven_text_to_sound_v2',
    }),
  });
  if (!response.ok) throw new Error(`${name}: ${response.status} ${(await response.text()).slice(0, 300)}`);
  writeFileSync(`${out}/${name}-${take}.mp3`, Buffer.from(await response.arrayBuffer()));
  console.log(name, take);
}

for (const [name, sound] of Object.entries(SOUNDS)) {
  if (names.length && !names.includes(name)) continue;
  await Promise.all(TAKES.map((take) => record(name, sound, take, key)));
}
