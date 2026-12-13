/**
 * Procedural retro-arcade Web Audio synthesizer for Mini-CODM.
 * Zero external audio assets; gracefully no-ops if Web Audio is unavailable or locked.
 */
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.noiseBuffer = null;
    this._lastBotShotTime = 0;
    this._lastShellClinkTime = 0;
    this._lastFlameBurstTime = 0;
    this._lastPlaneHumTime = 0;
    this._lastAutoLootTime = 0;
    this._lastVehicleEngineTime = 0;
  }

  /**
   * Creates or resumes the Web AudioContext on first user gesture.
   */
  unlock() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        const master = this.ctx.createGain();
        master.gain.value = 0.45;

        if (typeof this.ctx.createDynamicsCompressor === 'function') {
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 18;
          comp.ratio.value = 6;
          comp.attack.value = 0.003;
          comp.release.value = 0.12;
          comp.connect(master);
          master.connect(this.ctx.destination);
          this.masterGain = comp;
        } else {
          master.connect(this.ctx.destination);
          this.masterGain = master;
        }

        this.noiseBuffer = this._createNoiseBuffer(1.0);
      }

      if (this.ctx && this.ctx.state === 'suspended') {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
    } catch (_) {
      // Gracefully ignore audio initialization failures in restricted environments
    }
  }

  _ready() {
    if (!this.ctx || !this.masterGain) return false;
    if (this.ctx.state === 'suspended') {
      const p = this.ctx.resume();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
      return false;
    }
    return this.ctx.state === 'running';
  }

  _createNoiseBuffer(durationSec) {
    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _playNoise({
    startTime,
    duration,
    gain = 0.3,
    filterType = 'bandpass',
    freqStart = 1200,
    freqEnd = 400,
    q = 1.0,
  }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, startTime);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, freqEnd),
        startTime + duration
      );
    }

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(Math.max(0.0001, gain), startTime);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }

  _playTone({
    startTime,
    duration,
    type = 'triangle',
    freqStart = 440,
    freqEnd = 220,
    gain = 0.25,
    attack = 0.002,
  }) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        startTime + duration
      );
    }

    const env = this.ctx.createGain();
    const peak = Math.max(0.0001, gain);
    if (attack > 0) {
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peak, startTime + Math.min(attack, duration * 0.4));
    } else {
      env.gain.setValueAtTime(peak, startTime);
    }
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  /**
   * Player weapon fire/slash: 'ar' | 'smg' | 'sniper' | 'shotgun' | 'lmg' | 'pistol' | 'knife',
   * with optional bespoke Mythic firing sound profile.
   */
  playShoot(weaponType = 'ar', mythicSoundProfile = null) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    if (mythicSoundProfile && this._playMythicShoot(mythicSoundProfile, weaponType, t)) {
      return;
    }

    if (weaponType === 'smg') {
      // Tight, fast high-snap
      this._playNoise({
        startTime: t,
        duration: 0.055,
        gain: 0.34,
        filterType: 'bandpass',
        freqStart: 2500,
        freqEnd: 900,
        q: 0.9,
      });
      this._playTone({
        startTime: t,
        duration: 0.048,
        type: 'square',
        freqStart: 340,
        freqEnd: 95,
        gain: 0.18,
        attack: 0.001,
      });
      this._playTone({
        startTime: t,
        duration: 0.032,
        type: 'triangle',
        freqStart: 165,
        freqEnd: 72,
        gain: 0.22,
        attack: 0.001,
      });
      return;
    }

    if (weaponType === 'sniper') {
      // Heavy booming crack + sub bass thump + crisp bolt click 250ms later
      this._playNoise({
        startTime: t,
        duration: 0.26,
        gain: 0.62,
        filterType: 'bandpass',
        freqStart: 1700,
        freqEnd: 260,
        q: 0.55,
      });
      this._playNoise({
        startTime: t,
        duration: 0.14,
        gain: 0.45,
        filterType: 'highpass',
        freqStart: 1200,
        freqEnd: 500,
        q: 0.7,
      });
      this._playTone({
        startTime: t,
        duration: 0.26,
        type: 'sine',
        freqStart: 145,
        freqEnd: 34,
        gain: 0.52,
        attack: 0.002,
      });
      this._playTone({
        startTime: t,
        duration: 0.12,
        type: 'sawtooth',
        freqStart: 240,
        freqEnd: 52,
        gain: 0.24,
        attack: 0.001,
      });

      // Mechanical bolt-action cycle click ~250ms later
      const boltT = t + 0.25;
      this._playNoise({
        startTime: boltT,
        duration: 0.04,
        gain: 0.16,
        filterType: 'bandpass',
        freqStart: 2600,
        freqEnd: 1600,
        q: 2.4,
      });
      this._playTone({
        startTime: boltT,
        duration: 0.03,
        type: 'square',
        freqStart: 1250,
        freqEnd: 780,
        gain: 0.08,
        attack: 0.001,
      });
      this._playNoise({
        startTime: boltT + 0.095,
        duration: 0.045,
        gain: 0.18,
        filterType: 'bandpass',
        freqStart: 3200,
        freqEnd: 2000,
        q: 2.2,
      });
      this._playTone({
        startTime: boltT + 0.095,
        duration: 0.035,
        type: 'triangle',
        freqStart: 1680,
        freqEnd: 1120,
        gain: 0.09,
        attack: 0.001,
      });
      return;
    }

    if (weaponType === 'shotgun') {
      // Booming low-mid shotgun blast + crisp mechanical pump rack
      this._playNoise({
        startTime: t,
        duration: 0.24,
        gain: 0.66,
        filterType: 'lowpass',
        freqStart: 2200,
        freqEnd: 280,
        q: 0.7,
      });
      this._playNoise({
        startTime: t,
        duration: 0.11,
        gain: 0.5,
        filterType: 'bandpass',
        freqStart: 1400,
        freqEnd: 420,
        q: 0.8,
      });
      this._playTone({
        startTime: t,
        duration: 0.22,
        type: 'sine',
        freqStart: 120,
        freqEnd: 30,
        gain: 0.58,
        attack: 0.001,
      });
      this._playTone({
        startTime: t,
        duration: 0.1,
        type: 'sawtooth',
        freqStart: 180,
        freqEnd: 48,
        gain: 0.26,
        attack: 0.001,
      });

      // Pump rack back + forward clack
      const pumpT = t + 0.22;
      this._playNoise({
        startTime: pumpT,
        duration: 0.065,
        gain: 0.2,
        filterType: 'bandpass',
        freqStart: 1600,
        freqEnd: 950,
        q: 2.0,
      });
      this._playTone({
        startTime: pumpT,
        duration: 0.04,
        type: 'square',
        freqStart: 640,
        freqEnd: 420,
        gain: 0.09,
        attack: 0.001,
      });
      this._playNoise({
        startTime: pumpT + 0.11,
        duration: 0.06,
        gain: 0.24,
        filterType: 'bandpass',
        freqStart: 2400,
        freqEnd: 1350,
        q: 1.9,
      });
      this._playTone({
        startTime: pumpT + 0.11,
        duration: 0.04,
        type: 'triangle',
        freqStart: 920,
        freqEnd: 540,
        gain: 0.11,
        attack: 0.001,
      });
      return;
    }

    if (weaponType === 'lmg') {
      // Heavy deep LMG thump + punchy metallic bolt clack
      this._playNoise({
        startTime: t,
        duration: 0.125,
        gain: 0.48,
        filterType: 'bandpass',
        freqStart: 1350,
        freqEnd: 310,
        q: 0.75,
      });
      this._playTone({
        startTime: t,
        duration: 0.11,
        type: 'sawtooth',
        freqStart: 175,
        freqEnd: 44,
        gain: 0.34,
        attack: 0.001,
      });
      this._playTone({
        startTime: t,
        duration: 0.08,
        type: 'sine',
        freqStart: 112,
        freqEnd: 38,
        gain: 0.38,
        attack: 0.001,
      });
      this._playTone({
        startTime: t + 0.015,
        duration: 0.025,
        type: 'square',
        freqStart: 1650,
        freqEnd: 1100,
        gain: 0.07,
        attack: 0.001,
      });
      return;
    }

    if (weaponType === 'pistol') {
      // Snappy heavy Deagle hand-cannon crack
      this._playNoise({
        startTime: t,
        duration: 0.095,
        gain: 0.48,
        filterType: 'bandpass',
        freqStart: 2300,
        freqEnd: 560,
        q: 0.85,
      });
      this._playTone({
        startTime: t,
        duration: 0.08,
        type: 'square',
        freqStart: 310,
        freqEnd: 74,
        gain: 0.26,
        attack: 0.001,
      });
      this._playTone({
        startTime: t,
        duration: 0.065,
        type: 'triangle',
        freqStart: 190,
        freqEnd: 56,
        gain: 0.32,
        attack: 0.001,
      });
      return;
    }

    if (weaponType === 'knife') {
      // Fast metallic blade slash whoosh
      this._playNoise({
        startTime: t,
        duration: 0.13,
        gain: 0.28,
        filterType: 'bandpass',
        freqStart: 2800,
        freqEnd: 650,
        q: 1.5,
      });
      this._playNoise({
        startTime: t + 0.02,
        duration: 0.09,
        gain: 0.16,
        filterType: 'highpass',
        freqStart: 3400,
        freqEnd: 1800,
        q: 1.2,
      });
      this._playTone({
        startTime: t + 0.01,
        duration: 0.08,
        type: 'sine',
        freqStart: 980,
        freqEnd: 340,
        gain: 0.09,
        attack: 0.004,
      });
      return;
    }

    // Default 'ar': punchy mid-crack + noise burst
    this._playNoise({
      startTime: t,
      duration: 0.1,
      gain: 0.44,
      filterType: 'bandpass',
      freqStart: 1650,
      freqEnd: 380,
      q: 0.8,
    });
    this._playTone({
      startTime: t,
      duration: 0.085,
      type: 'sawtooth',
      freqStart: 235,
      freqEnd: 60,
      gain: 0.22,
      attack: 0.001,
    });
    this._playTone({
      startTime: t,
      duration: 0.06,
      type: 'triangle',
      freqStart: 130,
      freqEnd: 48,
      gain: 0.28,
      attack: 0.001,
    });
  }

  /**
   * Distance-attenuated softer bot gunfire pop.
   */
  playBotShoot(distance = 20) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this._lastBotShotTime < 0.032) return;
    this._lastBotShotTime = t;

    const clamped = Math.max(0, Math.min(distance, 60));
    const norm = 1 - clamped / 60;
    if (norm <= 0.02) return;

    const vol = norm * norm * 0.22;
    const cutoff = 520 + norm * 1400;

    this._playNoise({
      startTime: t,
      duration: 0.06,
      gain: vol,
      filterType: 'lowpass',
      freqStart: cutoff,
      freqEnd: Math.max(220, cutoff * 0.45),
      q: 0.8,
    });
    this._playTone({
      startTime: t,
      duration: 0.045,
      type: 'triangle',
      freqStart: 190 + norm * 70,
      freqEnd: 65,
      gain: vol * 0.65,
      attack: 0.001,
    });
  }

  /**
   * Multi-stage mechanical reload SFX:
   * 'magOut' | 'magIn' | 'bolt' | 'pump' | 'coverOpen' | 'coverClose'.
   */
  playReloadStage(stage = 'magOut') {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    switch (stage) {
      case 'magOut':
        this._playNoise({
          startTime: t,
          duration: 0.06,
          gain: 0.2,
          filterType: 'bandpass',
          freqStart: 1550,
          freqEnd: 680,
          q: 2.1,
        });
        this._playTone({
          startTime: t,
          duration: 0.045,
          type: 'square',
          freqStart: 620,
          freqEnd: 290,
          gain: 0.11,
          attack: 0.001,
        });
        break;

      case 'magIn':
        this._playNoise({
          startTime: t,
          duration: 0.055,
          gain: 0.25,
          filterType: 'bandpass',
          freqStart: 2050,
          freqEnd: 1120,
          q: 1.8,
        });
        this._playTone({
          startTime: t,
          duration: 0.05,
          type: 'triangle',
          freqStart: 380,
          freqEnd: 860,
          gain: 0.15,
          attack: 0.001,
        });
        this._playTone({
          startTime: t + 0.025,
          duration: 0.03,
          type: 'square',
          freqStart: 1280,
          freqEnd: 920,
          gain: 0.08,
          attack: 0.001,
        });
        break;

      case 'bolt':
        this._playNoise({
          startTime: t,
          duration: 0.045,
          gain: 0.19,
          filterType: 'bandpass',
          freqStart: 2800,
          freqEnd: 1700,
          q: 2.3,
        });
        this._playTone({
          startTime: t,
          duration: 0.03,
          type: 'square',
          freqStart: 1350,
          freqEnd: 880,
          gain: 0.09,
          attack: 0.001,
        });
        this._playNoise({
          startTime: t + 0.08,
          duration: 0.045,
          gain: 0.22,
          filterType: 'bandpass',
          freqStart: 3400,
          freqEnd: 2100,
          q: 2.1,
        });
        this._playTone({
          startTime: t + 0.08,
          duration: 0.032,
          type: 'triangle',
          freqStart: 1720,
          freqEnd: 1180,
          gain: 0.1,
          attack: 0.001,
        });
        break;

      case 'pump':
        this._playNoise({
          startTime: t,
          duration: 0.065,
          gain: 0.22,
          filterType: 'bandpass',
          freqStart: 1700,
          freqEnd: 920,
          q: 2.0,
        });
        this._playTone({
          startTime: t,
          duration: 0.04,
          type: 'square',
          freqStart: 660,
          freqEnd: 410,
          gain: 0.1,
          attack: 0.001,
        });
        this._playNoise({
          startTime: t + 0.1,
          duration: 0.06,
          gain: 0.26,
          filterType: 'bandpass',
          freqStart: 2500,
          freqEnd: 1380,
          q: 1.8,
        });
        this._playTone({
          startTime: t + 0.1,
          duration: 0.042,
          type: 'triangle',
          freqStart: 940,
          freqEnd: 560,
          gain: 0.12,
          attack: 0.001,
        });
        break;

      case 'coverOpen':
        this._playNoise({
          startTime: t,
          duration: 0.085,
          gain: 0.2,
          filterType: 'bandpass',
          freqStart: 920,
          freqEnd: 1850,
          q: 2.2,
        });
        this._playTone({
          startTime: t + 0.015,
          duration: 0.055,
          type: 'sawtooth',
          freqStart: 340,
          freqEnd: 580,
          gain: 0.1,
          attack: 0.002,
        });
        break;

      case 'coverClose':
        this._playNoise({
          startTime: t,
          duration: 0.08,
          gain: 0.28,
          filterType: 'lowpass',
          freqStart: 1600,
          freqEnd: 420,
          q: 1.1,
        });
        this._playTone({
          startTime: t,
          duration: 0.065,
          type: 'triangle',
          freqStart: 260,
          freqEnd: 92,
          gain: 0.22,
          attack: 0.001,
        });
        this._playTone({
          startTime: t + 0.02,
          duration: 0.03,
          type: 'square',
          freqStart: 1450,
          freqEnd: 980,
          gain: 0.09,
          attack: 0.001,
        });
        break;

      default:
        this.playReload();
        break;
    }
  }

  /**
   * Mag-out + mag-in mechanical reload clicks (legacy single-call fallback).
   */
  playReload() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playNoise({
      startTime: t + 0.03,
      duration: 0.05,
      gain: 0.18,
      filterType: 'bandpass',
      freqStart: 1500,
      freqEnd: 750,
      q: 2.0,
    });
    this._playTone({
      startTime: t + 0.03,
      duration: 0.04,
      type: 'square',
      freqStart: 580,
      freqEnd: 310,
      gain: 0.1,
      attack: 0.001,
    });

    this._playNoise({
      startTime: t + 0.48,
      duration: 0.055,
      gain: 0.22,
      filterType: 'bandpass',
      freqStart: 1900,
      freqEnd: 1100,
      q: 1.8,
    });
    this._playTone({
      startTime: t + 0.48,
      duration: 0.045,
      type: 'triangle',
      freqStart: 420,
      freqEnd: 820,
      gain: 0.12,
      attack: 0.001,
    });

    this._playNoise({
      startTime: t + 0.72,
      duration: 0.045,
      gain: 0.16,
      filterType: 'bandpass',
      freqStart: 3000,
      freqEnd: 1800,
      q: 2.2,
    });
    this._playTone({
      startTime: t + 0.72,
      duration: 0.03,
      type: 'square',
      freqStart: 1400,
      freqEnd: 960,
      gain: 0.08,
      attack: 0.001,
    });
  }

  /**
   * Metallic empty magazine dry-fire click.
   */
  playDryFire() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playNoise({
      startTime: t,
      duration: 0.022,
      gain: 0.16,
      filterType: 'highpass',
      freqStart: 2400,
      freqEnd: 2400,
      q: 1.5,
    });
    this._playTone({
      startTime: t,
      duration: 0.024,
      type: 'square',
      freqStart: 1850,
      freqEnd: 920,
      gain: 0.11,
      attack: 0.001,
    });
  }

  /**
   * Iconic CODM crisp hitmarker tick (normal) or double higher-pitched crunchy kill confirm.
   */
  playHitmarker(isKill = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playTone({
      startTime: t,
      duration: 0.032,
      type: 'triangle',
      freqStart: isKill ? 2250 : 1950,
      freqEnd: isKill ? 1550 : 1280,
      gain: isKill ? 0.34 : 0.28,
      attack: 0.001,
    });
    this._playNoise({
      startTime: t,
      duration: 0.025,
      gain: isKill ? 0.26 : 0.2,
      filterType: 'bandpass',
      freqStart: 3400,
      freqEnd: 2200,
      q: 2.0,
    });

    if (isKill) {
      const t2 = t + 0.055;
      this._playTone({
        startTime: t2,
        duration: 0.068,
        type: 'square',
        freqStart: 2850,
        freqEnd: 1950,
        gain: 0.22,
        attack: 0.001,
      });
      this._playTone({
        startTime: t2,
        duration: 0.085,
        type: 'triangle',
        freqStart: 1420,
        freqEnd: 1180,
        gain: 0.26,
        attack: 0.001,
      });
      this._playNoise({
        startTime: t2,
        duration: 0.055,
        gain: 0.28,
        filterType: 'bandpass',
        freqStart: 4200,
        freqEnd: 1800,
        q: 1.4,
      });
    }
  }

  /**
   * Tactical slide friction whoosh.
   */
  playSlide() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playNoise({
      startTime: t,
      duration: 0.36,
      gain: 0.24,
      filterType: 'bandpass',
      freqStart: 1250,
      freqEnd: 340,
      q: 0.9,
    });
    this._playNoise({
      startTime: t,
      duration: 0.22,
      gain: 0.16,
      filterType: 'lowpass',
      freqStart: 580,
      freqEnd: 190,
      q: 0.7,
    });
    this._playTone({
      startTime: t,
      duration: 0.14,
      type: 'sine',
      freqStart: 140,
      freqEnd: 58,
      gain: 0.16,
      attack: 0.005,
    });
  }

  /**
   * Crisp kevlar/ceramic metallic armor hit tick.
   */
  playArmorHit() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playTone({
      startTime: t,
      duration: 0.048,
      type: 'triangle',
      freqStart: 1620,
      freqEnd: 1080,
      gain: 0.24,
      attack: 0.001,
    });
    this._playTone({
      startTime: t,
      duration: 0.036,
      type: 'square',
      freqStart: 2480,
      freqEnd: 1820,
      gain: 0.12,
      attack: 0.001,
    });
    this._playNoise({
      startTime: t,
      duration: 0.032,
      gain: 0.18,
      filterType: 'highpass',
      freqStart: 2800,
      freqEnd: 2000,
      q: 1.4,
    });
  }

  /**
   * Crunchy iconic CODM armor shatter!
   */
  playArmorBreak() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Sharp ceramic crack
    this._playNoise({
      startTime: t,
      duration: 0.18,
      gain: 0.42,
      filterType: 'bandpass',
      freqStart: 3800,
      freqEnd: 1100,
      q: 1.1,
    });
    this._playTone({
      startTime: t,
      duration: 0.12,
      type: 'sawtooth',
      freqStart: 1180,
      freqEnd: 320,
      gain: 0.22,
      attack: 0.001,
    });

    // Shimmering ceramic shard pings
    const shards = [
      { offset: 0.0, freq: 2950, dur: 0.065 },
      { offset: 0.035, freq: 2240, dur: 0.075 },
      { offset: 0.072, freq: 3420, dur: 0.08 },
      { offset: 0.11, freq: 1780, dur: 0.09 },
    ];
    for (const s of shards) {
      this._playTone({
        startTime: t + s.offset,
        duration: s.dur,
        type: 'square',
        freqStart: s.freq,
        freqEnd: s.freq * 0.72,
        gain: 0.13,
        attack: 0.001,
      });
    }
  }

  /**
   * Armor plate insert slide + velcro/ceramic seat click.
   */
  playPlateUp() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Plate sliding into vest pouch
    this._playNoise({
      startTime: t,
      duration: 0.18,
      gain: 0.16,
      filterType: 'bandpass',
      freqStart: 780,
      freqEnd: 1950,
      q: 1.5,
    });
    // Ceramic plate seat thump + buckle snap
    this._playTone({
      startTime: t + 0.16,
      duration: 0.08,
      type: 'triangle',
      freqStart: 220,
      freqEnd: 460,
      gain: 0.18,
      attack: 0.002,
    });
    this._playNoise({
      startTime: t + 0.17,
      duration: 0.055,
      gain: 0.2,
      filterType: 'bandpass',
      freqStart: 2600,
      freqEnd: 1500,
      q: 2.0,
    });
    this._playTone({
      startTime: t + 0.22,
      duration: 0.045,
      type: 'sine',
      freqStart: 1320,
      freqEnd: 1560,
      gain: 0.11,
      attack: 0.002,
    });
  }

  /**
   * Retro activation audio for operator class skills: 'kinetic' | 'stim' | 'uav' | 'supply'.
   */
  playClassSkill(skillId = 'kinetic') {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    if (skillId === 'kinetic') {
      // Electric overcharge shield power-up
      this._playTone({
        startTime: t,
        duration: 0.28,
        type: 'sawtooth',
        freqStart: 220,
        freqEnd: 880,
        gain: 0.18,
        attack: 0.01,
      });
      this._playTone({
        startTime: t + 0.1,
        duration: 0.26,
        type: 'triangle',
        freqStart: 587.33,
        freqEnd: 1174.66,
        gain: 0.2,
        attack: 0.008,
      });
      this._playNoise({
        startTime: t + 0.05,
        duration: 0.2,
        gain: 0.16,
        filterType: 'bandpass',
        freqStart: 1800,
        freqEnd: 4200,
        q: 2.2,
      });
      return;
    }

    if (skillId === 'stim') {
      // Pressurized injector hiss + adrenaline synth rise
      this._playNoise({
        startTime: t,
        duration: 0.22,
        gain: 0.26,
        filterType: 'highpass',
        freqStart: 3200,
        freqEnd: 1600,
        q: 1.4,
      });
      this._playTone({
        startTime: t + 0.06,
        duration: 0.14,
        type: 'square',
        freqStart: 440,
        freqEnd: 660,
        gain: 0.14,
        attack: 0.005,
      });
      this._playTone({
        startTime: t + 0.18,
        duration: 0.22,
        type: 'triangle',
        freqStart: 660,
        freqEnd: 1320,
        gain: 0.2,
        attack: 0.005,
      });
      return;
    }

    if (skillId === 'uav') {
      // Military radar sonar double-ping
      this._playNoise({
        startTime: t,
        duration: 0.08,
        gain: 0.12,
        filterType: 'bandpass',
        freqStart: 2600,
        freqEnd: 1900,
        q: 3.0,
      });
      this._playTone({
        startTime: t + 0.03,
        duration: 0.16,
        type: 'sine',
        freqStart: 1320,
        freqEnd: 1320,
        gain: 0.22,
        attack: 0.004,
      });
      this._playTone({
        startTime: t + 0.21,
        duration: 0.24,
        type: 'sine',
        freqStart: 1760,
        freqEnd: 1740,
        gain: 0.24,
        attack: 0.004,
      });
      return;
    }

    if (skillId === 'supply') {
      // Tactical ammo crate thump + resupply double chime
      this._playTone({
        startTime: t,
        duration: 0.12,
        type: 'sine',
        freqStart: 150,
        freqEnd: 52,
        gain: 0.32,
        attack: 0.002,
      });
      this._playNoise({
        startTime: t,
        duration: 0.09,
        gain: 0.22,
        filterType: 'bandpass',
        freqStart: 1400,
        freqEnd: 620,
        q: 1.5,
      });
      this._playTone({
        startTime: t + 0.11,
        duration: 0.12,
        type: 'square',
        freqStart: 523.25,
        freqEnd: 523.25,
        gain: 0.13,
        attack: 0.003,
      });
      this._playTone({
        startTime: t + 0.22,
        duration: 0.18,
        type: 'triangle',
        freqStart: 783.99,
        freqEnd: 783.99,
        gain: 0.18,
        attack: 0.003,
      });
      return;
    }

    if (skillId === 'grapple') {
      // Crisp tactical ninja latch & steel chime
      this._playTone({
        startTime: t,
        duration: 0.08,
        type: 'triangle',
        freqStart: 1240,
        freqEnd: 2180,
        gain: 0.14,
        attack: 0.002,
      });
      this._playNoise({
        startTime: t,
        duration: 0.07,
        gain: 0.12,
        filterType: 'highpass',
        freqStart: 2800,
        freqEnd: 1800,
        q: 1.8,
      });
      return;
    }

    if (skillId === 'purifier') {
      // Pilot-light igniter click + pressurized gas ignition flare
      this._playTone({
        startTime: t,
        duration: 0.03,
        type: 'square',
        freqStart: 2200,
        freqEnd: 1100,
        gain: 0.14,
        attack: 0.001,
      });
      this._playNoise({
        startTime: t + 0.03,
        duration: 0.34,
        gain: 0.32,
        filterType: 'bandpass',
        freqStart: 1400,
        freqEnd: 320,
        q: 0.9,
      });
      this._playTone({
        startTime: t + 0.03,
        duration: 0.26,
        type: 'sawtooth',
        freqStart: 190,
        freqEnd: 78,
        gain: 0.22,
        attack: 0.01,
      });
      return;
    }

    // Fallback generic retro activation chime
    this._playTone({
      startTime: t,
      duration: 0.18,
      type: 'triangle',
      freqStart: 520,
      freqEnd: 1040,
      gain: 0.2,
      attack: 0.005,
    });
  }

  /**
   * Metallic pin pull when cooking/throwing a frag grenade.
   */
  playGrenadePin() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playNoise({
      startTime: t,
      duration: 0.045,
      gain: 0.2,
      filterType: 'highpass',
      freqStart: 3200,
      freqEnd: 2400,
      q: 2.0,
    });
    this._playTone({
      startTime: t,
      duration: 0.045,
      type: 'triangle',
      freqStart: 2250,
      freqEnd: 3100,
      gain: 0.14,
      attack: 0.001,
    });
    this._playTone({
      startTime: t + 0.042,
      duration: 0.032,
      type: 'square',
      freqStart: 1620,
      freqEnd: 980,
      gain: 0.1,
      attack: 0.001,
    });
  }

  /**
   * Light dull metallic clink when a frag grenade bounces.
   */
  playGrenadeBounce() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.18;

    this._playTone({
      startTime: t,
      duration: 0.042,
      type: 'triangle',
      freqStart: 720 * jitter,
      freqEnd: 340 * jitter,
      gain: 0.16,
      attack: 0.001,
    });
    this._playNoise({
      startTime: t,
      duration: 0.032,
      gain: 0.14,
      filterType: 'bandpass',
      freqStart: 1600 * jitter,
      freqEnd: 750 * jitter,
      q: 2.2,
    });
  }

  /**
   * Punchy explosion boom + debris crackle; bigger/longer when big = true (Predator Missile).
   */
  playExplosion(big = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const subDur = big ? 0.85 : 0.48;
    const noiseDur = big ? 0.82 : 0.44;
    const gainScale = big ? 1.0 : 0.76;

    // Deep sub-bass impact shockwave
    this._playTone({
      startTime: t,
      duration: subDur,
      type: 'sine',
      freqStart: big ? 95 : 120,
      freqEnd: big ? 22 : 28,
      gain: 0.65 * gainScale,
      attack: 0.002,
    });
    this._playTone({
      startTime: t,
      duration: subDur * 0.65,
      type: 'sawtooth',
      freqStart: big ? 140 : 170,
      freqEnd: 34,
      gain: 0.34 * gainScale,
      attack: 0.001,
    });

    // Roaring lowpass blast body
    this._playNoise({
      startTime: t,
      duration: noiseDur,
      gain: 0.68 * gainScale,
      filterType: 'lowpass',
      freqStart: big ? 1900 : 1650,
      freqEnd: 130,
      q: 0.7,
    });

    // Sharp mid/high transient crackle
    this._playNoise({
      startTime: t,
      duration: big ? 0.28 : 0.16,
      gain: 0.48 * gainScale,
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 460,
      q: 0.85,
    });

    if (big) {
      // Secondary predator shockwave debris rumble
      this._playNoise({
        startTime: t + 0.16,
        duration: 0.58,
        gain: 0.38,
        filterType: 'bandpass',
        freqStart: 720,
        freqEnd: 160,
        q: 1.1,
      });
    }
  }

  /**
   * Crisp upward arcade chime when picking up BR loot.
   */
  playLootPickup() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const notes = [
      { freq: 659.25, offset: 0.0, dur: 0.065 },   // E5
      { freq: 880.0, offset: 0.055, dur: 0.07 },   // A5
      { freq: 1318.5, offset: 0.11, dur: 0.12 },   // E6
    ];
    for (const n of notes) {
      this._playTone({
        startTime: t + n.offset,
        duration: n.dur,
        type: 'triangle',
        freqStart: n.freq,
        freqEnd: n.freq * 1.02,
        gain: 0.18,
        attack: 0.002,
      });
    }
  }

  /**
   * Tactical 2-tone radio beep when a Scorestreak becomes ready.
   */
  playStreakReady() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playNoise({
      startTime: t,
      duration: 0.04,
      gain: 0.12,
      filterType: 'bandpass',
      freqStart: 2800,
      freqEnd: 2200,
      q: 2.5,
    });
    this._playTone({
      startTime: t + 0.02,
      duration: 0.09,
      type: 'square',
      freqStart: 1174.66,
      freqEnd: 1174.66,
      gain: 0.14,
      attack: 0.003,
    });
    this._playTone({
      startTime: t + 0.13,
      duration: 0.16,
      type: 'square',
      freqStart: 1567.98,
      freqEnd: 1567.98,
      gain: 0.16,
      attack: 0.003,
    });
  }

  /**
   * High-pitched turbine whirr when launching a Hunter Killer Drone.
   */
  playDroneLaunch() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playTone({
      startTime: t,
      duration: 0.36,
      type: 'sawtooth',
      freqStart: 420,
      freqEnd: 1850,
      gain: 0.16,
      attack: 0.015,
    });
    this._playTone({
      startTime: t + 0.04,
      duration: 0.32,
      type: 'triangle',
      freqStart: 640,
      freqEnd: 2300,
      gain: 0.14,
      attack: 0.015,
    });
    this._playNoise({
      startTime: t,
      duration: 0.38,
      gain: 0.2,
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 3800,
      q: 2.2,
    });
  }

  /**
   * Descending Predator Missile incoming whistle.
   */
  playMissileIncoming() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playTone({
      startTime: t,
      duration: 1.15,
      type: 'sine',
      freqStart: 1920,
      freqEnd: 340,
      gain: 0.2,
      attack: 0.04,
    });
    this._playTone({
      startTime: t + 0.05,
      duration: 1.05,
      type: 'triangle',
      freqStart: 960,
      freqEnd: 190,
      gain: 0.11,
      attack: 0.05,
    });
    this._playNoise({
      startTime: t,
      duration: 1.15,
      gain: 0.14,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 420,
      q: 1.8,
    });
  }

  /**
   * Bright CODM multi-kill / medal sting.
   */
  playMedal() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const notes = [
      { freq: 783.99, offset: 0.0, dur: 0.09 },    // G5
      { freq: 987.77, offset: 0.075, dur: 0.09 },  // B5
      { freq: 1174.66, offset: 0.15, dur: 0.22 },  // D6
    ];
    for (const n of notes) {
      this._playTone({
        startTime: t + n.offset,
        duration: n.dur,
        type: 'square',
        freqStart: n.freq,
        freqEnd: n.freq,
        gain: 0.12,
        attack: 0.003,
      });
      this._playTone({
        startTime: t + n.offset,
        duration: n.dur,
        type: 'triangle',
        freqStart: n.freq * 0.5,
        freqEnd: n.freq * 0.5,
        gain: 0.15,
        attack: 0.003,
      });
    }
  }

  /**
   * Subtle metallic brass shell casing clink on bounce.
   */
  playShellClink() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this._lastShellClinkTime < 0.045) return;
    this._lastShellClinkTime = t;

    const jitter = 0.92 + Math.random() * 0.2;
    this._playTone({
      startTime: t,
      duration: 0.045,
      type: 'sine',
      freqStart: 3650 * jitter,
      freqEnd: 2750 * jitter,
      gain: 0.045,
      attack: 0.001,
    });
    this._playTone({
      startTime: t + 0.006,
      duration: 0.035,
      type: 'triangle',
      freqStart: 5250 * jitter,
      freqEnd: 4100 * jitter,
      gain: 0.028,
      attack: 0.001,
    });
  }

  /**
   * Pressurized smoke canister pop + soft hissing steam burst.
   */
  playSmokePop() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Canister cap pop
    this._playTone({
      startTime: t,
      duration: 0.075,
      type: 'triangle',
      freqStart: 290,
      freqEnd: 88,
      gain: 0.28,
      attack: 0.002,
    });
    this._playNoise({
      startTime: t,
      duration: 0.065,
      gain: 0.22,
      filterType: 'bandpass',
      freqStart: 1600,
      freqEnd: 700,
      q: 1.4,
    });

    // Expanding pressurized smoke hiss
    this._playNoise({
      startTime: t + 0.04,
      duration: 0.68,
      gain: 0.22,
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 950,
      q: 0.85,
    });
    this._playNoise({
      startTime: t + 0.06,
      duration: 0.55,
      gain: 0.14,
      filterType: 'highpass',
      freqStart: 3000,
      freqEnd: 1800,
      q: 1.0,
    });
  }

  /**
   * Ninja Grapple Hook mechanical cable snap + ascending wind zip whoosh.
   */
  playGrappleFire() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Mechanical launcher snap
    this._playTone({
      startTime: t,
      duration: 0.045,
      type: 'square',
      freqStart: 1450,
      freqEnd: 680,
      gain: 0.18,
      attack: 0.001,
    });
    this._playNoise({
      startTime: t,
      duration: 0.05,
      gain: 0.24,
      filterType: 'bandpass',
      freqStart: 3200,
      freqEnd: 1400,
      q: 2.0,
    });

    // Ascending winch reel & zip wind whoosh
    this._playTone({
      startTime: t + 0.03,
      duration: 0.42,
      type: 'sawtooth',
      freqStart: 310,
      freqEnd: 1620,
      gain: 0.14,
      attack: 0.02,
    });
    this._playNoise({
      startTime: t + 0.04,
      duration: 0.44,
      gain: 0.26,
      filterType: 'bandpass',
      freqStart: 750,
      freqEnd: 2900,
      q: 1.5,
    });
  }

  /**
   * Warm roaring filtered noise crackle for Pyro Purifier flamethrower bursts.
   */
  playFlamethrowerBurst() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this._lastFlameBurstTime < 0.085) return;
    this._lastFlameBurstTime = t;

    const jitter = 0.9 + Math.random() * 0.22;
    // Warm roaring flame body
    this._playNoise({
      startTime: t,
      duration: 0.19,
      gain: 0.34,
      filterType: 'bandpass',
      freqStart: 760 * jitter,
      freqEnd: 260 * jitter,
      q: 0.75,
    });
    // Low burner rumble
    this._playNoise({
      startTime: t,
      duration: 0.17,
      gain: 0.26,
      filterType: 'lowpass',
      freqStart: 420 * jitter,
      freqEnd: 160,
      q: 0.9,
    });
    // High fiery crackle edge
    this._playNoise({
      startTime: t,
      duration: 0.11,
      gain: 0.14,
      filterType: 'highpass',
      freqStart: 2200 * jitter,
      freqEnd: 1400,
      q: 1.2,
    });
  }

  /**
   * Short low C-130 cargo plane prop-engine pulse (callable periodically while on plane).
   */
  playPlaneHum() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this._lastPlaneHumTime < 0.32) return;
    this._lastPlaneHumTime = t;

    this._playTone({
      startTime: t,
      duration: 0.44,
      type: 'sawtooth',
      freqStart: 76,
      freqEnd: 72,
      gain: 0.11,
      attack: 0.06,
    });
    this._playTone({
      startTime: t,
      duration: 0.44,
      type: 'triangle',
      freqStart: 114,
      freqEnd: 108,
      gain: 0.1,
      attack: 0.06,
    });
    this._playNoise({
      startTime: t,
      duration: 0.44,
      gain: 0.12,
      filterType: 'lowpass',
      freqStart: 320,
      freqEnd: 240,
      q: 0.9,
    });
  }

  /**
   * Loud canopy fabric snap + air billow whoosh when deploying BR parachute.
   */
  playParachuteOpen() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Sharp fabric canopy crack
    this._playNoise({
      startTime: t,
      duration: 0.12,
      gain: 0.42,
      filterType: 'bandpass',
      freqStart: 1750,
      freqEnd: 460,
      q: 0.9,
    });
    this._playTone({
      startTime: t,
      duration: 0.14,
      type: 'sine',
      freqStart: 148,
      freqEnd: 52,
      gain: 0.34,
      attack: 0.002,
    });

    // Big upward air-fill billow whoosh
    this._playNoise({
      startTime: t + 0.05,
      duration: 0.48,
      gain: 0.28,
      filterType: 'lowpass',
      freqStart: 980,
      freqEnd: 220,
      q: 0.8,
    });
  }

  /**
   * Soft crisp tick for auto-looted BR ammo, plates, meds, and throwables.
   */
  playAutoLoot() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this._lastAutoLootTime < 0.06) return;
    this._lastAutoLootTime = t;

    this._playTone({
      startTime: t,
      duration: 0.052,
      type: 'triangle',
      freqStart: 1240,
      freqEnd: 1760,
      gain: 0.13,
      attack: 0.002,
    });
  }

  /**
   * Tactical metallic attachment click + bright upgrade chime for weapon mods & optics.
   */
  playModEquip() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Metallic rail lock click
    this._playNoise({
      startTime: t,
      duration: 0.04,
      gain: 0.18,
      filterType: 'bandpass',
      freqStart: 2400,
      freqEnd: 1400,
      q: 2.2,
    });
    this._playTone({
      startTime: t,
      duration: 0.032,
      type: 'square',
      freqStart: 940,
      freqEnd: 620,
      gain: 0.1,
      attack: 0.001,
    });

    // Crisp 2-note upgrade chime
    this._playTone({
      startTime: t + 0.045,
      duration: 0.085,
      type: 'triangle',
      freqStart: 880,
      freqEnd: 880,
      gain: 0.16,
      attack: 0.003,
    });
    this._playTone({
      startTime: t + 0.115,
      duration: 0.14,
      type: 'triangle',
      freqStart: 1318.5,
      freqEnd: 1318.5,
      gain: 0.18,
      attack: 0.003,
    });
  }

  /**
   * Crisp CODM pre-match countdown beep (higher double-tone horn/whistle when isFinal = true).
   */
  playCountdownTick(isFinal = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    if (isFinal) {
      // Bright GO! deployment horn / double-tone chime
      this._playTone({
        startTime: t,
        duration: 0.26,
        type: 'square',
        freqStart: 1174.66,
        freqEnd: 1174.66,
        gain: 0.16,
        attack: 0.004,
      });
      this._playTone({
        startTime: t + 0.02,
        duration: 0.28,
        type: 'triangle',
        freqStart: 1567.98,
        freqEnd: 1567.98,
        gain: 0.2,
        attack: 0.004,
      });
      this._playNoise({
        startTime: t,
        duration: 0.075,
        gain: 0.16,
        filterType: 'bandpass',
        freqStart: 2800,
        freqEnd: 1600,
        q: 1.8,
      });
      return;
    }

    // Crisp 3-2-1 tactical countdown pip
    this._playTone({
      startTime: t,
      duration: 0.095,
      type: 'triangle',
      freqStart: 880,
      freqEnd: 880,
      gain: 0.18,
      attack: 0.003,
    });
    this._playTone({
      startTime: t,
      duration: 0.065,
      type: 'square',
      freqStart: 1760,
      freqEnd: 1760,
      gain: 0.06,
      attack: 0.002,
    });
  }

  /**
   * Short tactical radio squelch chime for Quick Radio Chat callouts.
   */
  playRadioChime() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playNoise({
      startTime: t,
      duration: 0.055,
      gain: 0.14,
      filterType: 'bandpass',
      freqStart: 2900,
      freqEnd: 1800,
      q: 2.6,
    });
    this._playTone({
      startTime: t + 0.015,
      duration: 0.055,
      type: 'square',
      freqStart: 1480,
      freqEnd: 1480,
      gain: 0.11,
      attack: 0.002,
    });
    this._playTone({
      startTime: t + 0.075,
      duration: 0.07,
      type: 'triangle',
      freqStart: 1960,
      freqEnd: 1960,
      gain: 0.13,
      attack: 0.002,
    });
  }

  /**
   * Throttled low ATV tactical vehicle engine rumble.
   */
  playVehicleEngine() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (t - this._lastVehicleEngineTime < 0.16) return;
    this._lastVehicleEngineTime = t;

    const jitter = 0.96 + Math.random() * 0.08;
    this._playTone({
      startTime: t,
      duration: 0.2,
      type: 'sawtooth',
      freqStart: 64 * jitter,
      freqEnd: 58 * jitter,
      gain: 0.12,
      attack: 0.02,
    });
    this._playTone({
      startTime: t,
      duration: 0.19,
      type: 'triangle',
      freqStart: 96 * jitter,
      freqEnd: 88 * jitter,
      gain: 0.1,
      attack: 0.02,
    });
    this._playNoise({
      startTime: t,
      duration: 0.18,
      gain: 0.08,
      filterType: 'lowpass',
      freqStart: 240,
      freqEnd: 160,
      q: 0.8,
    });
  }

  /**
   * Crisp 2-tone tactical ATV horn beep.
   */
  playVehicleHorn() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const honk = (offset, dur) => {
      this._playTone({
        startTime: t + offset,
        duration: dur,
        type: 'sawtooth',
        freqStart: 440,
        freqEnd: 438,
        gain: 0.14,
        attack: 0.008,
      });
      this._playTone({
        startTime: t + offset,
        duration: dur,
        type: 'square',
        freqStart: 554.37,
        freqEnd: 552,
        gain: 0.1,
        attack: 0.008,
      });
    };
    honk(0.0, 0.12);
    honk(0.15, 0.16);
  }

  /**
   * Fast metallic zipline pulley whirr + rushing wind.
   */
  playZiplineWhoosh() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Pulley latch snap
    this._playTone({
      startTime: t,
      duration: 0.04,
      type: 'square',
      freqStart: 1680,
      freqEnd: 940,
      gain: 0.14,
      attack: 0.001,
    });
    // High-speed steel cable whirr
    this._playTone({
      startTime: t + 0.02,
      duration: 0.72,
      type: 'sawtooth',
      freqStart: 520,
      freqEnd: 1480,
      gain: 0.1,
      attack: 0.04,
    });
    // Wind rush
    this._playNoise({
      startTime: t + 0.02,
      duration: 0.76,
      gain: 0.24,
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 2600,
      q: 1.3,
    });
  }

  /**
   * Futuristic ascending power-up synth for BR Skill Chip Upgrade Terminal (LV 2).
   */
  playTerminalUpgrade() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const notes = [
      { freq: 440, offset: 0.0, dur: 0.12 },
      { freq: 554.37, offset: 0.09, dur: 0.12 },
      { freq: 659.25, offset: 0.18, dur: 0.14 },
      { freq: 880, offset: 0.28, dur: 0.32 },
      { freq: 1318.5, offset: 0.3, dur: 0.34 },
    ];
    for (const n of notes) {
      this._playTone({
        startTime: t + n.offset,
        duration: n.dur,
        type: 'triangle',
        freqStart: n.freq,
        freqEnd: n.freq * 1.03,
        gain: 0.16,
        attack: 0.006,
      });
    }
    this._playNoise({
      startTime: t + 0.24,
      duration: 0.26,
      gain: 0.14,
      filterType: 'bandpass',
      freqStart: 1800,
      freqEnd: 4400,
      q: 2.0,
    });
  }

  /**
   * Crisp objective secured chime for MP Hardpoint capture.
   */
  playHardpointCapture() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playTone({
      startTime: t,
      duration: 0.1,
      type: 'square',
      freqStart: 659.25,
      freqEnd: 659.25,
      gain: 0.13,
      attack: 0.003,
    });
    this._playTone({
      startTime: t + 0.09,
      duration: 0.22,
      type: 'triangle',
      freqStart: 987.77,
      freqEnd: 987.77,
      gain: 0.2,
      attack: 0.004,
    });
  }

  /**
   * Bright arcade reward fanfare when claiming a Daily Mission.
   */
  playMissionClaim() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    const notes = [
      { freq: 587.33, offset: 0.0, dur: 0.09 },    // D5
      { freq: 739.99, offset: 0.08, dur: 0.09 },   // F#5
      { freq: 880.0, offset: 0.16, dur: 0.1 },     // A5
      { freq: 1174.66, offset: 0.25, dur: 0.3 },   // D6
    ];
    for (const n of notes) {
      this._playTone({
        startTime: t + n.offset,
        duration: n.dur,
        type: 'square',
        freqStart: n.freq,
        freqEnd: n.freq,
        gain: 0.12,
        attack: 0.003,
      });
      this._playTone({
        startTime: t + n.offset,
        duration: n.dur,
        type: 'triangle',
        freqStart: n.freq * 0.5,
        freqEnd: n.freq * 0.5,
        gain: 0.15,
        attack: 0.003,
      });
    }
  }

  /**
   * Crisp UI button click tick.
   */
  playUiClick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playTone({
      startTime: t,
      duration: 0.022,
      type: 'triangle',
      freqStart: 1520,
      freqEnd: 920,
      gain: 0.15,
      attack: 0.001,
    });
  }

  /**
   * Low impact thud when the player takes damage.
   */
  playDamageTaken() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playTone({
      startTime: t,
      duration: 0.14,
      type: 'sine',
      freqStart: 130,
      freqEnd: 42,
      gain: 0.42,
      attack: 0.002,
    });
    this._playNoise({
      startTime: t,
      duration: 0.095,
      gain: 0.26,
      filterType: 'lowpass',
      freqStart: 320,
      freqEnd: 110,
      q: 0.9,
    });
  }

  /**
   * Snappy mechanical weapon switch slide.
   */
  playWeaponSwitch() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playNoise({
      startTime: t,
      duration: 0.075,
      gain: 0.15,
      filterType: 'bandpass',
      freqStart: 850,
      freqEnd: 2400,
      q: 1.6,
    });
    this._playTone({
      startTime: t + 0.05,
      duration: 0.035,
      type: 'triangle',
      freqStart: 980,
      freqEnd: 620,
      gain: 0.1,
      attack: 0.001,
    });
  }

  /**
   * Short retro arcade victory fanfare or defeat cadence.
   */
  playMatchEnd(playerWon = true) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    if (playerWon) {
      const notes = [
        { freq: 523.25, offset: 0.0, dur: 0.11 },   // C5
        { freq: 659.25, offset: 0.11, dur: 0.11 },  // E5
        { freq: 783.99, offset: 0.22, dur: 0.11 },  // G5
        { freq: 1046.5, offset: 0.34, dur: 0.38 },  // C6
      ];
      for (const n of notes) {
        this._playTone({
          startTime: t + n.offset,
          duration: n.dur,
          type: 'square',
          freqStart: n.freq,
          freqEnd: n.freq,
          gain: 0.14,
          attack: 0.005,
        });
        this._playTone({
          startTime: t + n.offset,
          duration: n.dur,
          type: 'triangle',
          freqStart: n.freq * 0.5,
          freqEnd: n.freq * 0.5,
          gain: 0.16,
          attack: 0.005,
        });
      }
      this._playTone({
        startTime: t + 0.34,
        duration: 0.38,
        type: 'triangle',
        freqStart: 783.99,
        freqEnd: 783.99,
        gain: 0.14,
        attack: 0.008,
      });
    } else {
      const notes = [
        { freq: 392.0, offset: 0.0, dur: 0.16 },    // G4
        { freq: 349.23, offset: 0.16, dur: 0.16 },  // F4
        { freq: 311.13, offset: 0.32, dur: 0.18 },  // Eb4
        { freq: 261.63, offset: 0.5, dur: 0.42 },   // C4
      ];
      for (const n of notes) {
        this._playTone({
          startTime: t + n.offset,
          duration: n.dur,
          type: 'sawtooth',
          freqStart: n.freq,
          freqEnd: n.freq * 0.96,
          gain: 0.12,
          attack: 0.008,
        });
        this._playTone({
          startTime: t + n.offset,
          duration: n.dur,
          type: 'triangle',
          freqStart: n.freq * 0.5,
          freqEnd: n.freq * 0.48,
          gain: 0.16,
          attack: 0.008,
        });
      }
    }
  }

  /**
   * Rhythmic low helicopter rotor chop pulse (called periodically while flying Chopper).
   */
  playChopperRotor() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._playNoise({
      startTime: t,
      duration: 0.09,
      gain: 0.12,
      filterType: 'lowpass',
      freqStart: 220,
      freqEnd: 110,
      q: 1.1,
    });
    this._playTone({
      startTime: t,
      duration: 0.075,
      type: 'triangle',
      freqStart: 72,
      freqEnd: 46,
      gain: 0.11,
      attack: 0.004,
    });
  }

  /**
   * Sharp pyrotechnic pop + hiss for Chopper countermeasure flares.
   */
  playFlarePop() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const off = i * 0.065;
      this._playNoise({
        startTime: t + off,
        duration: 0.16,
        gain: 0.22,
        filterType: 'bandpass',
        freqStart: 2800,
        freqEnd: 900,
        q: 1.2,
      });
      this._playTone({
        startTime: t + off,
        duration: 0.06,
        type: 'square',
        freqStart: 620,
        freqEnd: 180,
        gain: 0.14,
        attack: 0.002,
      });
    }
  }

  /**
   * Crisp snow/edge carve swoosh for Snowboard deploy, carve & trick landing.
   */
  playSnowboardCarve(isTrick = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._playNoise({
      startTime: t,
      duration: isTrick ? 0.28 : 0.18,
      gain: isTrick ? 0.22 : 0.14,
      filterType: 'highpass',
      freqStart: isTrick ? 1400 : 2100,
      freqEnd: 650,
      q: 1.0,
    });
    if (isTrick) {
      this._playTone({
        startTime: t,
        duration: 0.16,
        type: 'triangle',
        freqStart: 520,
        freqEnd: 980,
        gain: 0.16,
        attack: 0.004,
      });
    }
  }

  /**
   * Bright magenta CODM Arsenal Loadout Drop open/claim chime.
   */
  playArsenalOpen() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    const freqs = [587.33, 880.0, 1174.66];
    freqs.forEach((f, idx) => {
      this._playTone({
        startTime: t + idx * 0.06,
        duration: 0.16,
        type: 'triangle',
        freqStart: f,
        freqEnd: f * 1.02,
        gain: 0.18,
        attack: 0.004,
      });
    });
  }

  /**
   * Crisp cash-register / vending dispense chime for Black Market Buy Station purchases.
   */
  playBuyItem() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._playTone({
      startTime: t,
      duration: 0.09,
      type: 'triangle',
      freqStart: 880,
      freqEnd: 1175,
      gain: 0.18,
      attack: 0.003,
    });
    this._playTone({
      startTime: t + 0.075,
      duration: 0.16,
      type: 'sine',
      freqStart: 1318.5,
      freqEnd: 1567.98,
      gain: 0.2,
      attack: 0.003,
    });
  }

  /**
   * Tactical 3D World Ping chirp (enemy = sharp double alert, loot = bright gold chime, move = cyan sonar).
   */
  playPing(kind = 'move') {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    if (kind === 'enemy') {
      this._playTone({
        startTime: t,
        duration: 0.07,
        type: 'sawtooth',
        freqStart: 920,
        freqEnd: 740,
        gain: 0.16,
        attack: 0.002,
      });
      this._playTone({
        startTime: t + 0.085,
        duration: 0.09,
        type: 'sawtooth',
        freqStart: 1120,
        freqEnd: 880,
        gain: 0.18,
        attack: 0.002,
      });
    } else if (kind === 'loot') {
      this._playTone({
        startTime: t,
        duration: 0.11,
        type: 'triangle',
        freqStart: 1046.5,
        freqEnd: 1396.9,
        gain: 0.16,
        attack: 0.003,
      });
    } else {
      this._playTone({
        startTime: t,
        duration: 0.11,
        type: 'sine',
        freqStart: 784,
        freqEnd: 1174.66,
        gain: 0.15,
        attack: 0.003,
      });
    }
  }

  /**
   * Search & Destroy C4 countdown beep (higher pitch when urgent).
   */
  playBombBeep(urgent = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._playTone({
      startTime: t,
      duration: urgent ? 0.055 : 0.08,
      type: 'square',
      freqStart: urgent ? 1980 : 1520,
      freqEnd: urgent ? 1960 : 1500,
      gain: urgent ? 0.15 : 0.11,
      attack: 0.001,
    });
  }

  /**
   * Search & Destroy bomb armed keypad confirm chirp.
   */
  playBombPlant() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    [660, 880, 1320].forEach((f, idx) => {
      this._playTone({
        startTime: t + idx * 0.065,
        duration: 0.1,
        type: 'square',
        freqStart: f,
        freqEnd: f,
        gain: 0.15,
        attack: 0.002,
      });
    });
  }

  /**
   * Search & Destroy bomb disarmed downward relief chime.
   */
  playBombDefuse() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    [1046.5, 784, 523.25].forEach((f, idx) => {
      this._playTone({
        startTime: t + idx * 0.075,
        duration: 0.14,
        type: 'triangle',
        freqStart: f,
        freqEnd: f * 0.98,
        gain: 0.18,
        attack: 0.003,
      });
    });
  }

  /**
   * Trap Master electric shock arc crackle.
   */
  playElectricShock() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._playNoise({
      startTime: t,
      duration: 0.22,
      gain: 0.28,
      filterType: 'bandpass',
      freqStart: 3200,
      freqEnd: 950,
      q: 1.8,
    });
    this._playTone({
      startTime: t,
      duration: 0.18,
      type: 'sawtooth',
      freqStart: 420,
      freqEnd: 115,
      gain: 0.22,
      attack: 0.002,
    });
  }

  /**
   * Airborne Ejection Launch Pad pneumatic whoosh + sky thrust.
   */
  playAirborneLaunch() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._playNoise({
      startTime: t,
      duration: 0.42,
      gain: 0.34,
      filterType: 'bandpass',
      freqStart: 380,
      freqEnd: 2400,
      q: 0.8,
    });
    this._playTone({
      startTime: t,
      duration: 0.36,
      type: 'triangle',
      freqStart: 130,
      freqEnd: 560,
      gain: 0.28,
      attack: 0.01,
    });
  }

  /**
   * Poltergeist Active Camo optical cloak shimmer sweep.
   */
  playCloakToggle(active = true) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._playTone({
      startTime: t,
      duration: 0.26,
      type: 'sine',
      freqStart: active ? 260 : 920,
      freqEnd: active ? 1040 : 280,
      gain: 0.18,
      attack: 0.01,
    });
    this._playNoise({
      startTime: t,
      duration: 0.22,
      gain: 0.12,
      filterType: 'highpass',
      freqStart: active ? 1800 : 2600,
      freqEnd: active ? 3600 : 1200,
      q: 1.2,
    });
  }

  /**
   * Synthesizes 12 bespoke per-gun Mythic firing sound signatures.
   */
  _playMythicShoot(profile, weaponType, t) {
    switch (profile) {
      case 'solar_cannon':
        // Solaris Sovereign (M4-PX): blazing solar bass punch + golden harmonic shimmer
        this._playNoise({ startTime: t, duration: 0.11, gain: 0.42, filterType: 'bandpass', freqStart: 1950, freqEnd: 460, q: 0.85 });
        this._playTone({ startTime: t, duration: 0.095, type: 'sawtooth', freqStart: 310, freqEnd: 72, gain: 0.26, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.075, type: 'triangle', freqStart: 1180, freqEnd: 520, gain: 0.13, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.07, type: 'sine', freqStart: 138, freqEnd: 44, gain: 0.30, attack: 0.001 });
        return true;

      case 'dragon_roar':
        // Crimson Eclipse (AK-47): fiery low-mid growl + aggressive metallic crack
        this._playNoise({ startTime: t, duration: 0.13, gain: 0.46, filterType: 'bandpass', freqStart: 1450, freqEnd: 290, q: 0.9 });
        this._playTone({ startTime: t, duration: 0.12, type: 'sawtooth', freqStart: 195, freqEnd: 46, gain: 0.32, attack: 0.001 });
        this._playTone({ startTime: t + 0.008, duration: 0.09, type: 'square', freqStart: 420, freqEnd: 110, gain: 0.14, attack: 0.002 });
        return true;

      case 'astral_pulse':
        // Astral Seraph (M13): crystalline celestial chime transient + rapid energy pulse
        this._playNoise({ startTime: t, duration: 0.085, gain: 0.34, filterType: 'highpass', freqStart: 1850, freqEnd: 750, q: 1.0 });
        this._playTone({ startTime: t, duration: 0.09, type: 'sine', freqStart: 1760, freqEnd: 880, gain: 0.14, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.065, type: 'triangle', freqStart: 420, freqEnd: 120, gain: 0.24, attack: 0.001 });
        return true;

      case 'plasma_coil':
        // Neon Phantom (MP5-PX): tight neon plasma coil snap + high-tech magnetic chirp
        this._playNoise({ startTime: t, duration: 0.055, gain: 0.30, filterType: 'bandpass', freqStart: 3200, freqEnd: 1100, q: 1.3 });
        this._playTone({ startTime: t, duration: 0.055, type: 'square', freqStart: 780, freqEnd: 190, gain: 0.17, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.04, type: 'sine', freqStart: 1480, freqEnd: 620, gain: 0.11, attack: 0.001 });
        return true;

      case 'turbine_shred':
        // Vortex Viper (Fennec): ultra-fast twin-turbine electric shredder snap
        this._playNoise({ startTime: t, duration: 0.045, gain: 0.28, filterType: 'bandpass', freqStart: 3600, freqEnd: 1400, q: 1.6 });
        this._playTone({ startTime: t, duration: 0.042, type: 'sawtooth', freqStart: 920, freqEnd: 260, gain: 0.16, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.036, type: 'triangle', freqStart: 1820, freqEnd: 940, gain: 0.09, attack: 0.001 });
        return true;

      case 'void_pulse':
        // Abyssal Horizon (CBR4): deep hollow sub-void resonance + dark laser snap
        this._playNoise({ startTime: t, duration: 0.075, gain: 0.28, filterType: 'bandpass', freqStart: 1400, freqEnd: 340, q: 1.8 });
        this._playTone({ startTime: t, duration: 0.08, type: 'sine', freqStart: 220, freqEnd: 52, gain: 0.32, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.06, type: 'triangle', freqStart: 640, freqEnd: 180, gain: 0.14, attack: 0.001 });
        return true;

      case 'railgun_blast':
        // Hyperion Rail (DL Q33): massive hyper-velocity railgun crack + celestial discharge + bolt chime
        this._playNoise({ startTime: t, duration: 0.28, gain: 0.62, filterType: 'bandpass', freqStart: 2400, freqEnd: 320, q: 0.7 });
        this._playTone({ startTime: t, duration: 0.30, type: 'sine', freqStart: 185, freqEnd: 32, gain: 0.56, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.18, type: 'sawtooth', freqStart: 1320, freqEnd: 140, gain: 0.22, attack: 0.001 });
        this._playTone({ startTime: t + 0.015, duration: 0.20, type: 'sine', freqStart: 2100, freqEnd: 980, gain: 0.11, attack: 0.002 });
        // Mythic energy bolt cycle ~250ms later
        this._playTone({ startTime: t + 0.25, duration: 0.045, type: 'triangle', freqStart: 1480, freqEnd: 920, gain: 0.09, attack: 0.001 });
        this._playTone({ startTime: t + 0.34, duration: 0.05, type: 'sine', freqStart: 1960, freqEnd: 1320, gain: 0.10, attack: 0.001 });
        return true;

      case 'cryo_crack':
        // Glacial Valkyrie (Locus): sub-zero crystal shatter rifle crack + frost sub-boom + ice bolt
        this._playNoise({ startTime: t, duration: 0.24, gain: 0.54, filterType: 'highpass', freqStart: 1800, freqEnd: 480, q: 0.9 });
        this._playTone({ startTime: t, duration: 0.25, type: 'sine', freqStart: 160, freqEnd: 36, gain: 0.48, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.14, type: 'triangle', freqStart: 2640, freqEnd: 1320, gain: 0.16, attack: 0.001 });
        this._playTone({ startTime: t + 0.03, duration: 0.12, type: 'sine', freqStart: 3120, freqEnd: 1960, gain: 0.10, attack: 0.001 });
        this._playTone({ startTime: t + 0.24, duration: 0.045, type: 'sine', freqStart: 2200, freqEnd: 1580, gain: 0.09, attack: 0.001 });
        return true;

      case 'hellforge_boom':
        // Titan Hellforge (KRM-262): volcanic furnace blast + roaring molten pump rack
        this._playNoise({ startTime: t, duration: 0.28, gain: 0.68, filterType: 'lowpass', freqStart: 2400, freqEnd: 220, q: 0.8 });
        this._playTone({ startTime: t, duration: 0.25, type: 'sine', freqStart: 110, freqEnd: 26, gain: 0.60, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.16, type: 'sawtooth', freqStart: 240, freqEnd: 42, gain: 0.30, attack: 0.001 });
        this._playNoise({ startTime: t + 0.22, duration: 0.08, gain: 0.22, filterType: 'bandpass', freqStart: 1800, freqEnd: 880, q: 2.0 });
        this._playTone({ startTime: t + 0.32, duration: 0.05, type: 'triangle', freqStart: 880, freqEnd: 460, gain: 0.12, attack: 0.001 });
        return true;

      case 'acid_cannon':
        // Toxic Leviathan (RPD-PX): heavy bio-plasma thump + corrosive acid hiss
        this._playNoise({ startTime: t, duration: 0.14, gain: 0.44, filterType: 'bandpass', freqStart: 2200, freqEnd: 520, q: 1.5 });
        this._playTone({ startTime: t, duration: 0.11, type: 'sawtooth', freqStart: 155, freqEnd: 42, gain: 0.34, attack: 0.001 });
        this._playTone({ startTime: t + 0.015, duration: 0.08, type: 'sine', freqStart: 540, freqEnd: 210, gain: 0.14, attack: 0.002 });
        return true;

      case 'aegis_crack':
        // Gilded Aegis (Deagle): royal resonant golden hand-cannon crack + bell chime
        this._playNoise({ startTime: t, duration: 0.10, gain: 0.46, filterType: 'bandpass', freqStart: 2500, freqEnd: 640, q: 0.9 });
        this._playTone({ startTime: t, duration: 0.09, type: 'square', freqStart: 360, freqEnd: 82, gain: 0.24, attack: 0.001 });
        this._playTone({ startTime: t, duration: 0.11, type: 'sine', freqStart: 1560, freqEnd: 1040, gain: 0.13, attack: 0.001 });
        return true;

      case 'spectral_slash':
        // Spectral Ronin (Knife): neon cyber-katana whisper-clang + shimmering resonant steel ring
        this._playNoise({ startTime: t, duration: 0.15, gain: 0.30, filterType: 'bandpass', freqStart: 3600, freqEnd: 820, q: 1.8 });
        this._playTone({ startTime: t, duration: 0.18, type: 'sine', freqStart: 2040, freqEnd: 1180, gain: 0.14, attack: 0.003 });
        this._playTone({ startTime: t + 0.015, duration: 0.14, type: 'triangle', freqStart: 1280, freqEnd: 560, gain: 0.12, attack: 0.002 });
        return true;

      default:
        return false;
    }
  }

  /**
   * Synthesizes 8 distinct Mythic elimination / kill-effect sounds.
   */
  playMythicKillEffect(killEffect = 'solar_nova') {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    let key = String(killEffect || 'solar_nova').toLowerCase();
    if (key === 'lotus_flames' || key === 'glorious_blaze') key = 'solar_nova';
    else if (key === 'morningstar') key = 'dragon_pyre';
    else if (key === 'darkmatter') key = 'astral_pillar';
    else if (key === 'radiance') key = 'cyber_derez';
    else if (key === 'zealot') key = 'toxic_melt';

    switch (key) {
      case 'dragon_pyre':
        // Fierce fiery vortex whoosh + resonant crimson dragon roar
        this._playNoise({ startTime: t, duration: 0.42, gain: 0.38, filterType: 'bandpass', freqStart: 620, freqEnd: 1900, q: 1.1 });
        this._playTone({ startTime: t, duration: 0.38, type: 'sawtooth', freqStart: 190, freqEnd: 68, gain: 0.26, attack: 0.015 });
        this._playTone({ startTime: t + 0.06, duration: 0.28, type: 'triangle', freqStart: 520, freqEnd: 240, gain: 0.16, attack: 0.01 });
        break;

      case 'astral_pillar':
        // Celestial sky-beam harmonic chord + thunder bass drop
        this._playTone({ startTime: t, duration: 0.36, type: 'sine', freqStart: 150, freqEnd: 38, gain: 0.42, attack: 0.004 });
        this._playTone({ startTime: t + 0.02, duration: 0.32, type: 'triangle', freqStart: 880, freqEnd: 1320, gain: 0.15, attack: 0.01 });
        this._playTone({ startTime: t + 0.05, duration: 0.34, type: 'sine', freqStart: 1320, freqEnd: 1760, gain: 0.12, attack: 0.01 });
        this._playNoise({ startTime: t, duration: 0.26, gain: 0.24, filterType: 'highpass', freqStart: 2200, freqEnd: 900, q: 1.0 });
        break;

      case 'cyber_derez':
        // Glitching digital derez arpeggio + static shatter
        this._playNoise({ startTime: t, duration: 0.22, gain: 0.26, filterType: 'bandpass', freqStart: 3200, freqEnd: 900, q: 2.0 });
        this._playTone({ startTime: t, duration: 0.07, type: 'square', freqStart: 1560, freqEnd: 1040, gain: 0.14, attack: 0.001 });
        this._playTone({ startTime: t + 0.065, duration: 0.07, type: 'square', freqStart: 1180, freqEnd: 780, gain: 0.13, attack: 0.001 });
        this._playTone({ startTime: t + 0.13, duration: 0.11, type: 'square', freqStart: 2080, freqEnd: 620, gain: 0.12, attack: 0.001 });
        break;

      case 'plasma_storm':
        // Crackling rapid electric arc zaps + sub discharge
        this._playTone({ startTime: t, duration: 0.22, type: 'sine', freqStart: 180, freqEnd: 50, gain: 0.32, attack: 0.002 });
        for (let i = 0; i < 4; i++) {
          this._playNoise({
            startTime: t + i * 0.055,
            duration: 0.045,
            gain: 0.22 - i * 0.03,
            filterType: 'bandpass',
            freqStart: 2800 + i * 350,
            freqEnd: 1100,
            q: 2.8,
          });
        }
        break;

      case 'void_implosion':
        // Inward pitch vacuum suck -> deep black-hole bass implosion
        this._playTone({ startTime: t, duration: 0.22, type: 'sine', freqStart: 540, freqEnd: 110, gain: 0.22, attack: 0.02 });
        this._playNoise({ startTime: t, duration: 0.20, gain: 0.18, filterType: 'bandpass', freqStart: 600, freqEnd: 2400, q: 2.2 });
        this._playTone({ startTime: t + 0.22, duration: 0.32, type: 'sine', freqStart: 135, freqEnd: 28, gain: 0.50, attack: 0.003 });
        this._playNoise({ startTime: t + 0.22, duration: 0.20, gain: 0.32, filterType: 'lowpass', freqStart: 1600, freqEnd: 240, q: 1.0 });
        break;

      case 'cryo_shatter':
        // Cascading high-pitched crystalline ice shatter chimes
        this._playNoise({ startTime: t, duration: 0.20, gain: 0.28, filterType: 'highpass', freqStart: 3200, freqEnd: 1600, q: 1.5 });
        this._playTone({ startTime: t, duration: 0.14, type: 'sine', freqStart: 2960, freqEnd: 2240, gain: 0.16, attack: 0.001 });
        this._playTone({ startTime: t + 0.05, duration: 0.16, type: 'triangle', freqStart: 3520, freqEnd: 1960, gain: 0.14, attack: 0.001 });
        this._playTone({ startTime: t + 0.11, duration: 0.18, type: 'sine', freqStart: 2480, freqEnd: 1480, gain: 0.12, attack: 0.001 });
        break;

      case 'toxic_melt':
        // Bubbling corrosive acid hiss + resonant dissolve sweep
        this._playNoise({ startTime: t, duration: 0.38, gain: 0.30, filterType: 'bandpass', freqStart: 1800, freqEnd: 460, q: 2.2 });
        this._playTone({ startTime: t, duration: 0.12, type: 'sine', freqStart: 380, freqEnd: 620, gain: 0.16, attack: 0.005 });
        this._playTone({ startTime: t + 0.10, duration: 0.14, type: 'sine', freqStart: 310, freqEnd: 540, gain: 0.14, attack: 0.005 });
        this._playTone({ startTime: t + 0.20, duration: 0.16, type: 'triangle', freqStart: 240, freqEnd: 110, gain: 0.18, attack: 0.005 });
        break;

      case 'solar_nova':
      default:
        // Blazing solar supernova boom + golden harmonic ring
        this._playTone({ startTime: t, duration: 0.34, type: 'sine', freqStart: 145, freqEnd: 34, gain: 0.44, attack: 0.003 });
        this._playNoise({ startTime: t, duration: 0.30, gain: 0.34, filterType: 'lowpass', freqStart: 2200, freqEnd: 340, q: 0.9 });
        this._playTone({ startTime: t + 0.03, duration: 0.28, type: 'triangle', freqStart: 1046, freqEnd: 1568, gain: 0.14, attack: 0.006 });
        break;
    }
  }

  /**
   * Short crisp procedural audio cues for all 6 articulated 3D operator emotes.
   */
  playEmoteSfx(emoteId = 'salute') {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    switch (emoteId) {
      case 'salute':
        // Crisp tactical boot click + confident 2-note brass bugle snap
        this._playNoise({ startTime: t, duration: 0.04, gain: 0.18, filterType: 'bandpass', freqStart: 1800, freqEnd: 900, q: 2.0 });
        this._playTone({ startTime: t + 0.04, duration: 0.11, type: 'triangle', freqStart: 523.25, freqEnd: 523.25, gain: 0.16, attack: 0.005 });
        this._playTone({ startTime: t + 0.16, duration: 0.22, type: 'triangle', freqStart: 783.99, freqEnd: 783.99, gain: 0.18, attack: 0.005 });
        break;

      case 'groove': {
        // Catchy upbeat 4-beat retro funk/synth groove riff
        const notes = [261.63, 329.63, 392.0, 523.25, 440.0, 523.25];
        for (let i = 0; i < notes.length; i++) {
          this._playTone({
            startTime: t + i * 0.14,
            duration: 0.11,
            type: i % 2 === 0 ? 'square' : 'triangle',
            freqStart: notes[i],
            freqEnd: notes[i] * 1.02,
            gain: 0.11,
            attack: 0.004,
          });
        }
        break;
      }

      case 'mic_drop':
        // Flex whoosh -> dramatic mic drop bass thud + crisp ring
        this._playNoise({ startTime: t, duration: 0.10, gain: 0.16, filterType: 'bandpass', freqStart: 900, freqEnd: 1600, q: 1.4 });
        this._playTone({ startTime: t + 0.36, duration: 0.28, type: 'sine', freqStart: 130, freqEnd: 34, gain: 0.36, attack: 0.003 });
        this._playTone({ startTime: t + 0.38, duration: 0.16, type: 'sine', freqStart: 1920, freqEnd: 1840, gain: 0.08, attack: 0.004 });
        break;

      case 'katana_spin':
        // Dual rapid blade flourish whooshes + steel chime
        this._playNoise({ startTime: t, duration: 0.14, gain: 0.24, filterType: 'bandpass', freqStart: 3200, freqEnd: 780, q: 1.6 });
        this._playNoise({ startTime: t + 0.18, duration: 0.16, gain: 0.26, filterType: 'bandpass', freqStart: 3600, freqEnd: 920, q: 1.6 });
        this._playTone({ startTime: t + 0.26, duration: 0.22, type: 'sine', freqStart: 2240, freqEnd: 1680, gain: 0.11, attack: 0.003 });
        break;

      case 'backflip':
        // Upward spring whoosh + mid-air spin rush + clean landing thud
        this._playTone({ startTime: t, duration: 0.22, type: 'triangle', freqStart: 180, freqEnd: 620, gain: 0.20, attack: 0.008 });
        this._playNoise({ startTime: t + 0.08, duration: 0.28, gain: 0.20, filterType: 'bandpass', freqStart: 900, freqEnd: 2200, q: 1.2 });
        this._playTone({ startTime: t + 0.62, duration: 0.16, type: 'sine', freqStart: 115, freqEnd: 42, gain: 0.28, attack: 0.002 });
        break;

      case 'holo_gg': {
        // Sparkling ascending holographic GG victory chord fanfare
        const chord = [523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < chord.length; i++) {
          this._playTone({
            startTime: t + i * 0.075,
            duration: 0.34,
            type: 'sine',
            freqStart: chord[i],
            freqEnd: chord[i] * 1.01,
            gain: 0.14,
            attack: 0.008,
          });
        }
        break;
      }

      default:
        break;
    }
  }

  /**
   * Crisp high metallic steel plate ring for the Firing Range targets.
   * Higher bright harmonic ping on headshot.
   */
  playSteelTargetDing(isHeadshot = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    // Sharp metallic striker transient
    this._playNoise({
      startTime: t,
      duration: 0.022,
      gain: isHeadshot ? 0.24 : 0.18,
      filterType: 'highpass',
      freqStart: isHeadshot ? 4200 : 3200,
      freqEnd: isHeadshot ? 5800 : 4400,
      q: 1.4,
    });

    if (isHeadshot) {
      // Bright high-pitched double-ring steel ping (dink + overtone shimmer)
      this._playTone({ startTime: t, duration: 0.34, type: 'sine', freqStart: 2480, freqEnd: 2440, gain: 0.26, attack: 0.002 });
      this._playTone({ startTime: t, duration: 0.26, type: 'triangle', freqStart: 3920, freqEnd: 3860, gain: 0.14, attack: 0.002 });
      this._playTone({ startTime: t + 0.012, duration: 0.42, type: 'sine', freqStart: 5280, freqEnd: 5190, gain: 0.10, attack: 0.003 });
    } else {
      // Classic resonant steel plate clang/ding
      this._playTone({ startTime: t, duration: 0.28, type: 'sine', freqStart: 1680, freqEnd: 1650, gain: 0.24, attack: 0.002 });
      this._playTone({ startTime: t, duration: 0.20, type: 'triangle', freqStart: 2790, freqEnd: 2740, gain: 0.11, attack: 0.002 });
      this._playTone({ startTime: t + 0.006, duration: 0.16, type: 'sine', freqStart: 3640, freqEnd: 3580, gain: 0.07, attack: 0.002 });
    }
  }

  /**
   * Sharp CODM tactical ping chirp:
   * - 'enemy': urgent double-beep
   * - 'loot': bright chime
   * - 'move': clean sonar tick
   */
  playPingMarker(kind = 'move') {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    if (kind === 'enemy') {
      // Urgent tactical red-alert double-beep
      this._playTone({ startTime: t, duration: 0.065, type: 'square', freqStart: 1320, freqEnd: 1240, gain: 0.15, attack: 0.002 });
      this._playTone({ startTime: t + 0.085, duration: 0.085, type: 'square', freqStart: 1580, freqEnd: 1480, gain: 0.17, attack: 0.002 });
      this._playTone({ startTime: t + 0.085, duration: 0.10, type: 'triangle', freqStart: 790, freqEnd: 740, gain: 0.10, attack: 0.002 });
    } else if (kind === 'loot') {
      // Bright sparkling supply/loot chime
      this._playTone({ startTime: t, duration: 0.14, type: 'sine', freqStart: 1174.66, freqEnd: 1174.66, gain: 0.16, attack: 0.003 });
      this._playTone({ startTime: t + 0.065, duration: 0.24, type: 'sine', freqStart: 1760.0, freqEnd: 1775.0, gain: 0.18, attack: 0.003 });
      this._playTone({ startTime: t + 0.075, duration: 0.22, type: 'triangle', freqStart: 2349.32, freqEnd: 2349.32, gain: 0.08, attack: 0.004 });
    } else {
      // Clean tactical sonar move/waypoint tick
      this._playNoise({ startTime: t, duration: 0.018, gain: 0.10, filterType: 'bandpass', freqStart: 2600, freqEnd: 1900, q: 2.2 });
      this._playTone({ startTime: t, duration: 0.11, type: 'sine', freqStart: 1046.5, freqEnd: 1318.5, gain: 0.16, attack: 0.002 });
      this._playTone({ startTime: t + 0.03, duration: 0.16, type: 'triangle', freqStart: 2093.0, freqEnd: 2060.0, gain: 0.06, attack: 0.003 });
    }
  }

  /**
   * Quick crisp mechanical roulette tick for Lucky Draw / Crate spin animation.
   */
  playCrateSpinTick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    this._playNoise({
      startTime: t,
      duration: 0.018,
      gain: 0.16,
      filterType: 'bandpass',
      freqStart: 3400,
      freqEnd: 2200,
      q: 2.4,
    });
    this._playTone({
      startTime: t,
      duration: 0.032,
      type: 'triangle',
      freqStart: 1280,
      freqEnd: 680,
      gain: 0.14,
      attack: 0.001,
    });
  }

  /**
   * Dramatic crate / CP store reward fanfare (epic mythic chord on high-rarity unlock).
   */
  playCrateUnlock(isMythic = false) {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;

    if (isMythic) {
      // Deep cinematic bass boom + shimmering ascending mythic major-9th fanfare
      this._playTone({ startTime: t, duration: 0.55, type: 'sine', freqStart: 110, freqEnd: 41.2, gain: 0.36, attack: 0.006 });
      this._playNoise({ startTime: t, duration: 0.28, gain: 0.20, filterType: 'bandpass', freqStart: 1200, freqEnd: 4200, q: 1.1 });

      const chord = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      for (let i = 0; i < chord.length; i++) {
        this._playTone({
          startTime: t + 0.04 + i * 0.055,
          duration: 0.65 - i * 0.04,
          type: i % 2 === 0 ? 'triangle' : 'sine',
          freqStart: chord[i],
          freqEnd: chord[i] * 1.008,
          gain: 0.15,
          attack: 0.008,
        });
      }
      // Crystalline high crown chime
      this._playTone({ startTime: t + 0.36, duration: 0.55, type: 'sine', freqStart: 2093.0, freqEnd: 2110.0, gain: 0.11, attack: 0.01 });
    } else {
      // Crisp rewarding standard store / crate unlock chime
      this._playNoise({ startTime: t, duration: 0.08, gain: 0.12, filterType: 'bandpass', freqStart: 1800, freqEnd: 3200, q: 1.5 });
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        this._playTone({
          startTime: t + i * 0.06,
          duration: 0.34,
          type: i === notes.length - 1 ? 'triangle' : 'sine',
          freqStart: notes[i],
          freqEnd: notes[i] * 1.005,
          gain: 0.15,
          attack: 0.005,
        });
      }
    }
  }
}
