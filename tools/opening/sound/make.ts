import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

interface Job {
  name: string;
  takes: number;
  secs: number;
  influence: number;
  loop?: boolean;
  text: string;
}

interface Take extends Job {
  file: string;
}

const JOBS: Job[] = [
  {
    name: 'hum',
    takes: 2,
    secs: 10,
    influence: 0.5,
    loop: true,
    text: 'Quiet room tone inside a small spacecraft cabin: soft steady ventilation air, faint electronics and a transformer hum, very calm, close walls, continuous. No beeps, no music, no voices.',
  },
  {
    name: 'engine',
    takes: 3,
    secs: 10,
    influence: 0.6,
    loop: true,
    text: 'Heavy engine rumble felt through the metal structure of a small spacecraft, recorded inside the cabin: deep steady low frequency vibration, muffled, continuous and even. No music, no voices.',
  },
  {
    name: 'wind',
    takes: 3,
    secs: 10,
    influence: 0.6,
    loop: true,
    text: 'Fast air rushing along the outside of an aircraft hull at high speed, heard inside a small cockpit: broad rushing airflow with slight buffeting, continuous and even. No engine, no whistle, no music, no voices.',
  },
  {
    name: 'rattle',
    takes: 4,
    secs: 8,
    influence: 0.6,
    loop: true,
    text: 'Inside a small metal cabin that shakes violently: metal locker doors rattling fast in their latches, loose tools, buckles and glass jars clattering, close and dry, dense and continuous. No engine, no wind, no voices, no music.',
  },
  {
    name: 'camp',
    takes: 4,
    secs: 10,
    influence: 0.6,
    loop: true,
    text: 'Close recording of a campfire: loud dry crackling, frequent sharp pops and snaps of burning wood, soft low flames fluttering.',
  },
  {
    name: 'gas',
    takes: 2,
    secs: 6,
    influence: 0.6,
    loop: true,
    text: 'A thin steady jet of burning gas hissing from a broken pipe, soft fluttering flame, close microphone, continuous.',
  },
  {
    name: 'creak',
    takes: 4,
    secs: 4,
    influence: 0.6,
    text: 'One slow deep creak of a heavy steel hull under load, metal groaning, close microphone, quiet surroundings.',
  },
  {
    name: 'tick',
    takes: 3,
    secs: 5,
    influence: 0.6,
    text: 'Hot metal cooling down: small irregular metallic ticks and pings, close microphone, very quiet surroundings.',
  },
  {
    name: 'drip',
    takes: 3,
    secs: 5,
    influence: 0.6,
    text: 'Single drops of water falling slowly on a thin metal plate, close microphone, small quiet metal room.',
  },
  {
    name: 'tear',
    takes: 4,
    secs: 4,
    influence: 0.6,
    text: 'Thick sheet metal is torn and crushed for three seconds, screeching and groaning steel, close microphone, continuous.',
  },
  {
    name: 'plough',
    takes: 4,
    secs: 4,
    influence: 0.6,
    text: 'A heavy metal hull slides fast through sand and gravel for three seconds, heard from inside: loud grinding roar of stones along the metal, slowing down and stopping.',
  },
  {
    name: 'thud',
    takes: 3,
    secs: 2.5,
    influence: 0.6,
    text: 'An extremely heavy object of many tons hits soft ground: one huge deep dull thud with a short earthy tail. Close, dry.',
  },
  {
    name: 'latch',
    takes: 3,
    secs: 1.5,
    influence: 0.6,
    text: 'A sturdy metal latch of a locker snaps shut, one mechanical double click, close microphone, dry small room.',
  },
  {
    name: 'pen',
    takes: 3,
    secs: 1.5,
    influence: 0.6,
    text: 'A metal pen drops and taps on a metal shelf, two or three light bounces, then rolls a little. Close microphone, dry.',
  },
  {
    name: 'bang',
    takes: 5,
    secs: 4,
    influence: 0.6,
    text: 'An engine bursts on the outside of a metal hull, heard from inside the cabin: one sudden very deep heavy hit that shakes the whole structure, metal tearing, then the hull rings on and fades. Realistic recording. No music, no voices.',
  },
  {
    name: 'panel',
    takes: 4,
    secs: 2.5,
    influence: 0.6,
    text: 'A metal wall panel breaks loose and swings open, bangs against the wall, loose cables slap against sheet metal. Close, dry, small room.',
  },
  {
    name: 'spark',
    takes: 3,
    secs: 1.5,
    influence: 0.6,
    text: 'A short electrical spark from a broken cable: sharp crackling zap, a second smaller one right after. Close microphone, dry.',
  },
  {
    name: 'release',
    takes: 4,
    secs: 4,
    influence: 0.6,
    text: 'Heard inside a spacecraft: two heavy mechanical clamps unlock one after another with massive dull metal knocks, then something very large slides away along steel rails and is gone. Realistic, low, through the structure. No music, no voices.',
  },
  {
    name: 'impact',
    takes: 6,
    secs: 4,
    influence: 0.55,
    text: 'A small metal spacecraft crashes into sandy ground, recorded inside the cabin: enormous heavy ground impact with deep thud, sheet metal tearing and crumpling, the hull ploughing through gravel, glass shattering and tumbling. Realistic, dry, loud. No music, no voices.',
  },
  {
    name: 'buckle',
    takes: 3,
    secs: 1.5,
    influence: 0.6,
    text: 'A seat harness buckle is pressed and springs open, webbing straps slide over fabric. Close microphone, dry.',
  },
  {
    name: 'hiss',
    takes: 3,
    secs: 2.5,
    influence: 0.6,
    text: 'An airtight hatch opens: rubber seals let go with a soft thump, then a long steady release of pressurised air that slowly fades. Close microphone, realistic.',
  },
  {
    name: 'valve',
    takes: 4,
    secs: 2.5,
    influence: 0.6,
    text: 'Loud long burst of compressed air released from a truck air brake, hissing for two seconds and fading out, close microphone.',
  },
  {
    name: 'ramp',
    takes: 4,
    secs: 4,
    influence: 0.6,
    text: 'A heavy metal ramp is lowered by a hydraulic motor for three seconds, steady servo whine and pump, then it lands heavily and softly in sand. Realistic, close. No music.',
  },
  {
    name: 'servo',
    takes: 4,
    secs: 4,
    influence: 0.6,
    text: 'Electric hydraulic tail lift of a truck lowering for three seconds: loud steady motor whine with pump, then a heavy metal clunk. Close microphone.',
  },
  {
    name: 'step',
    takes: 4,
    secs: 2.5,
    influence: 0.6,
    text: 'Three slow footsteps in heavy boots walking down a metal ramp, solid dull steel plate, close microphone, outdoors, dry.',
  },
  {
    name: 'flare',
    takes: 4,
    secs: 4,
    influence: 0.55,
    text: 'A signal flare is fired far away across a wide open valley: a dull distant pop, a small echo, then a faint soft fizz in the sky that fades. Quiet. No music.',
  },
  {
    name: 'sand',
    takes: 2,
    secs: 2.5,
    influence: 0.6,
    text: 'A heavy flat metal plate drops into deep dry sand: soft heavy thud, sand sprays and trickles. Close microphone, outdoors.',
  },
  {
    name: 'glass',
    takes: 3,
    secs: 3,
    influence: 0.6,
    text: 'Many pieces of broken glass and small metal parts tumble and slide over a metal floor, close microphone, dry, small room.',
  },
];

