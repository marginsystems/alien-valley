export interface Kit {
  gain: (value?: number) => GainNode;
  filter: (type: BiquadFilterType, hz: number, q?: number, boost?: number) => BiquadFilterNode;
  bend: (drive: number) => WaveShaperNode;
  play: (buffer: AudioBuffer, target: AudioNode, options?: PlayOptions) => AudioBufferSourceNode;
  hertz: (hz: number) => number;
}

export interface PlayOptions {
  when?: number;
  rate?: number;
  from?: number;
  loopEnd?: number;
}

const HIGHEST_SHARE = 0.49;

export function chain(first: AudioNode, ...rest: AudioNode[]): void {
  let last = first;
  for (const node of rest) {
    last.connect(node);
    last = node;
  }
}

export function stereo<Node extends AudioNode>(node: Node): Node {
  node.channelCount = 2;
  node.channelCountMode = 'explicit';
  return node;
}

export function glide(ctx: BaseAudioContext, param: AudioParam, value: number, tau: number): void {
  param.setTargetAtTime(value, ctx.currentTime, Math.max(0.001, tau));
}

function bendCurve(drive: number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(1025);
  const top = Math.tanh(drive);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 512 - 1) * drive) / top;
  return curve;
}

export function createKit(ctx: BaseAudioContext): Kit {
  const hertz = (hz: number): number => Math.min(hz, ctx.sampleRate * HIGHEST_SHARE);

  function gain(value = 1): GainNode {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  }

  function filter(type: BiquadFilterType, hz: number, q = 0.7, boost = 0): BiquadFilterNode {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = hertz(hz);
    node.Q.value = q;
    node.gain.value = boost;
    return node;
  }

  function bend(drive: number): WaveShaperNode {
    const node = ctx.createWaveShaper();
    node.curve = bendCurve(drive);
    return node;
  }

  function play(buffer: AudioBuffer, target: AudioNode, options: PlayOptions = {}): AudioBufferSourceNode {
    const { when = ctx.currentTime, rate = 1, from = 0, loopEnd } = options;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    if (loopEnd !== undefined) {
      source.loop = true;
      source.loopEnd = loopEnd;
    }
    source.connect(target);
    source.start(when, from);
    return source;
  }

  return { gain, filter, bend, play, hertz };
}
