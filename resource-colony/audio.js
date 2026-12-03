/**
 * audio.js
 * Hybrid Web Audio API synthesizer + WAV asset player for zero-dependency local sound & ambient audio.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    class AudioManager {
        constructor(storage) {
            this.storage = storage;
            this.ctx = null;
            this.masterGain = null;
            this.sfxGain = null;
            this.ambientGain = null;
            this.envGain = null;
            this.envFilter = null;
            this.envNoiseNode = null;
            this.ambientOscs = [];
            this.unlocked = false;
            this.htmlAudioPool = {};
            this.lastPlayed = {};
            this._preloadWavElements();
        }

        _preloadWavElements() {
            const sounds = (RC.CONFIG && RC.CONFIG.ASSETS && RC.CONFIG.ASSETS.sounds) || {};
            for (const [key, src] of Object.entries(sounds)) {
                try {
                    const audio = new Audio();
                    audio.preload = 'auto';
                    audio.src = src;
                    this.htmlAudioPool[key] = audio;
                } catch (_) {
                    // Safe ignore if audio element creation fails
                }
            }
        }

        unlock() {
            if (this.unlocked) return;
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                if (!this.ctx) {
                    this.ctx = new AudioCtx();
                    this.masterGain = this.ctx.createGain();
                    this.sfxGain = this.ctx.createGain();
                    this.ambientGain = this.ctx.createGain();
                    this.envGain = this.ctx.createGain();

                    this.sfxGain.connect(this.masterGain);
                    this.ambientGain.connect(this.masterGain);
                    this.envGain.connect(this.masterGain);
                    this.masterGain.connect(this.ctx.destination);
                    this.syncVolumes();
                }
                if (this.ctx.state === 'suspended') {
                    this.ctx.resume();
                }
                this.unlocked = true;
            } catch (_) {
                // Audio optional
            }
        }

        syncVolumes() {
            if (!this.ctx || !this.masterGain) return;
            const settings = this.storage.getSettings();
            const now = this.ctx.currentTime;
            this.masterGain.gain.setTargetAtTime(settings.masterVolume, now, 0.05);
            this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, now, 0.05);
            this.ambientGain.gain.setTargetAtTime(settings.musicEnabled ? 0.10 : 0, now, 0.15);
            if (this.envGain && (settings.envMuted || settings.masterVolume <= 0)) {
                this.envGain.gain.setTargetAtTime(0, now, 0.08);
            }
        }

        isEnvMuted() {
            const settings = this.storage.getSettings();
            return !!(settings.envMuted || settings.masterVolume <= 0);
        }

        startAmbient() {
            this.unlock();
            if (!this.ctx || this.ambientOscs.length > 0) return;
            try {
                const freqs = [55, 82.41, 110];
                freqs.forEach((f, idx) => {
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    const gain = this.ctx.createGain();
                    osc.type = idx === 0 ? 'sine' : 'triangle';
                    osc.frequency.value = f;
                    filter.type = 'lowpass';
                    filter.frequency.value = 240 + idx * 90;
                    gain.gain.value = idx === 0 ? 0.45 : 0.2;
                    osc.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.ambientGain);
                    osc.start();
                    this.ambientOscs.push({ osc, filter, baseFreq: f });
                });

                // Continuous filtered wind/sandstorm noise loop on dedicated envGain channel
                if (!this.envNoiseNode && this.envGain) {
                    const len = this.ctx.sampleRate * 2;
                    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
                    const data = buf.getChannelData(0);
                    let last = 0;
                    for (let i = 0; i < len; i++) {
                        const white = Math.random() * 2 - 1;
                        last = (last + 0.04 * white) / 1.04;
                        data[i] = last * 3.2;
                    }
                    const src = this.ctx.createBufferSource();
                    src.buffer = buf;
                    src.loop = true;
                    const filter = this.ctx.createBiquadFilter();
                    filter.type = 'bandpass';
                    filter.frequency.value = 340;
                    filter.Q.value = 0.85;
                    this.envGain.gain.value = 0;
                    src.connect(filter);
                    filter.connect(this.envGain);
                    src.start();
                    this.envNoiseNode = src;
                    this.envFilter = filter;
                }

                this.syncVolumes();
            } catch (_) {
                // Ignore
            }
        }

        setAmbientMood(isNight, isStorm, stormIntensity = 0, weatherState = 'clear') {
            if (!this.ctx) return;
            const now = this.ctx.currentTime;
            if (this.ambientOscs.length > 0) {
                const cutoff = isStorm ? 420 : isNight ? 180 : 280;
                this.ambientOscs.forEach((node, idx) => {
                    const shift = isNight ? 0.94 : 1.0;
                    node.osc.frequency.setTargetAtTime(node.baseFreq * shift, now, 0.8);
                    node.filter.frequency.setTargetAtTime(cutoff + idx * 70, now, 0.8);
                });
            }
            if (this.envGain && this.envFilter) {
                const settings = this.storage.getSettings();
                if (settings.envMuted || settings.masterVolume <= 0) {
                    this.envGain.gain.setTargetAtTime(0, now, 0.1);
                } else {
                    const activeStrength = Math.max(isStorm ? 0.45 : 0, stormIntensity || 0);
                    const isExtreme = weatherState === 'extreme_weather';
                    const targetGain = activeStrength * (isExtreme ? 0.24 : 0.15) * (settings.sfxVolume || 0.85);
                    const targetFreq = isExtreme ? 560 : isStorm ? 390 : 240;
                    this.envGain.gain.setTargetAtTime(targetGain, now, 0.35);
                    this.envFilter.frequency.setTargetAtTime(targetFreq, now, 0.45);
                }
            }
        }

        _canPlay(key, minGapMs = 45) {
            const now = performance.now();
            if (this.lastPlayed[key] && now - this.lastPlayed[key] < minGapMs) return false;
            this.lastPlayed[key] = now;
            return true;
        }

        _playWavSample(key, volScale = 0.5) {
            const base = this.htmlAudioPool[key];
            if (!base) return false;
            const settings = this.storage.getSettings();
            const vol = Math.max(0, Math.min(1, settings.masterVolume * settings.sfxVolume * volScale));
            if (vol <= 0.01) return true;
            try {
                const clone = base.cloneNode();
                clone.volume = vol;
                const p = clone.play();
                if (p && p.catch) p.catch(() => {});
                return true;
            } catch (_) {
                return false;
            }
        }

        play(type) {
            const settings = this.storage.getSettings();
            if (settings.masterVolume <= 0 || settings.sfxVolume <= 0) return;

            this.unlock();
            const envTypes = ['weather_warn', 'weather_sandstorm', 'weather_extreme', 'weather_clear', 'chime', 'tremor'];
            if (envTypes.includes(type) && this.isEnvMuted()) return;

            const gaps = {
                click: 35, mine: 110, pickup: 55, delivery: 140, laser: 65, turret: 90, hit: 80,
                explosion: 90, alarm: 600, warning: 900,
                weather_warn: 1200, weather_sandstorm: 1200, weather_extreme: 1200, weather_clear: 1200, tremor: 900
            };
            if (!this._canPlay(type, gaps[type] || 50)) return;

            // Play WAV sample for key events when available, layered with synth crispness
            if (['pickup', 'delivery', 'build', 'explosion', 'alarm'].includes(type)) {
                const wavKey = type === 'delivery' ? 'pickup' : type;
                this._playWavSample(wavKey, type === 'alarm' ? 0.45 : type === 'delivery' ? 0.25 : 0.35);
            }

            if (!this.ctx || !this.sfxGain) return;
            const now = this.ctx.currentTime;

            switch (type) {
                case 'click':
                    this._tone(820, 1240, 0.032, 'sine', 0.08, now);
                    this._tone(240, 140, 0.025, 'triangle', 0.045, now);
                    break;
                case 'mine':
                    this._tone(190, 290, 0.08, 'triangle', 0.16, now);
                    break;
                case 'pickup':
                    this._tone(580, 960, 0.11, 'sine', 0.18, now);
                    break;
                case 'delivery':
                    this._tone(440, 444, 0.11, 'triangle', 0.15, now);
                    this._tone(554.37, 558, 0.13, 'sine', 0.16, now + 0.05);
                    this._tone(659.25, 880, 0.18, 'sine', 0.18, now + 0.10);
                    break;
                case 'warning':
                    this._tone(760, 620, 0.11, 'triangle', 0.14, now);
                    this._tone(760, 560, 0.14, 'triangle', 0.14, now + 0.13);
                    break;
                case 'build':
                    this._tone(160, 320, 0.14, 'square', 0.14, now);
                    this._tone(440, 660, 0.14, 'sine', 0.15, now + 0.06);
                    break;
                case 'upgrade':
                    this._tone(330, 520, 0.12, 'triangle', 0.18, now);
                    this._tone(520, 880, 0.18, 'sine', 0.18, now + 0.09);
                    break;
                case 'laser':
                    this._tone(780, 240, 0.10, 'sawtooth', 0.12, now);
                    break;
                case 'turret':
                    this._tone(620, 210, 0.09, 'square', 0.09, now);
                    break;
                case 'arc':
                    this._tone(920, 380, 0.16, 'sawtooth', 0.12, now);
                    break;
                case 'dash':
                    this._noiseBurst(0.14, 700, 0.16, now);
                    break;
                case 'hit':
                    this._tone(140, 70, 0.09, 'sawtooth', 0.14, now);
                    break;
                case 'explosion':
                    this._noiseBurst(0.28, 360, 0.25, now);
                    this._tone(95, 32, 0.26, 'sine', 0.24, now);
                    break;
                case 'alarm':
                    this._tone(540, 420, 0.18, 'sawtooth', 0.16, now);
                    this._tone(540, 420, 0.18, 'sawtooth', 0.16, now + 0.22);
                    break;
                case 'victory':
                    [392, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
                        this._tone(f, f * 1.01, 0.25, 'triangle', 0.17, now + i * 0.10);
                    });
                    break;
                case 'defeat':
                    [330, 277, 220, 146].forEach((f, i) => {
                        this._tone(f, f * 0.96, 0.28, 'sawtooth', 0.15, now + i * 0.14);
                    });
                    break;
                case 'weather_warn':
                    this._tone(660, 520, 0.16, 'triangle', 0.16, now);
                    this._tone(660, 440, 0.22, 'triangle', 0.16, now + 0.2);
                    break;
                case 'weather_sandstorm':
                    this._noiseBurst(0.65, 480, 0.20, now);
                    this._tone(120, 82, 0.45, 'sine', 0.14, now);
                    break;
                case 'weather_extreme':
                    this._noiseBurst(0.85, 720, 0.28, now);
                    this._tone(96, 48, 0.60, 'sawtooth', 0.16, now);
                    break;
                case 'weather_clear':
                case 'chime':
                    this._tone(440, 554.37, 0.18, 'sine', 0.14, now);
                    this._tone(554.37, 659.25, 0.24, 'sine', 0.14, now + 0.11);
                    break;
                case 'tremor':
                    this._noiseBurst(0.35, 190, 0.20, now);
                    this._tone(74, 38, 0.32, 'sine', 0.18, now);
                    break;
                case 'error':
                    this._tone(190, 130, 0.12, 'square', 0.12, now);
                    break;
                default:
                    break;
            }
        }

        _tone(fStart, fEnd, dur, waveType, peakGain, startTime) {
            try {
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = waveType;
                osc.frequency.setValueAtTime(fStart, startTime);
                osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), startTime + dur);

                gain.gain.setValueAtTime(0.001, startTime);
                gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

                osc.connect(gain);
                gain.connect(this.sfxGain);
                osc.start(startTime);
                osc.stop(startTime + dur + 0.02);
            } catch (_) {
                // Ignore
            }
        }

        _noiseBurst(dur, filterFreq, peakGain, startTime) {
            try {
                const length = Math.floor(this.ctx.sampleRate * dur);
                const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < length; i++) {
                    data[i] = Math.random() * 2 - 1;
                }
                const src = this.ctx.createBufferSource();
                src.buffer = buffer;
                const filter = this.ctx.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.value = filterFreq;
                const gain = this.ctx.createGain();
                gain.gain.setValueAtTime(peakGain, startTime);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
                src.connect(filter);
                filter.connect(gain);
                gain.connect(this.sfxGain);
                src.start(startTime);
            } catch (_) {
                // Ignore
            }
        }
    }

    RC.AudioManager = AudioManager;
})();
