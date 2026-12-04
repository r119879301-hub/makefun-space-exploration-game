// Sound, synthesized live with WebAudio: no audio files, nothing fetched. A tiny synth voice
// (oscillator + gain envelope, optionally sliding in pitch) and, on top of it, one named sound
// per game moment: thrust hum, scan ping, survey tick, discovery chime, fuel blip, collision
// thud, and the win and loss phrases. The context is created on the first player gesture, as
// browsers require, and M silences everything.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let thrustOsc = null;
  let thrustGain = null;

  /** Build the audio graph on first use, after a player gesture. */
  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** One short note: `type` is the oscillator shape, `slideTo` bends the pitch. */
  function note(freq, seconds, type, volume, slideTo) {
    if (muted || !ensure()) return;
    try {
      const now = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + seconds);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + seconds + 0.02);
    } catch {
      // Audio is decoration: a failed note never breaks the game.
    }
  }

  /** A little arpeggio, one note per step, for the moments that deserve more than a blip. */
  function phrase(steps, type, volume) {
    if (muted || !ensure()) return;
    steps.forEach(([freq, at, seconds]) => {
      try {
        const now = context.currentTime + at;
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + seconds + 0.02);
      } catch {
        // As above: a failed note is silent, never fatal.
      }
    });
  }

  return {
    /** True when sound is off (M toggles it). */
    get muted() {
      return muted;
    },
    /** Prepare the graph after a gesture; also resumes a suspended context. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (muted) this.setThrust(false);
      return muted;
    },
    /** The engine hum while thrusting: a low sawtooth that starts and stops with the burn. */
    setThrust(on) {
      if (muted || !ensure()) {
        on = false;
      }
      try {
        if (on && thrustOsc === null) {
          thrustOsc = context.createOscillator();
          thrustGain = context.createGain();
          thrustOsc.type = 'sawtooth';
          thrustOsc.frequency.value = 52;
          thrustGain.gain.value = 0.05;
          thrustOsc.connect(thrustGain);
          thrustGain.connect(master);
          thrustOsc.start();
        } else if (!on && thrustOsc !== null) {
          const osc = thrustOsc;
          const gain = thrustGain;
          thrustOsc = null;
          thrustGain = null;
          gain.gain.setValueAtTime(gain.gain.value, context.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.12);
          osc.stop(context.currentTime + 0.15);
        }
      } catch {
        thrustOsc = null;
        thrustGain = null;
      }
    },
    click() {
      note(660, 0.06, 'square', 0.08);
    },
    scan() {
      note(880, 0.5, 'sine', 0.16, 1320);
    },
    surveyTick() {
      note(520, 0.08, 'sine', 0.1);
    },
    collect() {
      note(740, 0.12, 'triangle', 0.14, 1180);
    },
    discovery() {
      phrase([[523, 0, 0.16], [659, 0.09, 0.16], [784, 0.18, 0.28]], 'triangle', 0.16);
    },
    hit() {
      note(110, 0.25, 'sawtooth', 0.22, 55);
    },
    lowFuel() {
      note(330, 0.12, 'square', 0.1, 220);
    },
    win() {
      phrase([[523, 0, 0.2], [659, 0.14, 0.2], [784, 0.28, 0.2], [1047, 0.42, 0.5]], 'triangle', 0.18);
    },
    lose() {
      phrase([[392, 0, 0.3], [311, 0.22, 0.3], [233, 0.44, 0.6]], 'sine', 0.16);
    },
  };
}
