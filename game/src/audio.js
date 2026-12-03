// Sound, synthesised at run time with WebAudio — no audio files, no network.
// An engine hum that rises with speed, a filtered hiss while the tyres slide,
// and three beeps for the lights. Nothing starts before the first gesture.

export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let skid = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context !== null) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    context = new AudioContext();
    engine = context.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 60;
    engineGain = context.createGain();
    engineGain.gain.value = 0.0;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engine.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(context.destination);
    engine.start();

    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    skid = context.createBufferSource();
    skid.buffer = buffer;
    skid.loop = true;
    const skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidFilter.Q.value = 1.2;
    skidGain = context.createGain();
    skidGain.gain.value = 0.0;
    skid.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(context.destination);
    skid.start();
  }

  /** Call on the first user gesture; the context resumes from there. */
  function unlock() {
    ensure();
    if (context !== null && context.state === 'suspended') void context.resume();
  }

  /** Engine pitch follows speed, the skid hiss follows sliding. */
  function update(speedRatio, drifting, scraping) {
    if (context === null || muted) return;
    const now = context.currentTime;
    engine.frequency.setTargetAtTime(58 + speedRatio * 210, now, 0.08);
    engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.05, now, 0.1);
    const skidLevel = drifting || scraping ? 0.09 : 0.0;
    skidGain.gain.setTargetAtTime(skidLevel, now, 0.06);
  }

  function beep(when, high) {
    if (context === null || muted) return;
    const osc = context.createOscillator();
    osc.type = 'square';
    osc.frequency.value = high ? 880 : 440;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.12, context.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + 0.16);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + 0.18);
  }

  /** The three lights: two low beeps, then a high one on green. */
  function countdownBeeps() {
    beep(0, false);
    beep(1, false);
    beep(2, false);
    beep(3, true);
  }

  function setMuted(value) {
    muted = value;
    if (context !== null && engineGain !== null && skidGain !== null) {
      engineGain.gain.value = value ? 0 : 0.05;
      skidGain.gain.value = 0;
    }
  }

  function isMuted() {
    return muted;
  }

  return { unlock, update, countdownBeeps, setMuted, isMuted };
}