const ENDPOINT = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_192';
const MODEL = 'eleven_text_to_sound_v3';
const LANES = 4;
const ATTEMPTS = 5;

const [work, ...wanted] = process.argv.slice(2);
const key = process.env.ELEVENLABS_API_KEY;
if (!work || !key)
  throw new Error('usage: ELEVENLABS_API_KEY=... node tools/opening/sound/make.ts <work folder> [name ...]');

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function make(take: Take, apiKey: string): Promise<number> {
  const body = {
    text: take.text,
    duration_seconds: take.secs,
    prompt_influence: take.influence,
    model_id: MODEL,
    loop: take.loop ?? false,
  };
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const reply = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).catch((error: unknown) => {
      console.log(take.name, String(error));
      return null;
    });
    if (!reply) {
      await pause(3000 * attempt);
      continue;
    }
    if (reply.ok) {
      writeFileSync(take.file, Buffer.from(await reply.arrayBuffer()));
      return Number(reply.headers.get('character-cost') ?? 0);
    }
    console.log(take.name, reply.status, (await reply.text()).slice(0, 200));
    if (reply.status !== 429 && reply.status < 500) return 0;
    await pause(3000 * attempt);
  }
  return 0;
}

const unknown = wanted.filter((name) => !JOBS.some((job) => job.name === name));
if (unknown.length) throw new Error(`no such sound: ${unknown.join(', ')}`);

const folder = `${work}/raw`;
mkdirSync(folder, { recursive: true });
const queue: Take[] = JOBS.filter(({ name }) => !wanted.length || wanted.includes(name))
  .flatMap((job) =>
    Array.from({ length: job.takes }, (_, i) => ({ ...job, file: `${folder}/${job.name}-${i + 1}.mp3` })),
  )
  .filter(({ file }) => !existsSync(file));

let spent = 0;
const missing: string[] = [];
async function lane(apiKey: string): Promise<void> {
  for (let take = queue.shift(); take; take = queue.shift()) {
    spent += await make(take, apiKey);
    if (!existsSync(take.file)) missing.push(take.file);
  }
}
await Promise.all(Array.from({ length: LANES }, () => lane(key)));
console.log('credits', spent);
if (missing.length) throw new Error(`not made: ${missing.join(', ')}`);
