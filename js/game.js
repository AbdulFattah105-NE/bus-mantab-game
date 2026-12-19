/* =========================================================
   BUS RUSH NUSANTARA 3D - Game Loop, Physics, Garage & Input
   WebGL 3D Engine + 2D BUSSID HUD Overlay + WebAudio Basuri
   ========================================================= */
(() => {
    'use strict';
    const BR = window.BR;
    const { VEHICLES, V_ORDER, LIVERIES, LIVERY_ORDER } = BR.textures3d;
    const { LANES, LANE_W, ROAD_HALF, DRAW_DIST, laneX, renderGarageGL, renderHighwayGL, renderCardSnapshot, renderOverlay2D } = BR.world3d;
    const { init: initAudio, setMuted: setAudioMuted, sfx, tick: audioTick } = BR.audio;

    const TAU = Math.PI * 2;
    const rand = (a, b) => a + Math.random() * (b - a);
    const randi = (a, b) => Math.floor(rand(a, b + 1));
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    const $ = s => document.querySelector(s);
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];

    function hexRgb(h) {
        const n = parseInt(h.slice(1), 16);
        return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }

    const store = {
        get(k, d) {
            try { const v = localStorage.getItem('busrush.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
        },
        set(k, v) {
            try { localStorage.setItem('busrush.' + k, JSON.stringify(v)); } catch (e) { /* abaikan */ }
        }
    };

    const TRAFFIC = [
        { kind: 'car', w: 1.92, len: 4.5, h: 1.50, f: [0.30, 0.56], wt: 6 },
        { kind: 'suv', w: 2.08, len: 5.0, h: 1.86, f: [0.27, 0.52], wt: 3 },
        { kind: 'truck', w: 2.48, len: 9.2, h: 3.35, f: [0.20, 0.36], wt: 2 },
        { kind: 'moto', w: 1.00, len: 2.2, h: 1.75, f: [0.46, 0.72], wt: 2 },
        { kind: 'cone', w: 1.05, len: 1.05, h: 1.05, f: [0, 0], wt: 1 }
    ];
    const CAR_COLORS = ['#dc2626', '#0d9488', '#64748b', '#e2e8f0', '#7c3aed', '#ea580c', '#1d4ed8', '#16a34a', '#db2777'];
    const TRUCK_COLORS = ['#c0392b', '#2c3e50', '#27ae60', '#d35400'];

    /* ---------- State Persisten ---------- */
    const S = {
        mode: 'menu',
        best: store.get('best', 0),
        bestTime: store.get('bestTime', 0),
        driverName: store.get('driverName', ''),
        localRecords: store.get('localRecords', []),
        wallet: store.get('wallet', 0),
        owned: store.get('owned', ['bus']),
        sel: store.get('sel', 'bus'),
        livery: store.get('livery', 'garuda'),
        camMode: store.get('camMode', 'chase'),
        stroboOn: store.get('stroboOn', true),
        muted: store.get('muted', false),
        modChit: false
    };
    let cheatBuf = '';
    let hallCache = { records: S.localRecords, champion: S.localRecords[0] || null, offline: false };
    let hallReturnMode = 'menu';
    if (!VEHICLES[S.sel] || !S.owned.includes(S.sel)) S.sel = 'bus';
    if (!S.owned.includes('bus')) S.owned.push('bus');
    if (!LIVERIES[S.livery]) S.livery = 'garuda';
    if (!['chase', 'high', 'cabin'].includes(S.camMode)) S.camMode = 'chase';

    let G = null;
    const view = { W: 960, H: 540, scale: 1 };

    const glCanvas = $('#glCanvas');
    const hudCanvas = $('#hudCanvas');
    const hudCtx = hudCanvas.getContext('2d');
    const frame = $('#frame');

    // Inisialisasi WebGL 3D Engine & Library Model/Tekstur
    const engine = BR.gl3d.createEngine(glCanvas);
    if (!engine) {
        alert('Browser Anda belum mengaktifkan WebGL untuk tampilan 3D.');
        return;
    }
    const lib = BR.models3d.createLibrary(engine, ROAD_HALF);

    function resize() {
        const vw = window.innerWidth, vh = window.innerHeight;
        const isPort = vh > vw * 0.98;
        const W = isPort ? 500 : 960;
        const H = isPort ? 820 : 540;
        const pad = vw < 560 ? 0 : 14;
        const scale = Math.min((vw - pad * 2) / W, (vh - pad * 2) / H);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        frame.style.width = Math.floor(W * scale) + 'px';
        frame.style.height = Math.floor(H * scale) + 'px';
        frame.dataset.orient = isPort ? 'port' : 'land';
        frame.style.setProperty('--u', scale + 'px');

        const pw = Math.round(W * scale * dpr);
        const ph = Math.round(H * scale * dpr);
        glCanvas.width = pw;
        glCanvas.height = ph;
        hudCanvas.width = pw;
        hudCanvas.height = ph;

        view.W = W;
        view.H = H;
        view.scale = pw / W;
    }
    window.addEventListener('resize', resize);

    /* ---------- Input, Deteksi Sentuh Cerdas & Drag Garasi ---------- */
    const keys = {};
    const touch = { left: false, right: false, brake: false, nitro: false, dim: false };
    const input = { left: 0, right: 0, up: 0, brake: 0, nitro: 0, dim: 0 };
    const drag = { active: false, lastX: 0 };

    // Hanya tampilkan tombol sentuh di perangkat HP/tablet (coarse pointer) atau saat benar-benar disentuh
    const isCoarsePointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (isCoarsePointer) document.body.classList.add('touch');
    window.addEventListener('touchstart', () => document.body.classList.add('touch'), { passive: true });

    function readInput() {
        input.left = (keys.ArrowLeft || keys.KeyA || touch.left) ? 1 : 0;
        input.right = (keys.ArrowRight || keys.KeyD || touch.right) ? 1 : 0;
        input.up = keys.ArrowUp ? 1 : 0; // KeyW dipakai untuk Lampu Hazard, KeyE untuk Sein Kanan!
        input.brake = (keys.ArrowDown || keys.KeyS || touch.brake) ? 1 : 0;
        input.nitro = (keys.Space || keys.ShiftLeft || keys.ShiftRight || touch.nitro) ? 1 : 0;
        input.dim = (keys.KeyR || touch.dim) ? 1 : 0;
    }

    function toggleTurnSig(dir) {
        initAudio();
        if (!G) return;
        G.hazardOn = false;
        G.turnSig = G.turnSig === dir ? 0 : dir;
        if (G.turnSig !== 0) sfx.blinker(true);
        updateTopButtons();
    }

    function toggleHazard() {
        initAudio();
        if (!G) return;
        G.hazardOn = !G.hazardOn;
        if (G.hazardOn) {
            G.turnSig = 0;
            sfx.blinker(true);
            if (!G.idle) floatText(G, G.p.x, G.v.h + 0.7, G.p.z + 5, 'LAMPU HAZARD ON', '#ef4444');
        }
        updateTopButtons();
    }

    function toggleModChit(force) {
        initAudio();
        const next = force !== undefined ? !!force : !S.modChit;
        S.modChit = next;
        sfx.cheat(next);
        if (G) {
            G.modChit = next;
            if (next) {
                G.cheated = true;
                G.fuel = 100;
                G.nitro = 1;
                G.hp = G.v.hp;
            }
            if (!G.idle) {
                floatText(
                    G, G.p.x, G.v.h + 1.2, G.p.z + 6,
                    next ? '☠ MODE NGELAYAP • MOD CHIT AKTIF!' : 'MOD CHIT DIMATIKAN',
                    next ? '#00f5d4' : '#cbd5e1'
                );
            }
        }
        if (S.mode === 'menu') {
            const msg = $('#menuMsg');
            if (msg) {
                msg.textContent = next
                    ? 'MOD CHIT AKTIF! Mode Ngelayap: Kebal + Bensin & Nitro Unlimited!'
                    : 'Mode Ngelayap (Mod Chit) dimatikan.';
                msg.classList.remove('warn');
            }
        }
    }

    function activateMoneyCheat() {
        initAudio();
        S.wallet = 99999;
        store.set('wallet', S.wallet);
        sfx.cheat(true);
        refreshMenu();
        if (G && !G.idle) {
            floatText(G, G.p.x, G.v.h + 1.2, G.p.z + 6, 'CHIT DUIT 99999 AKTIF!', '#fbbf24');
            burst(G, G.p.x, 1.8, G.p.z, 18, [1.0, 0.84, 0.25], 9, true);
        }
        if (S.mode === 'menu') {
            const msg = $('#menuMsg');
            if (msg) {
                msg.textContent = 'MOD CHIT DUIT! Koin 99999 aktif — semua armada bisa dibeli!';
                msg.classList.remove('warn');
            }
        }
    }

    function triggerHighBeam() {
        initAudio();
        sfx.dim();
        if (!G) return;
        G.highBeamT = 0.72;
        // Jika sedang ngeblong / menyorot lawan arah, ikut bunyikan klakson balas adu dim!
        if (!G.idle && (G.p.x > 0 || G.traffic.some(t => t.dir === -1 && t.z > 5 && t.z < 140 && Math.abs(t.dx - G.p.x) < 5.5))) {
            sfx.playerHornShort();
        }
    }

    function triggerTelolet() {
        initAudio();
        const dur = sfx.telolet();
        if (!G) return;
        if (dur > 0) G.teloletT = dur;
        if (!G.idle && dur > 0) {
            for (const t of G.traffic) {
                if (t.kind !== 'cone' && t.z > 0 && t.z < 58) {
                    t.blink = Math.random() < 0.5 ? -1 : 1;
                    floatText(G, t.dx, 2.3, t.z, pick(['OM TELOLET!', 'TIN TIN!', 'GAS POL!']), '#fbbf24');
                    break;
                }
            }
        }
    }

    function toggleStrobo() {
        S.stroboOn = !S.stroboOn;
        store.set('stroboOn', S.stroboOn);
        if (G) G.stroboOn = S.stroboOn;
        updateTopButtons();
    }

    function setCamera(mode) {
        S.camMode = mode;
        store.set('camMode', mode);
        if (G) {
            G.camMode = mode;
            if (!G.idle) {
                const lbl = mode === 'cabin' ? 'POV SUPIR DI KABIN' : mode === 'high' ? 'KAMERA TINGGI' : 'KAMERA CHASE 3D';
                floatText(G, G.p.x, 3.6, G.p.z + 8, lbl, '#00f5d4');
            }
        }
        updateTopButtons();
    }

    function toggleCabinPOV() {
        setCamera(S.camMode === 'cabin' ? 'chase' : 'cabin');
        if (S.mode === 'menu') {
            $('#menuMsg').textContent = S.camMode === 'cabin'
                ? 'Kamera disetel ke POV Supir di Kabin (Setir Kanan)!'
                : 'Kamera disetel ke Chase 3D Belakang Bus.';
            $('#menuMsg').classList.remove('warn');
        }
    }

    function cycleCamera() {
        const order = ['chase', 'cabin', 'high'];
        setCamera(order[(order.indexOf(S.camMode) + 1) % order.length]);
    }

    function updateTopButtons() {
        const camBtn = $('#camBtn');
        if (camBtn) camBtn.textContent = S.camMode === 'cabin' ? 'KABIN' : S.camMode === 'high' ? 'ATAS' : 'CHASE';
        const povBtn = $('#povBtn');
        if (povBtn) povBtn.classList.toggle('on', S.camMode === 'cabin');
        const gCab = $('#gCabinBtn');
        if (gCab) gCab.classList.toggle('on', S.camMode === 'cabin');
        const stBtn = $('#stroboBtn');
        if (stBtn) stBtn.classList.toggle('on', S.stroboOn);
        const hazBtn = $('#hazardBtn');
        if (hazBtn) hazBtn.classList.toggle('on', !!(G && G.hazardOn));
        const gSt = $('#gStroboBtn');
        if (gSt) gSt.classList.toggle('on', S.stroboOn);
    }

    glCanvas.addEventListener('pointerdown', e => {
        if (S.mode !== 'menu') return;
        drag.active = true;
        drag.lastX = e.clientX;
        initAudio();
    });
    window.addEventListener('pointermove', e => {
        if (!drag.active || S.mode !== 'menu' || !G) return;
        const dx = e.clientX - drag.lastX;
        drag.lastX = e.clientX;
        G.garageYaw = (G.garageYaw || 0) - dx * 0.012;
        G.garageHold = 2.0;
    });
    window.addEventListener('pointerup', () => { drag.active = false; });

    window.addEventListener('keydown', e => {
        // Jangan bajak tombol keyboard jika pemain sedang mengetik Nama Sopir di layar Game Over!
        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
            if (e.code === 'Enter' && active.id === 'driverName') {
                e.preventDefault();
                submitRecord();
            }
            return;
        }
        // Sembunyikan overlay tombol sentuh otomatis saat pemain memakai keyboard desktop!
        document.body.classList.remove('touch');
        if (!e.repeat && e.key && /^[a-zA-Z]$/.test(e.key)) {
            cheatBuf = (cheatBuf + e.key.toLowerCase()).slice(-6);
            if (cheatBuf === 'tyuiop') {
                cheatBuf = '';
                toggleModChit();
                return; // Jangan picu pause (KeyP) saat huruf 'p' melengkapi kode 'tyuiop'!
            }
            if (cheatBuf.endsWith('ghjkl')) {
                cheatBuf = '';
                activateMoneyCheat();
                return; // Jangan picu strobo (KeyL) saat huruf 'l' melengkapi kode 'ghjkl'!
            }
        }
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
        if (e.repeat) { keys[e.code] = true; return; }
        keys[e.code] = true;
        initAudio();
        if (e.code === 'KeyP' || e.code === 'Escape') {
            if (S.mode === 'hall') closeHall();
            else if (S.mode === 'playing') pauseGame();
            else if (S.mode === 'paused') resumeGame();
        } else if (e.code === 'KeyM') {
            setMuted(!S.muted);
        } else if (e.code === 'KeyT' || e.code === 'KeyB') {
            triggerTelolet();
        } else if (e.code === 'KeyL') {
            toggleStrobo();
        } else if (e.code === 'KeyQ') {
            toggleTurnSig(-1);
        } else if (e.code === 'KeyW') {
            toggleHazard();
        } else if (e.code === 'KeyE') {
            toggleTurnSig(1);
        } else if (e.code === 'KeyV') {
            toggleCabinPOV();
        } else if (e.code === 'KeyC') {
            if (S.mode === 'playing') cycleCamera();
        } else if (e.code === 'Enter' || e.code === 'Space') {
            if (S.mode === 'menu' && e.code === 'Enter') startGame();
            else if (S.mode === 'over') startGame();
            else if (S.mode === 'paused' && e.code === 'Enter') resumeGame();
        } else if (e.code === 'KeyR') {
            if (S.mode === 'over' || S.mode === 'paused') startGame();
            else triggerHighBeam();
        }
    });
    window.addEventListener('keyup', e => {
        keys[e.code] = false;
        if (e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('blur', () => {
        for (const k in keys) keys[k] = false;
        touch.left = touch.right = touch.brake = touch.nitro = touch.dim = false;
        document.querySelectorAll('.tb.down').forEach(b => b.classList.remove('down'));
        if (S.mode === 'playing') pauseGame();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'playing') pauseGame(); });

    function bindTouch(id, key) {
        const el = $(id);
        if (!el) return;
        const on = e => { e.preventDefault(); initAudio(); touch[key] = true; el.classList.add('down'); };
        const off = e => { e.preventDefault(); touch[key] = false; el.classList.remove('down'); };
        el.addEventListener('pointerdown', on);
        el.addEventListener('pointerup', off);
        el.addEventListener('pointerleave', off);
        el.addEventListener('pointercancel', off);
        el.addEventListener('contextmenu', e => e.preventDefault());
    }
    bindTouch('#tLeft', 'left');
    bindTouch('#tRight', 'right');
    bindTouch('#tBrake', 'brake');
    bindTouch('#tNitro', 'nitro');
    const tDim = $('#tDim');
    if (tDim) {
        tDim.addEventListener('pointerdown', e => { e.preventDefault(); touch.dim = true; triggerHighBeam(); tDim.classList.add('down'); });
        tDim.addEventListener('pointerup', e => { e.preventDefault(); touch.dim = false; tDim.classList.remove('down'); });
        tDim.addEventListener('pointercancel', () => { touch.dim = false; tDim.classList.remove('down'); });
    }
    const tTel = $('#tTelolet');
    if (tTel) {
        tTel.addEventListener('pointerdown', e => { e.preventDefault(); triggerTelolet(); tTel.classList.add('down'); });
        tTel.addEventListener('pointerup', e => { e.preventDefault(); tTel.classList.remove('down'); });
        tTel.addEventListener('pointercancel', () => tTel.classList.remove('down'));
    }

    function setMuted(m) {
        S.muted = m;
        store.set('muted', m);
        setAudioMuted(m);
        $('#muteBtn').classList.toggle('off', m);
    }

    /* ---------- Sesi Permainan ---------- */
    function makeRun(idle) {
        const v = VEHICLES[S.sel];
        const g = {
            idle: !!idle,
            v, vk: S.sel,
            livery: S.livery,
            camMode: S.camMode,
            stroboOn: S.stroboOn,
            teloletT: 0,
            turnSig: 0,
            hazardOn: false,
            lastBlinkBit: 0,
            highBeam: 0,
            highBeamT: 0,
            elapsed: 0,
            nextAmb: 120,
            ambAlertT: 0,
            savedOnline: false,
            modChit: !!S.modChit,
            cheated: !!S.modChit,
            garageYaw: -2.42,
            garageHold: 0,
            t: 0, cd: 3.4, lastCount: 99,
            meters: 0, bonus: 0, coins: 0, topKmh: 0,
            combo: 0, comboT: 0, wrongWay: false,
            hp: v.hp, fuel: 100, nitro: 0.45, nitroOn: false, braking: false,
            pitch: 0,
            p: { x: laneX(1), z: 0, vx: 0, speed: 0 },
            traffic: [], pickups: [], scenery: [], parts: [], texts: [],
            lines: [], drops: [],
            spawnZ: 58, pickZ: 72, sceneZ: 12,
            lampC: 0, gantryC: 0, signSeq: 0,
            reserved: null, inv: 0, shake: 0, over: false, overT: 0, reason: '', panel: false,
            exT: 0, cruise: 22, parked: false, rearSpawnT: 1.6,
            zoneA: null, zoneB: null, zoneIn: false, roadNarrow: false, nextNarrow: 60, nextNormal: 120,
            rain: 0, rainOn: false, nextRain: rand(40, 72), rainEnd: 0,
            dark: 0
        };
        for (let i = 0; i < 28; i++) g.lines.push({ x: rand(0, 1), y: rand(0, 1), l: rand(35, 85) });
        for (let i = 0; i < 110; i++) g.drops.push({ x: rand(0, 1), y: rand(0, 1), l: rand(12, 24), s: rand(1.1, 1.7) });

        if (!idle) {
            for (let z = 12; z < DRAW_DIST; z += 12) addScenery(g, z);
            g.scenery.push({ type: 'gantry', z: 62, x: 0, signIdx: 0 });
        }
        return g;
    }

    function addScenery(g, z) {
        for (const side of [-1, 1]) {
            if (Math.random() < 0.62) {
                const isPalm = Math.random() < 0.55;
                g.scenery.push(isPalm ? {
                    type: 'palm', side, z: z + rand(-3, 3),
                    x: side * rand(ROAD_HALF + 5.0, ROAD_HALF + 18),
                    sc: rand(0.85, 1.25), rot: rand(0, TAU)
                } : {
                    type: 'tree', side, z: z + rand(-3, 3),
                    x: side * rand(ROAD_HALF + 5.5, ROAD_HALF + 22),
                    sc: rand(0.85, 1.35), rot: rand(0, TAU)
                });
            }
        }
        g.lampC++;
        if (g.lampC >= 3) {
            g.lampC = 0;
            g.scenery.push({ type: 'lamp', side: -1, z, x: -(ROAD_HALF + 3.0) });
            g.scenery.push({ type: 'lamp', side: 1, z: z + 6.0, x: ROAD_HALF + 3.0 });
        }
        g.gantryC++;
        if (g.gantryC >= 20) {
            g.gantryC = 0;
            g.signSeq++;
            g.scenery.push({ type: 'gantry', z, x: 0, signIdx: g.signSeq });
        }
    }

    function puff(g, x, y, z, vx, vy, vz, life, size, rgb, opt) {
        if (g.parts.length > 320) return;
        opt = opt || {};
        g.parts.push({ x, y, z, vx, vy, vz, life, max: life, size, rgb, grow: opt.grow || 0, glow: !!opt.glow });
    }
    function burst(g, x, y, z, n, rgb, spd, glow) {
        for (let i = 0; i < n; i++) {
            const a = rand(0, TAU);
            puff(g, x, y, z, Math.cos(a) * rand(spd * 0.3, spd), rand(1, spd * 0.6), Math.sin(a) * rand(spd * 0.3, spd), rand(0.3, 0.65), rand(0.8, 1.8), rgb, { glow });
        }
    }
    function floatText(g, x, y, z, txt, color) {
        g.texts.push({ x, y, z, txt, color: color || '#fff', life: 1.1 });
    }

    // Zona penyempitan jalan Jonggol -> Sentul: lajur 0 & 3 ditutup kerucut (tersisa lajur 1 = searah, lajur 2 = lawan arah)
    function laneBlockedAt(g, lane, m, margin) {
        if (g.zoneA == null || (lane !== 0 && lane !== 3)) return false;
        const mg = margin || 0;
        return m >= g.zoneA - mg && (g.zoneB == null || m <= g.zoneB + mg);
    }

    function pickTraffic(g) {
        const dif = clamp(g.meters / 2800, 0, 1);
        const list = TRAFFIC.map(t => ({ t, w: t.wt * (t.kind === 'truck' || t.kind === 'cone' ? 1 + dif : 1) }));
        let total = 0;
        for (const e of list) total += e.w;
        let r = Math.random() * total;
        for (const e of list) { r -= e.w; if (r <= 0) return e.t; }
        return list[0].t;
    }

    function spawnTraffic(g, oncomingOnly) {
        const spawnZ = 228;
        const open = [];
        for (let l = 0; l < LANES; l++) {
            // Jarak aman jauh lebih lega agar trafik tidak pernah menumpuk jadi tembok
            const band = l >= 2 ? 48 : 34;
            const busy = g.traffic.some(t => (t.lane === l || (t.sw && t.lane + t.sw.dir === l)) && Math.abs(t.z - spawnZ) < band + t.len * 0.7);
            if (!busy) open.push(l);
        }
        if (open.length < 2) return false;

        // Pastikan sisi searah (0 & 1) dan sisi lawan arah (2 & 3) selalu punya celah diagonal >= 28m
        const hasNearOn = (laneIdx, dist) => g.traffic.some(t =>
            (t.lane === laneIdx || (t.sw && t.lane + t.sw.dir === laneIdx)) && Math.abs(t.z - spawnZ) < dist
        );
        const occupiedNearCount = [0, 1, 2, 3].filter(l => hasNearOn(l, 38)).length;
        if (occupiedNearCount >= 2) return false; // Maksimal 2 kendaraan per koridor 38m (minimal 2 lajur selalu bebas!)

        const cand = open.filter(l => {
            if (laneBlockedAt(g, l, g.meters + spawnZ, 40)) return false;
            if (g.reserved && g.reserved.lane === l && g.meters < g.reserved.until) return false;
            // Jangan taruh mobil berdampingan di sisi searah (0 & 1) atau sisi lawan arah (2 & 3)
            const pairLane = l === 0 ? 1 : l === 1 ? 0 : l === 2 ? 3 : 2;
            if (hasNearOn(pairLane, l >= 2 ? 42 : 30)) return false;
            return true;
        });
        if (!cand.length) return false;

        const fwdCand = oncomingOnly ? [] : cand.filter(l => l < 2);
        const oncCand = cand.filter(l => l >= 2);
        let lane;
        if (fwdCand.length && oncCand.length) {
            lane = Math.random() < 0.55 ? pick(fwdCand) : pick(oncCand);
        } else if (oncCand.length) {
            lane = pick(oncCand);
        } else if (!oncomingOnly && fwdCand.length) {
            lane = pick(fwdCand);
        } else {
            return false;
        }
        const oncoming = lane >= 2;
        let def = pickTraffic(g);
        if (oncoming && def.kind === 'cone') def = TRAFFIC[0];
        // Jangan pernah taruh kerucut diam dekat truk/mobil lain agar tidak mengejutkan di balik bodi truk
        if (def.kind === 'cone' && g.traffic.some(t => Math.abs(t.z - spawnZ) < 62)) def = TRAFFIC[0];

        const dif = clamp(g.meters / 2800, 0, 1);
        const color = def.kind === 'truck' ? pick(TRUCK_COLORS) : pick(CAR_COLORS);
        // Kecepatan seragam per arah agar mobil belakang tidak menyusul lalu membuat tembok sejajar
        const baseForward = g.cruise * (def.kind === 'truck' ? 0.36 : def.kind === 'moto' ? 0.56 : 0.46);
        const speedVal = oncoming
            ? -g.cruise * rand(0.32, 0.46)
            : (def.kind === 'cone' ? 0 : baseForward * rand(0.92, 1.08));

        g.traffic.push({
            kind: def.kind, w: def.w, len: def.len, h: def.h,
            lane, dir: oncoming ? -1 : 1,
            x: laneX(lane), dx: laneX(lane), z: spawnZ + rand(0, 10),
            s: speedVal, baseS: speedVal,
            color, brake: false, blink: 0, dimFlash: false,
            switcher: (def.kind === 'car' || def.kind === 'suv') && !oncoming && Math.random() < 0.14 + dif * 0.10,
            sw: null, ph: rand(0, TAU), passed: false
        });
        return true;
    }

    function spawnRearTraffic(g) {
        if (g.traffic.length >= 16) return false;
        const rearZ = -34;
        const open = [0, 1].filter(l => !laneBlockedAt(g, l, g.meters + rearZ, 24) && !g.traffic.some(t =>
            t.dir === 1 && (t.lane === l || (t.sw && t.lane + t.sw.dir === l)) && t.z < 16 && t.z > -54
        ));
        if (!open.length) return false;

        const rearChoices = [TRAFFIC[0], TRAFFIC[0], TRAFFIC[1], TRAFFIC[3], TRAFFIC[2]];
        const def = pick(rearChoices);
        const playerLane = g.p.x < laneX(0) + LANE_W * 0.5 ? 0 : 1;
        const otherLane = playerLane === 0 ? 1 : 0;
        let lane = open[0];
        if (open.length === 2) {
            lane = Math.random() < 0.62 ? otherLane : playerLane;
        }

        const baseOvertake = g.cruise * (def.kind === 'truck' ? 0.45 : def.kind === 'moto' ? 0.78 : 0.66);
        const speedVal = Math.max(g.p.speed + rand(7.5, 13.5), baseOvertake * rand(0.95, 1.15));

        g.traffic.push({
            kind: def.kind, w: def.w, len: def.len, h: def.h,
            lane, dir: 1,
            x: laneX(lane), dx: laneX(lane), z: rearZ,
            s: speedVal, baseS: speedVal,
            color: def.kind === 'truck' ? pick(TRUCK_COLORS) : pick(CAR_COLORS),
            brake: false, blink: 0, dimFlash: false,
            switcher: false, sw: null, ph: rand(0, TAU),
            passed: false, fromBehind: true
        });
        return true;
    }

    function pickOvertakeTarget(g, a, p, v) {
        const minClr = (v.w + a.w) * 0.5 + 0.35;
        const altL = a.lane === 0 ? 1 : 0;
        const cands = [
            { lane: altL, x: laneX(altL) },
            { lane: a.lane, x: laneX(a.lane) },
            { lane: 0, x: -ROAD_HALF + a.w * 0.5 - 0.35 }
        ];
        // Jika pemain menutup kedua lajur kiri dan lajur lawan arah (2) kosong jauh, boleh nyalip ke kanan sedikit
        if (!g.traffic.some(o => o.lane === 2 && o.z > a.z - 24 && o.z < a.z + 105)) {
            cands.push({ lane: 1, x: Math.min(laneX(2), p.x + minClr + 0.15) });
        }
        for (const c of cands) {
            if (c.x < -LANE_W + a.w * 0.5 && laneBlockedAt(g, 0, g.meters + a.z + 10, 8)) continue;
            if (c.x > LANE_W - a.w * 0.5 && laneBlockedAt(g, 3, g.meters + a.z + 10, 8)) continue;
            if (c.x < -ROAD_HALF + a.w * 0.5 - 0.6 || c.x > ROAD_HALF - a.w * 0.5) continue;
            if (Math.abs(c.x - p.x) < minClr) continue;
            const blocked = g.traffic.some(o =>
                o !== a && o.z > a.z - 14 && o.z < a.z + 32 && Math.abs(o.dx - c.x) < (o.w + a.w) * 0.5 + 0.45
            );
            if (!blocked) return c;
        }
        return null;
    }

    function spawnAmbulance(g) {
        const AMB_SPEED = 120 / 3.6; // 33.333 m/s = tepat 120 km/j!
        const fromBehind = g.p.speed < 30.5 && !laneBlockedAt(g, 0, g.meters, 40);
        let lane, z, dir, spd;
        if (fromBehind) {
            // Pilih lajur kiri (0 atau 1) yang tidak ditempati pemain agar tidak langsung menabrak
            lane = g.p.x < -3.5 ? 1 : 0;
            z = -18;
            dir = 1;
            spd = AMB_SPEED;
        } else {
            // Pemain sudah ngebut >= 110 km/j -> Ambulance melesat kencang di jalur lawan arah (lajur 2 saat sempit, atau 2/3 saat normal)
            lane = laneBlockedAt(g, 3, g.meters + 225, 40) ? 2 : (Math.random() < 0.5 ? 2 : 3);
            z = 225;
            dir = -1;
            spd = -AMB_SPEED;
        }
        g.traffic.push({
            kind: 'ambulance', w: 2.15, len: 5.5, h: 2.45,
            lane, dir, x: laneX(lane), dx: laneX(lane), z,
            s: spd, baseS: spd,
            color: '#ffffff', brake: false, blink: 0, dimFlash: false,
            switcher: false, sw: null, ph: 0, passed: false
        });
        g.ambAlertT = 3.8;
        sfx.ambulanceSiren();
        floatText(g, g.p.x, g.v.h + 1.0, g.p.z + 10, '🚑 AMBULANCE RACING 120 KM/J!', '#ff6b6b');
    }

    function spawnPickups(g) {
        const spawnZ = 220;
        const lanesFree = [];
        for (let l = 0; l < LANES; l++) {
            if (!g.traffic.some(t => t.lane === l && Math.abs(t.z - spawnZ) < 26)) lanesFree.push(l);
        }
        const okLanes = lanesFree.filter(l => !laneBlockedAt(g, l, g.meters + spawnZ, 12));
        const lane = okLanes.length ? pick(okLanes) : pick([0, 1, 2, 3].filter(l => !laneBlockedAt(g, l, g.meters + spawnZ, 12)));
        const x = laneX(lane);
        const hasFuel = g.pickups.some(p => p.type === 'fuel');
        let type = 'coins';
        const r = Math.random();
        if (!hasFuel && g.fuel < 55 && r < 0.58) type = 'fuel';
        else if (!hasFuel && g.fuel < 28) type = 'fuel';
        else if (r < 0.12) type = 'nitro';
        else if (r < 0.17 && g.hp < g.v.hp) type = 'heart';

        if (type === 'coins') {
            const wave = Math.random() < 0.4;
            const n = 5;
            for (let i = 0; i < n; i++) {
                const cz = spawnZ + i * 5.2;
                const off = wave ? Math.sin(i / (n - 1) * Math.PI) * LANE_W * 0.45 * (lane < 2 ? 1 : -1) : 0;
                let cx = x + off;
                if (laneBlockedAt(g, 0, g.meters + cz, 16)) {
                    cx = clamp(cx, -LANE_W + 0.9, LANE_W - 0.9);
                }
                g.pickups.push({ type: 'coin', x: cx, z: cz, ph: rand(0, TAU) });
            }
            g.reserved = { lane, until: g.meters + 55 };
        } else {
            g.pickups.push({ type, x, z: spawnZ, ph: rand(0, TAU) });
            g.reserved = { lane, until: g.meters + 38 };
        }
    }

    function crash(g, t, idx) {
        if (g.modChit) {
            // Mode Ngelayap (Mod Chit): kebal penuh, mobil yang ditabrak terpental menyingkir!
            g.inv = 0.25;
            g.shake = 6;
            sfx.near(5);
            burst(g, (g.p.x + t.dx) * 0.5, 1.3, t.z, 14, [0.0, 0.95, 0.88], 10, true);
            floatText(g, g.p.x, g.v.h + 1.0, g.p.z + 3, 'NGELAYAP! KEBAL!', '#00f5d4');
            g.traffic.splice(idx, 1);
            return;
        }
        g.hp--;
        g.inv = 1.7;
        g.shake = 18;
        g.combo = 0;
        g.comboT = 0;
        g.p.speed *= 0.45;
        sfx.crash();
        burst(g, (g.p.x + t.dx) * 0.5, 1.3, t.z, 22, [1.0, 0.82, 0.35], 12, true);
        burst(g, t.dx, 1.1, t.z, 14, hexRgb(t.color || '#ffffff'), 8, false);
        floatText(g, g.p.x, g.v.h + 1.0, g.p.z + 2, 'TABRAK!', '#ff6b6b');
        g.traffic.splice(idx, 1);
        if (g.hp <= 0) endRun(g, 'Tabrakan keras!');
    }

    function endRun(g, reason) {
        if (g.over) return;
        g.over = true;
        g.reason = reason;
        g.overT = 0;
        g.nitroOn = false;
        sfx.over();
        burst(g, g.p.x, 1.5, g.p.z, 26, [1.0, 0.60, 0.12], 14, true);
        const score = Math.floor(g.meters + g.bonus);
        g.finalScore = score;
        g.finalDuration = Number((g.elapsed || 0).toFixed(1));
        g.newBest = score > S.best;
        if (g.newBest) { S.best = score; store.set('best', S.best); }
        if (g.finalDuration > S.bestTime) { S.bestTime = g.finalDuration; store.set('bestTime', S.bestTime); }
        S.wallet += g.coins;
        store.set('wallet', S.wallet);
    }

    function updateWeather(g, dt) {
        if (!g.rainOn && g.t > g.nextRain) { g.rainOn = true; g.rainEnd = g.t + rand(22, 36); }
        if (g.rainOn && g.t > g.rainEnd) { g.rainOn = false; g.nextRain = g.t + rand(55, 105); }
        g.rain = clamp(g.rain + (g.rainOn ? 1 : -1) * 0.35 * dt, 0, 1);
        const ph = ((g.t + 10) % 130) / 130;
        const night = 0.5 - 0.5 * Math.cos(ph * TAU);
        g.dark = clamp(night * 0.85 + g.rain * 0.10, 0, 0.90);
    }

    function update(dt) {
        const g = G;
        g.t += dt;
        if (g.teloletT > 0) g.teloletT = Math.max(0, g.teloletT - dt);
        if (g.highBeamT > 0) g.highBeamT = Math.max(0, g.highBeamT - dt);
        if (g.ambAlertT > 0) g.ambAlertT = Math.max(0, g.ambAlertT - dt);

        if (g.idle) {
            g.highBeam = g.highBeamT > 0 ? 1 : 0;
            if (g.garageHold > 0) g.garageHold -= dt;
            else if (!drag.active) g.garageYaw += dt * 0.42;
            return;
        }

        updateWeather(g, dt);
        const v = g.v, p = g.p;
        readInput();
        const hbWant = (!g.over && (input.dim || g.highBeamT > 0)) ? 1 : 0;
        g.highBeam = lerp(g.highBeam || 0, hbWant, clamp(dt * (hbWant ? 24 : 9), 0, 1));
        const dimBtn = $('#dimBtn');
        if (dimBtn) dimBtn.classList.toggle('on', g.highBeam > 0.15);

        // Suara klik relay lampu sein Q / W / Hazard E
        const bBit = Math.floor(g.t * 3.4) % 2 === 0 ? 1 : 0;
        if ((g.turnSig !== 0 || g.hazardOn) && bBit !== g.lastBlinkBit) {
            g.lastBlinkBit = bBit;
            sfx.blinker(bBit === 1);
        }

        // FIX BUG COUNTDOWN: tetap hitung mundur sampai -0.7 agar "GAS!" pudar dan hilang tuntas!
        const cdActive = g.cd > 0;
        if (g.cd > -0.7) {
            g.cd -= dt;
            const n = Math.ceil(g.cd - 0.4);
            if (n >= 1 && n !== g.lastCount) { g.lastCount = n; sfx.count(); }
            if (g.cd <= 0.4 && g.lastCount !== 0) { g.lastCount = 0; sfx.go(); }
        }
        if (!cdActive && !g.over) {
            g.elapsed += dt;
            if (g.elapsed >= g.nextAmb) {
                g.nextAmb += 120; // Setiap 2 menit muncul Ambulance Racing 120 km/j!
                spawnAmbulance(g);
            }
            // Menit ke-1: jalan Jonggol-Sentul menyempit jadi 1 kiri + 1 kanan (lawan arah)
            if (g.zoneA == null && g.elapsed >= g.nextNarrow) {
                g.zoneA = g.meters + 100;
                // Geser koin/pickup yang sudah terlanjur spawn di lajur 0/3 dalam zona sempit ke dalam kerucut (lajur 1/2)
                for (const pk of g.pickups) {
                    if (g.meters + pk.z >= g.zoneA - 12) {
                        pk.x = clamp(pk.x, -LANE_W + 0.9, LANE_W - 0.9);
                    }
                }
                floatText(g, g.p.x, g.v.h + 1.2, g.p.z + 8, '⚠ JALAN MENYEMPIT 100 m LAGI!', '#fbbf24');
            }
            // Menit ke-2: jalan normal 4 jalur lagi
            if (g.zoneA != null && g.zoneB == null && g.elapsed >= g.nextNormal) {
                g.zoneB = Math.max(g.meters + 100, g.zoneA + 60);
                floatText(g, g.p.x, g.v.h + 1.2, g.p.z + 8, 'JALAN NORMAL LAGI 100 m LAGI!', '#4ade80');
            }
            // Siklus berulang tiap 2 menit: setelah zona sempit terlewati, jadwalkan penyempitan berikutnya
            if (g.zoneB != null && g.meters > g.zoneB + 30) {
                g.zoneA = null;
                g.zoneB = null;
                g.nextNarrow += 120;
                g.nextNormal += 120;
            }
        }

        g.cruise = 22 + Math.min(22, g.meters / 120);
        const capMs = v.topKmh ? (v.topKmh / 3.6) : 0;
        let target = capMs
            ? lerp(capMs * 0.50, capMs * 0.80, Math.min(1, g.meters / 1400))
            : g.cruise * v.max;
        g.braking = false;
        if (!g.over) {
            if (input.up || input.nitro) g.parked = false;
            if (input.brake) {
                target = 0; // Tahan rem bisa menurunkan kecepatan sampai 0 km/j!
                g.braking = true;
                if (p.speed < 0.8) g.parked = true;
                if ((g.vk === 'bus' || g.vk === 'sdd') && p.speed > 14) sfx.brakeHiss();
            } else if (g.parked) {
                target = 0;
            } else if (input.up) {
                target = capMs ? capMs : target * 1.15;
            }
        }
        if (g.modChit) {
            g.fuel = 100;
            g.nitro = 1;
            g.hp = g.v.hp;
        }
        g.nitroOn = !g.over && !cdActive && input.nitro && g.nitro > 0.02 && g.fuel > 0;
        if (g.nitroOn) {
            target = capMs ? capMs : target * 1.48;
            if (!g.modChit) {
                g.nitro = Math.max(0, g.nitro - dt * 0.22);
                g.fuel = Math.max(0, g.fuel - dt * 1.5);
            }
        } else if (!g.over) {
            g.nitro = Math.min(1, g.nitro + dt * 0.015);
        }
        if (capMs && target > capMs) target = capMs;
        if (g.over || g.fuel <= 0) target = 0;

        const up = g.nitroOn ? (capMs ? 62 : 36) : (capMs ? 36 : 16);
        const down = (input.brake && !g.over) ? (capMs ? 58 : 38) : (g.fuel <= 0 || g.over) ? 18 : 13;
        const prevSp = p.speed;
        p.speed += clamp(target - p.speed, -down * dt, up * dt);
        if (p.speed < 0) p.speed = 0;

        const accel = (p.speed - prevSp) / Math.max(0.001, dt);
        const targetPitch = clamp(-accel * 0.0014 + (g.nitroOn ? -0.022 : 0), -0.04, 0.04);
        g.pitch = lerp(g.pitch || 0, targetPitch, clamp(dt * 8, 0, 1));

        g.topKmh = Math.max(g.topKmh, p.speed * 3.6);
        // Mode Ngeblong / Lawan Arah (melewati garis tengah kuning ke 2 lajur kanan)
        g.wrongWay = !g.over && !cdActive && p.x > 0.35 && p.speed > 10;
        if (!g.over) {
            g.meters += p.speed * dt;
            if (g.wrongWay) {
                g.bonus += 16 * dt;
                g.nitro = Math.min(1, g.nitro + dt * 0.032);
            }
            const fuelRate = p.speed < 0.5 ? 0.05 : 1.45;
            if (!cdActive && !g.modChit) g.fuel = Math.max(0, g.fuel - dt * fuelRate);
        }
        if (g.comboT > 0) {
            g.comboT -= dt;
            if (g.comboT <= 0) g.combo = 0;
        }

        // Kemudi (tidak menggeser bodi ke samping saat berhenti total 0 km/j)
        const steer = g.over ? 0 : input.right - input.left;
        const grip = 1 - g.rain * 0.18;
        const speedSteer = p.speed < 0.35 ? 0 : (0.35 + 0.65 * Math.min(1, p.speed / 16)) * Math.min(1, p.speed / 2.2);
        const tvx = steer * v.steer * grip * speedSteer;
        p.vx += clamp(tvx - p.vx, -120 * dt, 120 * dt);
        p.x += p.vx * dt;

        const inZone = g.zoneA != null && g.meters >= g.zoneA && (g.zoneB == null || g.meters <= g.zoneB);
        g.roadNarrow = inZone;
        if (inZone && !g.over) {
            const zMin = -LANE_W + v.w * 0.5 + 0.2, zMax = LANE_W - v.w * 0.5 - 0.2;
            const outside = p.x < zMin - 0.01 || p.x > zMax + 0.01;
            if (outside && !g.zoneIn) {
                // Baru masuk zona sempit: digiring halus ke lajur 1/2
                p.x += clamp(clamp(p.x, zMin, zMax) - p.x, -8 * dt, 8 * dt);
                p.vx = 0;
            } else {
                g.zoneIn = true;
                if (p.x < zMin) { p.x = zMin; if (p.vx < 0) p.vx = 0; }
                else if (p.x > zMax) { p.x = zMax; if (p.vx > 0) p.vx = 0; }
            }
        } else {
            g.zoneIn = false;
        }

        const minX = -ROAD_HALF + v.w * 0.5 + 0.25;
        const maxX = ROAD_HALF - v.w * 0.5 - 0.25;
        if (p.x < minX || p.x > maxX) {
            const hitSide = p.x < minX ? -1 : 1;
            p.x = clamp(p.x, minX, maxX);
            if (Math.abs(p.vx) > 5.5) {
                g.shake = Math.max(g.shake, 4);
                p.speed *= 1 - 0.3 * dt;
                for (let i = 0; i < 2; i++) {
                    puff(g, p.x + hitSide * v.w * 0.5, 0.55, p.z + rand(-2, 2), rand(-2, 2), rand(1, 4), -4, 0.3, 0.9, [1.0, 0.82, 0.35], { glow: true });
                }
            }
            p.vx = 0;
        }

        // Scenery
        g.sceneZ -= p.speed * dt;
        while (g.sceneZ <= 0) { addScenery(g, DRAW_DIST); g.sceneZ += 12; }
        for (let i = g.scenery.length - 1; i >= 0; i--) {
            g.scenery[i].z -= p.speed * dt;
            if (g.scenery[i].z < -26) g.scenery.splice(i, 1);
        }

        // Spawn lalu lintas depan, lawan arah & kendaraan cepat dari belakang (bisa nyalip!)
        if (!cdActive && !g.over) {
            g.spawnZ -= Math.max(p.speed, 11) * dt;
            if (g.spawnZ <= 0) {
                const dif = clamp(g.meters / 3600, 0, 1);
                const interval = lerp(42, 26, dif);
                if (spawnTraffic(g, p.speed < 9)) {
                    g.spawnZ = interval * rand(0.85, 1.25);
                } else {
                    g.spawnZ = 8;
                }
            }
            if (p.speed < 27) {
                g.rearSpawnT -= dt * (p.speed < 12 ? 1.15 : 0.65);
                if (g.rearSpawnT <= 0) {
                    g.rearSpawnT = spawnRearTraffic(g) ? rand(1.9, 3.4) : 0.7;
                }
            }
            g.pickZ -= p.speed * dt;
            if (g.pickZ <= 0) { spawnPickups(g); g.pickZ = rand(52, 92); }
        }

        // Anti-Trap AI: jaga jarak, cegah tembok sejajar, dan kendaraan belakang bisa NYALIP!
        for (let i = 0; i < g.traffic.length; i++) {
            const a = g.traffic[i];
            if (a.kind === 'cone') continue;
            a.brake = false;
            if (a.kind === 'ambulance') {
                // Ambulance Racing 120 km/j selalu menjaga kecepatan penuh & membuka jalan!
                a.s = a.baseS;
                continue;
            }
            if ((a.yieldStop || 0) > 0) {
                // Kendaraan lawan arah yang kena Lampu Tembak (R) mengerem mendadak hingga BERHENTI!
                a.yieldStop -= dt;
                a.s = lerp(a.s, 0, clamp(dt * 9.5, 0, 1));
                if (Math.abs(a.s) < 0.4) a.s = 0;
                a.brake = true;
                continue;
            }
            if (a.baseS !== undefined) {
                const isOvertaker = a.dir === 1 && (a.fromBehind || a.overtakeShout || (a.sw && a.sw.overtaker));
                const wantS = isOvertaker ? Math.max(a.baseS, p.speed + 8.0) : a.baseS;
                a.s = lerp(a.s, wantS, clamp(dt * (isOvertaker ? 3.8 : 1.5), 0, 1));
            }
            // Kendaraan searah di belakang yang lebih cepat -> sein, pindah lajur & NYALIP tanpa menabrak!
            if (a.dir === 1 && !g.over && !cdActive && a.z < p.z + v.len * 0.35) {
                const dzBehind = p.z - a.z;
                const gapZ = (p.z - v.len * 0.5) - (a.z + a.len * 0.5);
                const overlapX = Math.abs(a.dx - p.x) < (v.w + a.w) * 0.5 + 0.60;
                if (dzBehind > 0 && dzBehind < 48 && (a.s > p.speed + 0.35 || gapZ < 14)) {
                    if (overlapX && !a.sw && !a.yieldMove) {
                        const tgt = pickOvertakeTarget(g, a, p, v);
                        if (tgt) {
                            const dirSign = Math.sign(tgt.x - a.x) || 1;
                            a.sw = { dir: dirSign, warn: 0.14, move: 0.48, dur: 0.48, fromX: a.x, toX: tgt.x, targetLane: tgt.lane, overtaker: true };
                            a.blink = dirSign;
                            if (!a.overtakeShout && dzBehind < 30) {
                                a.overtakeShout = true;
                                sfx.playerHornShort();
                                floatText(g, a.dx, a.h + 0.9, a.z, pick(['PERMISI NYALIP!', 'NYALIP BOS!', 'TIN! NYALIP!']), '#fbbf24');
                            }
                        }
                    }
                    if (overlapX && gapZ < 14) {
                        const safeSpd = gapZ < 4 ? Math.max(0, p.speed - 2.5) : Math.max(0, lerp(p.speed, a.baseS, clamp((gapZ - 4) / 10, 0, 1)));
                        if (a.s > safeSpd) {
                            a.s = gapZ < 4.5 ? safeSpd : lerp(a.s, safeSpd, clamp(dt * 12, 0, 1));
                            a.brake = true;
                        }
                    }
                }
            }
            for (let j = 0; j < g.traffic.length; j++) {
                if (i === j) continue;
                const b = g.traffic[j];
                // 1. Kendaraan di jalur yang sama (berdasarkan posisi X aktual): jaga jarak agar tidak saling tabrak
                if (a.dir === b.dir && Math.abs(a.dx - b.dx) < (a.w + b.w) * 0.5 + 0.30) {
                    const aheadDist = a.dir === 1 ? (b.z - a.z) : (a.z - b.z);
                    const minGap = (a.len + b.len) * 0.5 + 14;
                    if (aheadDist > 0 && aheadDist < minGap) {
                        if (a.dir === 1 && a.s > b.s) { a.s = b.s; a.brake = true; }
                        if (a.dir === -1 && a.s < b.s) { a.s = b.s; a.brake = true; }
                    }
                }
                // 2. Anti-Tembok Berdampingan (0 vs 1, atau 2 vs 3): jangan pernah sejajar!
                const sameSide = (a.lane < 2 && b.lane < 2) || (a.lane >= 2 && b.lane >= 2);
                if (sameSide && a.lane !== b.lane && a.z > 8 && b.z > 8) {
                    const dz = a.z - b.z;
                    const safeStagger = (a.len + b.len) * 0.5 + 18; // Selalu ada celah salip >= 18m + panjang bus!
                    if (Math.abs(dz) < safeStagger) {
                        // Kendaraan yang lebih dekat ke pemain melaju sedikit lebih cepat / yang lebih jauh mengerem
                        if (a.dir === 1) {
                            // d(a.z - b.z)/dt = a.s - b.s: buka celah diagonal dengan cepat!
                            if (dz >= 0) { a.s = Math.max(a.s, b.s + 5); }
                            else { a.s = Math.min(a.s, Math.max(2, b.s - 6)); a.brake = true; }
                        } else {
                            // Lawan arah (s negatif): yang lebih jauh (dz >= 0) melambat ke -2 agar a.s - b.s > 0
                            if (dz >= 0) { a.s = lerp(a.s, -2.5, clamp(dt * 6, 0, 1)); a.brake = true; }
                        }
                    }
                }
            }
        }

        // Lalu lintas (2 lajur kiri searah, 2 lajur kanan lawan arah) + Reaksi LAMPU TEMBAK (R)
        for (let i = g.traffic.length - 1; i >= 0; i--) {
            const t = g.traffic[i];
            t.z -= (p.speed - t.s) * dt;

            // Lajur 0 & 3 ditutup: searah di lajur 0 menyatu ke lajur 1, lawan arah di lajur 3 menyatu ke lajur 2 (di dalam kerucut)
            if (g.zoneA != null && (t.lane === 0 || t.lane === 3) && t.kind !== 'cone' && !t.yieldMove && !(t.yieldStop > 0)) {
                const mW = g.meters + t.z;
                if (mW >= g.zoneA - 28 && (g.zoneB == null || mW <= g.zoneB + 20)) {
                    const toLane = t.lane === 0 ? 1 : 2;
                    const toX = laneX(toLane);
                    const blockedMerge = g.traffic.some(o => o !== t && o.dir === t.dir && Math.abs(o.dx - toX) < 2.2 && Math.abs(o.z - t.z) < (o.len + t.len) * 0.5 + 9);
                    if (!blockedMerge) {
                        t.sw = null;
                        t.yieldMove = { fromX: t.x, toX, dur: 0.72, t: 0, targetLane: toLane };
                        if (t.dir === 1) t.blink = Math.sign(toX - t.x) || 1;
                    } else if (Math.abs(t.z) > 25 && mW >= g.zoneA + 10 && (g.zoneB == null || mW <= g.zoneB - 10)) {
                        g.traffic.splice(i, 1);
                        continue;
                    }
                }
            }

            // Kendaraan di depan Ambulance searah otomatis minggir kasih jalan!
            if (t.dir === 1 && t.kind !== 'ambulance' && t.kind !== 'cone' && !t.yieldMove) {
                const amb = g.traffic.find(o => o.kind === 'ambulance' && o.dir === 1 && o.lane === t.lane && t.z - o.z > 0 && t.z - o.z < 46);
                if (amb) {
                    const toX = t.lane === 1 ? laneX(0) : -ROAD_HALF + t.w * 0.5 - 0.55;
                    t.sw = null;
                    t.yieldMove = { fromX: t.x, toX, dur: 0.45, t: 0, targetLane: 0 };
                    t.blink = -1;
                }
            }

            // Reaksi terhadap LAMPU TEMBAK (R) pemain!
            if ((t.hornDuelT || 0) > 0) t.hornDuelT = Math.max(0, t.hornDuelT - dt);
            if (g.highBeam > 0.15 && !g.over && !cdActive && t.kind !== 'cone' && t.kind !== 'ambulance' && t.z > 1 && t.z < 155) {
                const dxBeam = Math.abs(t.dx - p.x);
                const beamHitW = (v.w + t.w) * 0.5 + 1.0;
                if (t.dir === -1 && dxBeam < beamHitW) {
                    // LAWAN ARAH kena lampu tembak -> ADU KLAKSON PANJANG + ADU DIM + BERHENTI + PINDAH JALUR!
                    if (!t.hornDuelT || t.hornDuelT <= 0.1) {
                        sfx.oncomingHorn();
                        sfx.screech();
                        t.hornDuelT = 1.65;
                        floatText(g, t.dx, t.h + 1.0, t.z, pick(['TIIIIIIIIN!! MINGGIR!', 'KLAKSON PANJANG!!', 'TIIIIN!! BERHENTI!']), '#ff6b6b');
                    }
                    t.yieldStop = 2.6;
                    t.sw = null;
                    if (!t.yieldMove) {
                        let targetX = null;
                        let targetLane = t.lane;
                        const lane3Closed = laneBlockedAt(g, 3, g.meters + t.z, 14);
                        if (lane3Closed) {
                            // Di dalam zona jalan sempit: tetap di lajur 2 (jangan pernah keluar melewati kerucut kanan!)
                            targetX = LANE_W - t.w * 0.5 - 0.14;
                            targetLane = 2;
                        } else if (t.lane === 2 || t.x < 3.5) {
                            const busy3 = g.traffic.some(o => o !== t && o.lane === 3 && Math.abs(o.z - t.z) < 15);
                            targetX = busy3 ? (ROAD_HALF - t.w * 0.5 + 0.35) : laneX(3);
                            targetLane = 3;
                        } else {
                            const busy2 = g.traffic.some(o => o !== t && o.lane === 2 && Math.abs(o.z - t.z) < 16);
                            if (!busy2 && p.x > 3.2) {
                                targetX = laneX(2);
                                targetLane = 2;
                            } else if (t.x < ROAD_HALF - t.w * 0.5 + 0.35) {
                                targetX = ROAD_HALF - t.w * 0.5 + 0.45;
                                targetLane = 3;
                            }
                        }
                        if (targetX !== null && Math.abs(targetX - t.x) > 0.25) {
                            t.yieldMove = { fromX: t.x, toX: targetX, dur: 0.46, t: 0, targetLane };
                            t.blink = targetX > t.x ? -1 : 1; // Lawan arah yaw=PI: -1 menyalakan sisi kanan (+X)
                        }
                    }
                } else if (t.dir === 1 && dxBeam < beamHitW && !t.yieldMove) {
                    // DI DEPAN SEARAH kena lampu tembak -> LANGSUNG MINGGIR KASIH JALAN!
                    let targetX = null;
                    let targetLane = t.lane;
                    if (t.lane === 1) {
                        if (laneBlockedAt(g, 0, g.meters + t.z, 12)) {
                            targetX = -LANE_W + t.w * 0.5 + 0.10;
                            targetLane = 1;
                        } else {
                            const busy0 = g.traffic.some(o => o !== t && o.lane === 0 && Math.abs(o.z - t.z) < 16);
                            targetX = busy0 ? laneX(0) - 0.45 : laneX(0);
                            targetLane = 0;
                        }
                    } else if (t.lane === 0) {
                        const busy1 = g.traffic.some(o => o !== t && o.lane === 1 && Math.abs(o.z - t.z) < 18);
                        if (!busy1 && p.x < laneX(0) + 1.6) {
                            targetX = laneX(1);
                            targetLane = 1;
                        } else {
                            // Minggir ke bahu kiri jalan agar lajur 0 terbuka lebar!
                            targetX = -ROAD_HALF + t.w * 0.5 - 0.55;
                            targetLane = 0;
                        }
                    }
                    if (targetX !== null && Math.abs(targetX - t.x) > 0.35) {
                        t.sw = null;
                        t.yieldMove = { fromX: t.x, toX: targetX, dur: 0.50, t: 0, targetLane };
                        t.blink = targetX < t.x ? -1 : 1;
                        floatText(g, t.dx, t.h + 0.9, t.z, pick(['MINGGIR!', 'SILAKAN BOS!', 'KASIH JALAN!']), '#60a5fa');
                    }
                }
            }

            // Proses animasi minggir cepat (yieldMove)
            if (t.yieldMove) {
                t.yieldMove.t += dt;
                const k = clamp(t.yieldMove.t / t.yieldMove.dur, 0, 1);
                t.x = lerp(t.yieldMove.fromX, t.yieldMove.toX, ease(k));
                if (k >= 1) {
                    if (t.yieldMove.targetLane !== undefined) t.lane = t.yieldMove.targetLane;
                    t.x = t.yieldMove.toX;
                    t.yieldMove = null;
                    t.blink = 0;
                }
            }

            // Kedip lampu jauh (DIM!) dari kendaraan lawan arah jika adu klakson atau pemain ngeblong di jalurnya
            if (t.dir === -1 && t.kind !== 'cone' && ((t.hornDuelT || 0) > 0 || (t.yieldStop || 0) > 0 || (t.z > 8 && t.z < 76 && Math.abs(t.dx - p.x) < 2.6))) {
                t.dimFlash = Math.floor(g.t * 14) % 2 === 0;
            } else {
                t.dimFlash = false;
            }

            // Pindah lajur HANYA jauh di depan (> 72m) dan HANYA jika target benar-benar kosong +/- 44m
            if (t.switcher && !t.sw && !t.yieldMove && !(t.yieldStop > 0) && t.z > 72 && t.z < 145 && p.speed > t.s + 3) {
                const minL = t.lane < 2 ? 0 : 2;
                const maxL = t.lane < 2 ? 1 : 3;
                const dir = t.lane === minL ? 1 : -1;
                const nl = t.lane + dir;
                const clear = !laneBlockedAt(g, nl, g.meters + t.z, 28) && !g.traffic.some(o => o !== t && Math.abs(o.z - t.z) < 44);
                if (nl >= minL && nl <= maxL && clear) {
                    t.sw = { dir, warn: 1.05, move: 0.85, fromX: t.x };
                }
                t.switcher = false;
            }
            if (t.sw) {
                if (t.sw.warn > 0) {
                    t.sw.warn -= dt;
                    t.blink = t.sw.dir;
                } else {
                    const dur = t.sw.dur || (t.sw.overtaker ? 0.48 : 0.75);
                    if (!t.sw.dur) t.sw.dur = dur;
                    t.sw.move -= dt;
                    const k = 1 - clamp(t.sw.move / dur, 0, 1);
                    const toX = t.sw.toX !== undefined ? t.sw.toX : (t.sw.fromX + t.sw.dir * LANE_W);
                    t.x = lerp(t.sw.fromX, toX, ease(k));
                    t.blink = t.sw.dir;
                    if (t.sw.move <= 0) {
                        t.lane = t.sw.targetLane !== undefined ? t.sw.targetLane : (t.lane + t.sw.dir);
                        t.x = toX;
                        t.sw = null;
                        t.blink = 0;
                    }
                }
            }
            t.dx = t.kind === 'moto' ? t.x + Math.sin(g.t * 3.2 + t.ph) * 0.35 : t.x;

            const minZ = (t.fromBehind || (t.dir === 1 && t.s > p.speed + 0.5)) ? -48 : -26;
            if (t.z < minZ || t.z > 280) { g.traffic.splice(i, 1); continue; }

            if (!g.over) {
                const dx = Math.abs(t.dx - p.x);
                const dz = Math.abs(t.z - p.z);
                const collide = dx < (v.w + t.w) * 0.45 && dz < (v.len + t.len) * 0.44;
                if (collide && g.inv <= 0 && !cdActive) { crash(g, t, i); continue; }
                if (t.fromBehind && t.kind !== 'ambulance') {
                    if (!t.passed && t.z > p.z + v.len * 0.55) {
                        t.passed = true;
                        g.bonus += 10;
                        floatText(g, t.dx, t.h + 0.85, t.z, 'DISALIP!', '#94a3b8');
                    }
                } else {
                    const ambPassed = t.kind === 'ambulance' && ((t.dir === 1 && t.z > p.z + v.len * 0.6) || (t.dir === -1 && t.z < p.z - t.len * 0.35));
                    if (!t.passed && (ambPassed || (t.kind !== 'ambulance' && t.z < p.z - t.len * 0.35))) {
                        t.passed = true;
                        if (t.kind === 'ambulance') {
                            g.bonus += 150;
                            sfx.heart();
                            floatText(g, p.x, v.h + 1.0, p.z + 4, '+150 BERI JALAN AMBULANCE!', '#4ade80');
                        } else if (t.kind !== 'cone' && dx < (v.w + t.w) * 0.5 + 1.45 && dx >= (v.w + t.w) * 0.45) {
                            g.combo = Math.min(5, (g.combo || 0) + 1);
                            g.comboT = 3.5;
                            const mult = t.dir === -1 ? 2 : 1;
                            const pts = 20 * g.combo * mult;
                            g.bonus += pts;
                            sfx.near(g.combo);
                            const lbl = t.dir === -1
                                ? (g.combo > 1 ? 'NGEBLONG x' + g.combo + '! +' : 'NGEBLONG! +') + pts
                                : (g.combo > 1 ? 'NYARIS x' + g.combo + '! +' : 'NYARIS! +') + pts;
                            floatText(g, p.x, v.h + 0.8, p.z + 3, lbl, t.dir === -1 ? '#fbbf24' : '#7df9ff');
                        }
                    }
                }
            }
        }

        // Item pickups
        for (let i = g.pickups.length - 1; i >= 0; i--) {
            const k = g.pickups[i];
            k.z -= p.speed * dt;
            if (k.z < -20) { g.pickups.splice(i, 1); continue; }
            if (g.over) continue;
            if (Math.abs(k.x - p.x) < v.w * 0.55 + 0.7 && Math.abs(k.z - p.z) < v.len * 0.5 + 0.8) {
                g.pickups.splice(i, 1);
                if (k.type === 'coin') {
                    g.coins++; g.bonus += 10; sfx.coin();
                    burst(g, k.x, 0.9, k.z, 6, [1.0, 0.84, 0.25], 5, true);
                } else if (k.type === 'fuel') {
                    g.fuel = Math.min(100, g.fuel + 38); sfx.fuel();
                    floatText(g, p.x, v.h + 0.6, p.z + 2, '+BENSIN', '#4ade80');
                    burst(g, k.x, 0.9, k.z, 12, [0.30, 0.95, 0.52], 7, true);
                } else if (k.type === 'nitro') {
                    g.nitro = Math.min(1, g.nitro + 0.5); sfx.nitro();
                    floatText(g, p.x, v.h + 0.6, p.z + 2, '+NITRO', '#38bdf8');
                    burst(g, k.x, 0.9, k.z, 12, [0.05, 0.92, 1.0], 7, true);
                } else if (k.type === 'heart') {
                    g.hp = Math.min(g.v.hp, g.hp + 1); sfx.heart();
                    floatText(g, p.x, v.h + 0.6, p.z + 2, '+NYAWA', '#fb7185');
                    burst(g, k.x, 0.9, k.z, 12, [1.0, 0.35, 0.62], 7, true);
                }
            }
        }

        if (g.inv > 0) g.inv -= dt;
        g.shake = Math.max(0, g.shake - dt * 42);

        // Knalpot & api nitro 3D
        g.exT -= dt;
        if (g.exT <= 0 && p.speed > 2) {
            g.exT = g.nitroOn ? 0.015 : 0.075;
            const rz = p.z - v.len * 0.5 - 0.15;
            if (g.nitroOn) {
                for (const sx of [-1, 1]) {
                    const col = Math.random() < 0.5 ? [1.0, 0.72, 0.12] : [0.0, 0.95, 0.88];
                    puff(g, p.x + sx * v.w * 0.26, 0.36, rz, rand(-0.4, 0.4), rand(0, 0.5), -rand(4, 9), rand(0.12, 0.24), rand(1.1, 1.8), col, { glow: true });
                }
            } else {
                puff(g, p.x + v.w * 0.24, 0.36, rz, rand(-0.25, 0.25), rand(0.4, 1.1), -rand(1, 3), rand(0.32, 0.55), 0.75, [0.78, 0.82, 0.88], { grow: 1.6 });
            }
        }
        if (g.rain > 0.3 && p.speed > 14 && Math.random() < 0.55) {
            puff(g, p.x + rand(-v.w * 0.45, v.w * 0.45), 0.22, p.z - v.len * 0.46, rand(-1.2, 1.2), rand(0.5, 1.8), -rand(2, 5), 0.34, 0.9, [0.76, 0.86, 0.98], { grow: 1.6 });
        }

        if (!g.over && g.fuel <= 0 && p.speed < 1.8) endRun(g, 'Bensin habis!');
        if (g.over) {
            g.overT += dt;
            if (g.overT > 1.05 && !g.panel) showOver();
        }
    }

    function updateFx(dt) {
        const g = G;
        for (let i = g.parts.length - 1; i >= 0; i--) {
            const q = g.parts[i];
            q.x += q.vx * dt;
            q.y += q.vy * dt;
            q.z += q.vz * dt;
            q.life -= dt;
            if (q.life <= 0) g.parts.splice(i, 1);
        }
        for (let i = g.texts.length - 1; i >= 0; i--) {
            const tx = g.texts[i];
            tx.life -= dt;
            if (tx.life <= 0) g.texts.splice(i, 1);
        }
        for (const l of g.lines) {
            l.y += g.p.speed * 0.03 * dt;
            if (l.y > 1.1) { l.y = rand(-0.2, 0.2); l.x = rand(0, 1); }
        }
        for (const d of g.drops) {
            d.y += d.s * dt;
            d.x -= 0.16 * dt;
            if (d.y > 1.05) { d.y = -0.05; d.x = rand(0, 1.15); }
            if (d.x < -0.05) d.x = 1.05;
        }
    }

    function render() {
        const g = G;
        let scene = null;
        if (g.idle) {
            scene = renderGarageGL(engine, lib, g, glCanvas.width, glCanvas.height);
        } else {
            scene = renderHighwayGL(engine, lib, g, glCanvas.width, glCanvas.height);
        }
        hudCtx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
        renderOverlay2D(hudCtx, g, view, scene);
    }

    /* ---------- UI Garasi, Rekaman Jejak Netlify & Alur Game ---------- */
    function fmtDur(sec) {
        const s = Math.max(0, Number(sec) || 0);
        const m = Math.floor(s / 60);
        const r = (s % 60).toFixed(1).padStart(4, '0');
        return String(m).padStart(2, '0') + ':' + r;
    }

    function setMode(m) {
        S.mode = m;
        frame.dataset.mode = m;
        $('#menu').classList.toggle('hidden', m !== 'menu');
        $('#pause').classList.toggle('hidden', m !== 'paused');
        $('#over').classList.toggle('hidden', !(m === 'over' && G && G.panel));
        const hallEl = $('#hall');
        if (hallEl) hallEl.classList.toggle('hidden', m !== 'hall');
    }

    function updateChampBadge() {
        const cTxt = $('#champTxt');
        if (!cTxt) return;
        const ch = hallCache.champion;
        cTxt.textContent = ch ? `${ch.name} (${fmtDur(ch.durationSec)})` : 'Belum ada';
    }

    function renderHall() {
        const champEl = $('#hallChamp');
        const listEl = $('#hallList');
        if (!champEl || !listEl) return;
        const ch = hallCache.champion;
        if (ch) {
            champEl.innerHTML = '';
            const strong = document.createElement('b');
            strong.textContent = `👑 PEMEGANG REKOR TERLAMA: ${ch.name}`;
            champEl.appendChild(strong);
            champEl.appendChild(document.createTextNode(
                ` — Bertahan ${fmtDur(ch.durationSec)} • Skor ${ch.score} • ${ch.meters} m (${ch.vehicle})`
            ));
        } else {
            champEl.textContent = hallCache.offline
                ? 'Mode Lokal (Offline). Mainkan di versi live Netlify untuk melihat rekor seluruh pemain!'
                : 'Belum ada catatan rekor di Netlify. Jadilah pemenang pertama!';
        }

        listEl.innerHTML = '';
        const recs = hallCache.records || [];
        if (!recs.length) {
            const empty = document.createElement('p');
            empty.className = 'msg';
            empty.textContent = 'Belum ada rekaman perjalanan yang tersimpan.';
            listEl.appendChild(empty);
            return;
        }
        recs.forEach((r, idx) => {
            const row = document.createElement('div');
            row.className = 'hall-row' + (idx === 0 ? ' top1' : '');

            const rk = document.createElement('div');
            rk.className = 'hall-rank';
            rk.textContent = idx === 0 ? '👑 #1' : '#' + (idx + 1);

            const who = document.createElement('div');
            who.className = 'hall-who';
            const nm = document.createElement('b');
            nm.textContent = r.name;
            const meta = document.createElement('small');
            meta.textContent = `${r.vehicle} • ${r.livery} • ${r.topKmh} km/j`;
            who.appendChild(nm);
            who.appendChild(meta);

            const dur = document.createElement('div');
            dur.className = 'hall-dur';
            dur.textContent = fmtDur(r.durationSec);

            const sc = document.createElement('div');
            sc.className = 'hall-sc';
            sc.textContent = `${r.score} pts`;

            row.appendChild(rk);
            row.appendChild(who);
            row.appendChild(dur);
            row.appendChild(sc);
            listEl.appendChild(row);
        });
    }

    async function fetchRecords() {
        try {
            if (typeof fetch !== 'function' || (typeof location !== 'undefined' && location.protocol === 'file:')) throw new Error('offline');
            const res = await fetch('/api/records', { cache: 'no-store' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            hallCache = { records: data.records || [], champion: data.champion || null, offline: false };
        } catch (e) {
            hallCache = { records: S.localRecords, champion: S.localRecords[0] || null, offline: true };
        }
        updateChampBadge();
        renderHall();
    }

    async function submitRecord() {
        const g = G;
        if (!g || g.savedOnline || g.cheated) return;
        const nameInput = $('#driverName');
        const statusEl = $('#saveStatus');
        const btn = $('#saveRecordBtn');
        const name = (nameInput ? nameInput.value : S.driverName).trim().slice(0, 20) || 'Sopir Nusantara';
        S.driverName = name;
        store.set('driverName', name);

        const liv = LIVERIES[g.livery] || LIVERIES.garuda;
        const payload = {
            name,
            durationSec: g.finalDuration || Number((g.elapsed || 0).toFixed(1)),
            score: g.finalScore || 0,
            meters: Math.floor(g.meters),
            topKmh: Math.round(g.topKmh),
            coins: g.coins,
            vehicle: g.v.name,
            livery: liv.name
        };

        // Simpan juga ke daftar lokal sebagai cadangan
        S.localRecords.push({ ...payload, id: 'loc-' + Date.now(), createdAt: new Date().toISOString() });
        S.localRecords.sort((a, b) => (b.durationSec - a.durationSec) || (b.score - a.score));
        S.localRecords = S.localRecords.slice(0, 15);
        store.set('localRecords', S.localRecords);

        if (btn) btn.disabled = true;
        if (statusEl) { statusEl.textContent = 'Mengirim rekaman ke Netlify...'; statusEl.className = 'msg save-msg'; }

        try {
            if (typeof fetch !== 'function' || (typeof location !== 'undefined' && location.protocol === 'file:')) throw new Error('offline');
            const res = await fetch('/api/records', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Gagal menyimpan');
            g.savedOnline = true;
            hallCache = { records: data.records || [], champion: data.champion || null, offline: false };
            updateChampBadge();
            renderHall();
            if (statusEl) {
                statusEl.textContent = data.rank
                    ? `Tersimpan di Netlify! Peringkat #${data.rank} Rekor Terlama!`
                    : 'Tersimpan di rekaman jejak Netlify!';
                statusEl.className = 'msg save-msg ok';
            }
        } catch (err) {
            if (btn) btn.disabled = false;
            hallCache = { records: S.localRecords, champion: S.localRecords[0] || null, offline: true };
            updateChampBadge();
            renderHall();
            if (statusEl) {
                statusEl.textContent = err.message === 'offline'
                    ? 'Tersimpan di browser lokal (buka URL Netlify untuk rekor global).'
                    : err.message;
                statusEl.className = 'msg save-msg warn';
            }
        }
    }

    function openHall(fromMode) {
        hallReturnMode = fromMode || 'menu';
        setMode('hall');
        renderHall();
        fetchRecords();
    }

    function closeHall() {
        setMode(hallReturnMode);
    }

    function buildLiveries() {
        const wrap = $('#liveries');
        wrap.innerHTML = '';
        LIVERY_ORDER.forEach(id => {
            const liv = LIVERIES[id];
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'liv-swatch' + (S.livery === id ? ' sel' : '');
            b.title = liv.name;
            b.style.background = `linear-gradient(135deg, ${liv.pri} 50%, ${liv.sec} 50%)`;
            b.addEventListener('click', () => {
                initAudio();
                S.livery = id;
                store.set('livery', id);
                if (G) G.livery = id;
                $('#menuMsg').textContent = 'Livery ' + liv.name + ' (' + liv.po + ') terpasang!';
                $('#menuMsg').classList.remove('warn');
                refreshMenu();
            });
            wrap.appendChild(b);
        });
    }

    function buildCards() {
        const wrap = $('#cards');
        wrap.innerHTML = '';
        V_ORDER.forEach(id => {
            const v = VEHICLES[id];
            const owned = S.owned.includes(id);
            const el = document.createElement('div');
            el.className = 'card' + (S.sel === id ? ' sel' : '') + (owned ? '' : ' locked');

            const cv = document.createElement('canvas');
            cv.width = 220;
            cv.height = 132;
            renderCardSnapshot(engine, lib, id, S.livery, cv);
            el.appendChild(cv);

            const nm = document.createElement('div');
            nm.className = 'nm';
            nm.textContent = v.name;
            el.appendChild(nm);

            const st = document.createElement('div');
            st.className = 'st';
            const topEst = v.topKmh || Math.round(v.max * 185);
            const stats = [['Nyawa', v.hp / 4], ['Lincah', v.steer / 23.5], ['Kencang', topEst / 350]];
            stats.forEach(([n, val]) => {
                const l = document.createElement('span'); l.textContent = n;
                const b = document.createElement('div'); b.className = 'bar';
                const i = document.createElement('i'); i.style.width = Math.round(clamp(val, 0.1, 1) * 100) + '%';
                b.appendChild(i);
                st.appendChild(l); st.appendChild(b);
            });
            el.appendChild(st);

            const tag = document.createElement('div');
            tag.className = 'tag';
            tag.textContent = owned ? (S.sel === id ? 'DIPAKAI' : 'PAKAI') : 'BELI ' + v.price + ' KOIN';
            el.appendChild(tag);

            el.addEventListener('click', () => {
                initAudio();
                const msg = $('#menuMsg');
                if (S.owned.includes(id)) {
                    S.sel = id;
                    store.set('sel', id);
                    msg.textContent = v.name + ' siap jalan di Tol Nusantara!';
                    msg.classList.remove('warn');
                } else if (S.wallet >= v.price) {
                    S.wallet -= v.price;
                    S.owned.push(id);
                    S.sel = id;
                    store.set('wallet', S.wallet);
                    store.set('owned', S.owned);
                    store.set('sel', id);
                    sfx.buy();
                    msg.textContent = v.name + ' berhasil dibeli!';
                    msg.classList.remove('warn');
                } else {
                    sfx.no();
                    msg.textContent = 'Koin kurang ' + (v.price - S.wallet) + ' lagi!';
                    msg.classList.add('warn');
                }
                refreshMenu();
                if (G && G.idle) { G.v = VEHICLES[S.sel]; G.vk = S.sel; }
            });
            wrap.appendChild(el);
        });
    }

    function refreshMenu() {
        $('#bestTxt').textContent = S.best;
        $('#walletTxt').textContent = S.wallet;
        buildLiveries();
        buildCards();
        updateTopButtons();
    }

    function startGame() {
        initAudio();
        G = makeRun(false);
        $('#over').classList.add('hidden');
        setMode('playing');
        updateTopButtons();
    }

    function pauseGame() {
        if (S.mode !== 'playing' || !G || G.over) return;
        setMode('paused');
    }

    function resumeGame() {
        if (S.mode !== 'paused') return;
        setMode('playing');
    }

    function toMenu() {
        G = makeRun(true);
        setMode('menu');
        $('#menuMsg').textContent = 'Pilih armada & livery, lalu tancap gas!';
        $('#menuMsg').classList.remove('warn');
        refreshMenu();
    }

    function showOver() {
        const g = G;
        g.panel = true;
        $('#overTitle').textContent = g.reason.toUpperCase();
        $('#oScore').textContent = g.finalScore;
        $('#oNew').classList.toggle('hidden', !g.newBest);
        const oTime = $('#oTime');
        if (oTime) oTime.textContent = fmtDur(g.finalDuration || 0);
        $('#oDist').textContent = g.meters >= 1000 ? (g.meters / 1000).toFixed(2) + ' km' : Math.floor(g.meters) + ' m';
        $('#oCoins').textContent = '+' + g.coins;
        $('#oSpeed').textContent = Math.round(g.topKmh) + ' km/j';
        const dIn = $('#driverName');
        if (dIn) dIn.value = S.driverName || '';
        const sBtn = $('#saveRecordBtn');
        if (sBtn) sBtn.disabled = !!g.cheated;
        const sMsg = $('#saveStatus');
        if (sMsg) {
            sMsg.textContent = g.cheated
                ? 'Mode Ngelayap (Mod Chit) aktif — rekor tidak dikirim ke papan Netlify.'
                : 'Rekaman jejak pemenang rekor terlama disimpan online di Netlify.';
            sMsg.className = g.cheated ? 'msg save-msg warn' : 'msg save-msg';
        }
        setMode('over');
    }

    $('#startBtn').addEventListener('click', e => { e.currentTarget.blur(); startGame(); });
    $('#againBtn').addEventListener('click', e => { e.currentTarget.blur(); startGame(); });
    $('#menuBtn').addEventListener('click', e => { e.currentTarget.blur(); initAudio(); toMenu(); });
    $('#resumeBtn').addEventListener('click', e => { e.currentTarget.blur(); resumeGame(); });
    $('#restartPauseBtn').addEventListener('click', e => { e.currentTarget.blur(); startGame(); });
    $('#pauseMenuBtn').addEventListener('click', e => { e.currentTarget.blur(); toMenu(); });
    $('#pauseBtn').addEventListener('click', e => {
        e.currentTarget.blur(); initAudio();
        if (S.mode === 'playing') pauseGame();
        else if (S.mode === 'paused') resumeGame();
    });
    $('#hazardBtn').addEventListener('click', e => { e.currentTarget.blur(); toggleHazard(); });
    $('#dimBtn').addEventListener('click', e => { e.currentTarget.blur(); triggerHighBeam(); });
    $('#povBtn').addEventListener('click', e => { e.currentTarget.blur(); initAudio(); toggleCabinPOV(); });
    $('#camBtn').addEventListener('click', e => { e.currentTarget.blur(); initAudio(); cycleCamera(); });
    $('#stroboBtn').addEventListener('click', e => { e.currentTarget.blur(); initAudio(); toggleStrobo(); });
    $('#hornBtn').addEventListener('click', e => { e.currentTarget.blur(); triggerTelolet(); });
    $('#gCabinBtn').addEventListener('click', e => { e.currentTarget.blur(); initAudio(); toggleCabinPOV(); });
    $('#gStroboBtn').addEventListener('click', e => { e.currentTarget.blur(); initAudio(); toggleStrobo(); });
    $('#gTeloletBtn').addEventListener('click', e => { e.currentTarget.blur(); triggerTelolet(); });
    $('#muteBtn').addEventListener('click', e => { e.currentTarget.blur(); initAudio(); setMuted(!S.muted); });
    $('#hallBtn').addEventListener('click', e => { e.currentTarget.blur(); openHall('menu'); });
    $('#overHallBtn').addEventListener('click', e => { e.currentTarget.blur(); openHall('over'); });
    $('#hallRefreshBtn').addEventListener('click', e => { e.currentTarget.blur(); fetchRecords(); });
    $('#hallCloseBtn').addEventListener('click', e => { e.currentTarget.blur(); closeHall(); });
    $('#saveRecordBtn').addEventListener('click', e => { e.currentTarget.blur(); submitRecord(); });

    /* ---------- Loop Utama ---------- */
    let last = performance.now();
    function loop(now) {
        const dt = Math.min(0.033, (now - last) / 1000);
        last = now;
        if (S.mode === 'menu' || S.mode === 'playing' || S.mode === 'over') {
            update(dt);
            updateFx(dt);
        }
        render();
        audioTick(S.mode, G);
        requestAnimationFrame(loop);
    }

    /* ---------- Mulai ---------- */
    resize();
    setMuted(S.muted);
    G = makeRun(true);
    refreshMenu();
    setMode('menu');
    fetchRecords();
    requestAnimationFrame(loop);

    window.__busrush = { S, get G() { return G; }, view, startGame, toMenu, cycleCamera, toggleCabinPOV, toggleStrobo, toggleTurnSig, toggleHazard, toggleModChit, activateMoneyCheat, triggerTelolet, triggerHighBeam, spawnAmbulance, openHall, closeHall };
})();
