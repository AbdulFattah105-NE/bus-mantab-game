/* =========================================================
   BUS RUSH - Audio Engine (WebAudio offline, ala BUSSID)
   Termasuk mesin diesel, air-brake, dan Klakson Telolet Basuri.
   ========================================================= */
(() => {
    'use strict';
    const BR = window.BR = window.BR || {};

    let AC = null, master = null;
    let engOsc = null, engSub = null, engTurbo = null, engGain = null, engFilt = null, turboGain = null;
    let noiseBuf = null;
    let muted = false;
    let teloletIdx = 0;
    let teloletUntil = 0;
    let lastBrakeHiss = 0;
    let lastOncomingHorn = 0;

    const TELOLET_PATTERNS = [
        // Pola 1: Klakson Telolet Klasik
        [
            [523.25, 0.00, 0.13], [659.25, 0.14, 0.11], [587.33, 0.26, 0.11],
            [659.25, 0.38, 0.11], [783.99, 0.50, 0.22], [659.25, 0.74, 0.28]
        ],
        // Pola 2: Basuri Mengular
        [
            [523.25, 0.00, 0.09], [587.33, 0.10, 0.09], [659.25, 0.20, 0.09],
            [783.99, 0.30, 0.09], [880.00, 0.40, 0.12], [783.99, 0.54, 0.09],
            [659.25, 0.64, 0.10], [523.25, 0.76, 0.26]
        ],
        // Pola 3: Pantura Fanfare
        [
            [440.00, 0.00, 0.12], [554.37, 0.13, 0.12], [659.25, 0.26, 0.12],
            [880.00, 0.39, 0.18], [659.25, 0.59, 0.12], [880.00, 0.73, 0.30]
        ]
    ];

    function init() {
        if (AC) {
            if (AC.state === 'suspended') AC.resume();
            return;
        }
        try {
            AC = new (window.AudioContext || window.webkitAudioContext)();
            master = AC.createGain();
            master.gain.value = muted ? 0 : 0.5;
            master.connect(AC.destination);

            engFilt = AC.createBiquadFilter();
            engFilt.type = 'lowpass';
            engFilt.frequency.value = 340;
            engFilt.Q.value = 1.4;

            engGain = AC.createGain();
            engGain.gain.value = 0;

            engOsc = AC.createOscillator();
            engOsc.type = 'sawtooth';
            engOsc.frequency.value = 46;

            engSub = AC.createOscillator();
            engSub.type = 'triangle';
            engSub.frequency.value = 23;

            const subG = AC.createGain();
            subG.gain.value = 0.65;

            engTurbo = AC.createOscillator();
            engTurbo.type = 'sine';
            engTurbo.frequency.value = 420;
            turboGain = AC.createGain();
            turboGain.gain.value = 0;

            engOsc.connect(engFilt);
            engSub.connect(subG);
            subG.connect(engFilt);
            engFilt.connect(engGain);
            engGain.connect(master);

            engTurbo.connect(turboGain);
            turboGain.connect(master);

            engOsc.start();
            engSub.start();
            engTurbo.start();

            noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) {
            AC = null;
        }
    }

    function setMuted(m) {
        muted = !!m;
        if (master) master.gain.value = muted ? 0 : 0.5;
    }

    function tone(f, d, type, v, slide, delay) {
        if (!AC) return;
        const t = AC.currentTime + (delay || 0);
        const o = AC.createOscillator();
        const g = AC.createGain();
        o.type = type || 'square';
        o.frequency.setValueAtTime(f, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
        g.gain.setValueAtTime(v || 0.14, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g);
        g.connect(master);
        o.start(t);
        o.stop(t + d + 0.03);
    }

    function hornNote(freq, delay, dur) {
        if (!AC) return;
        const t = AC.currentTime + delay;
        const flt = AC.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(2100, t);
        flt.Q.value = 2.2;

        const g = AC.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.015);
        g.gain.setValueAtTime(0.15, t + Math.max(0.02, dur - 0.025));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        for (const det of [-5, 5]) {
            const o = AC.createOscillator();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(freq, t);
            o.detune.setValueAtTime(det, t);
            o.connect(flt);
            o.start(t);
            o.stop(t + dur + 0.02);
        }
        flt.connect(g);
        g.connect(master);
    }

    function noiseBurst(d, v, f, type) {
        if (!AC || !noiseBuf) return;
        const t = AC.currentTime;
        const src = AC.createBufferSource();
        src.buffer = noiseBuf;
        const flt = AC.createBiquadFilter();
        flt.type = type || 'bandpass';
        flt.frequency.value = f || 800;
        const g = AC.createGain();
        g.gain.setValueAtTime(v || 0.3, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        src.connect(flt);
        flt.connect(g);
        g.connect(master);
        src.start(t);
        src.stop(t + d + 0.03);
    }

    const sfx = {
        coin() {
            tone(920, 0.07, 'triangle', 0.14);
            tone(1380, 0.11, 'triangle', 0.14, 0, 0.06);
        },
        fuel() {
            tone(440, 0.1, 'triangle', 0.22);
            tone(660, 0.16, 'triangle', 0.22, 0, 0.1);
        },
        nitro() {
            tone(280, 0.45, 'sawtooth', 0.13, 760);
            noiseBurst(0.35, 0.16, 1500, 'highpass');
        },
        heart() {
            tone(523, 0.1, 'triangle', 0.22);
            tone(784, 0.12, 'triangle', 0.22, 0, 0.1);
            tone(1046, 0.18, 'triangle', 0.22, 0, 0.2);
        },
        near(combo) {
            const pitch = 1150 + Math.min(5, combo || 1) * 110;
            tone(pitch, 0.07, 'sine', 0.12, 180);
        },
        crash() {
            noiseBurst(0.55, 0.58, 420);
            tone(110, 0.45, 'sawtooth', 0.26, -75);
        },
        count() { tone(440, 0.12, 'square', 0.1); },
        go() { tone(880, 0.32, 'triangle', 0.18); },
        over() { tone(330, 0.6, 'sawtooth', 0.18, -220); },
        buy() {
            tone(660, 0.08, 'triangle', 0.15);
            tone(990, 0.16, 'triangle', 0.15, 0, 0.08);
        },
        cheat(on) {
            if (on) {
                tone(523.25, 0.09, 'triangle', 0.16, 0, 0.00);
                tone(659.25, 0.09, 'triangle', 0.16, 0, 0.08);
                tone(783.99, 0.09, 'triangle', 0.16, 0, 0.16);
                tone(1046.5, 0.22, 'triangle', 0.18, 0, 0.24);
            } else {
                tone(783.99, 0.10, 'triangle', 0.14, 0, 0.00);
                tone(523.25, 0.18, 'triangle', 0.14, 0, 0.09);
            }
        },
        no() { tone(180, 0.18, 'square', 0.12); },
        brakeHiss() {
            const now = performance.now();
            if (now - lastBrakeHiss < 650) return;
            lastBrakeHiss = now;
            noiseBurst(0.16, 0.12, 3400, 'highpass');
        },
        dim() {
            tone(1480, 0.045, 'sine', 0.08, 320);
            tone(920, 0.035, 'triangle', 0.06);
        },
        blinker(tickHigh) {
            tone(tickHigh ? 860 : 620, 0.018, 'square', 0.055);
        },
        oncomingHorn() {
            const now = performance.now();
            if (now - lastOncomingHorn < 1100) return;
            lastOncomingHorn = now;
            if (!AC) return;
            // Klakson panjang 2-nada bus/truk lawan arah (adu klakson TIIIIIN!)
            const dur = 1.35;
            const t = AC.currentTime;
            const flt = AC.createBiquadFilter();
            flt.type = 'lowpass';
            flt.frequency.setValueAtTime(1450, t);
            flt.Q.value = 2.6;
            const g = AC.createGain();
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(0.20, t + 0.05);
            g.gain.setValueAtTime(0.18, t + dur - 0.16);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            for (const f of [196, 247, 198.5, 250]) {
                const o = AC.createOscillator();
                o.type = 'sawtooth';
                o.frequency.setValueAtTime(f, t);
                o.frequency.exponentialRampToValueAtTime(f * 0.96, t + dur);
                o.connect(flt);
                o.start(t);
                o.stop(t + dur + 0.04);
            }
            flt.connect(g);
            g.connect(master);
        },
        playerHornShort() {
            hornNote(277.18, 0.0, 0.42);
            hornNote(349.23, 0.0, 0.42);
        },
        ambulanceSiren() {
            if (!AC) return;
            // Sirine 2-nada Ambulance Wii-Uuu Wii-Uuu (~3.2 detik)
            const notes = [
                [920, 0.00, 0.36], [680, 0.36, 0.38],
                [920, 0.74, 0.36], [680, 1.10, 0.38],
                [920, 1.48, 0.36], [680, 1.84, 0.38],
                [920, 2.22, 0.36], [680, 2.58, 0.45]
            ];
            for (const [f, dly, dur] of notes) {
                const t = AC.currentTime + dly;
                const o = AC.createOscillator();
                const flt = AC.createBiquadFilter();
                flt.type = 'bandpass';
                flt.frequency.setValueAtTime(f * 1.15, t);
                flt.Q.value = 1.6;
                const g = AC.createGain();
                g.gain.setValueAtTime(0.001, t);
                g.gain.linearRampToValueAtTime(0.16, t + 0.03);
                g.gain.setValueAtTime(0.15, t + dur - 0.04);
                g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                o.type = 'sawtooth';
                o.frequency.setValueAtTime(f, t);
                o.connect(flt);
                flt.connect(g);
                g.connect(master);
                o.start(t);
                o.stop(t + dur + 0.02);
            }
        },
        screech() {
            noiseBurst(0.24, 0.10, 2400, 'bandpass');
        },
        telolet() {
            const now = performance.now();
            if (now < teloletUntil) return 0;
            const pat = TELOLET_PATTERNS[teloletIdx % TELOLET_PATTERNS.length];
            teloletIdx++;
            if (AC) {
                for (const [f, dly, dur] of pat) hornNote(f, dly, dur);
            }
            const totalMs = (pat[pat.length - 1][1] + pat[pat.length - 1][2]) * 1000;
            teloletUntil = now + totalMs * 0.9;
            return totalMs / 1000;
        }
    };

    function tick(mode, G) {
        if (!AC || !engGain) return;
        const t = AC.currentTime;
        const active = (mode === 'playing' && G && !G.idle) || (mode === 'over' && G && G.p.speed > 3);
        let gain = 0, freq = 42, filtF = 300, tGain = 0, tFreq = 420;
        if (active) {
            const kmh = G.p.speed * 3.6;
            const isBus = G.vk === 'bus' || G.vk === 'sdd';
            const isFer = G.vk === 'ferrari';
            const stepK = isFer ? 48 : 34;
            const maxK = (G.v && G.v.topKmh) ? G.v.topKmh : 180;
            const rpmNorm = ((kmh % stepK) / stepK) * 0.55 + Math.min(1, kmh / maxK) * 0.45;
            const base = isBus ? 34 : (isFer ? 68 : G.vk === 'sport' ? 54 : 44);
            gain = G.fuel > 0 ? 0.045 + rpmNorm * (isFer ? 0.045 : 0.038) : 0.015;
            freq = base + rpmNorm * (isBus ? 56 : (isFer ? 148 : 92)) + (G.nitroOn ? 28 : 0);
            filtF = (isBus ? 260 : (isFer ? 620 : 420)) + rpmNorm * (isFer ? 460 : 320) + (G.nitroOn ? 380 : 0);
            if (G.nitroOn) {
                tGain = 0.032;
                tFreq = 680 + rpmNorm * 650;
            }
        } else if (mode === 'menu') {
            // Idling lembut di garasi
            gain = 0.014;
            freq = 32;
            filtF = 180;
        }
        engGain.gain.setTargetAtTime(gain, t, 0.08);
        engOsc.frequency.setTargetAtTime(freq, t, 0.06);
        engSub.frequency.setTargetAtTime(freq * 0.5, t, 0.06);
        engFilt.frequency.setTargetAtTime(filtF, t, 0.08);
        turboGain.gain.setTargetAtTime(tGain, t, 0.08);
        engTurbo.frequency.setTargetAtTime(tFreq, t, 0.08);
    }

    BR.audio = { init, setMuted, sfx, tick };
})();
