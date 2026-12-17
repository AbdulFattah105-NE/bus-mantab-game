/* =========================================================
   BUS RUSH - 3D WebGL World, Mirror-Floor Garage & BUSSID HUD
   Menghubungkan engine WebGL (gl3d) + model (models3d) dengan
   overlay 2D HUD, Kabin Sopir, dan efek cuaca/kecepatan.
   ========================================================= */
(() => {
    'use strict';
    const BR = window.BR = window.BR || {};
    const TAU = Math.PI * 2;
    const FONT = "'Trebuchet MS','Segoe UI',system-ui,sans-serif";

    const LANES = 4;
    const LANE_W = 3.5;
    const ROAD_HALF = (LANES * LANE_W) * 0.5; // 7.0 m
    const DRAW_DIST = 240;

    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const lerp = (a, b, t) => a + (b - a) * t;
    const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const laneX = l => -ROAD_HALF + LANE_W * (l + 0.5);

    function hexToVec3(h) {
        const n = parseInt(h.slice(1), 16);
        return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }

    function rr(c, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
    }

    function heartPath(c, x, y, s) {
        c.beginPath();
        c.moveTo(x, y + s * 0.9);
        c.bezierCurveTo(x - s * 1.3, y + s * 0.1, x - s * 0.7, y - s * 0.9, x, y - s * 0.3);
        c.bezierCurveTo(x + s * 0.7, y - s * 0.9, x + s * 1.3, y + s * 0.1, x, y + s * 0.9);
        c.closePath();
    }

    /* ---------- Atmosfer Dinamis (Pagi -> Siang -> Senja -> Malam -> Fajar) ---------- */
    function computeAtmosphere(g) {
        const ph = ((g.t + 10) % 130) / 130;
        const night = clamp(g.dark, 0, 1);
        const sunset = Math.max(0, Math.sin(ph * TAU - 1.2)) * (1 - night * 0.55);
        const rain = g.rain || 0;

        let skyTop = lerp3([0.10, 0.36, 0.78], [0.18, 0.12, 0.36], sunset);
        let skyMid = lerp3([0.36, 0.66, 0.94], [0.82, 0.36, 0.24], sunset);
        let skyHor = lerp3([0.74, 0.88, 0.98], [1.0, 0.58, 0.26], sunset);

        skyTop = lerp3(skyTop, [0.02, 0.04, 0.11], clamp(night * 1.15, 0, 1));
        skyMid = lerp3(skyMid, [0.04, 0.07, 0.18], clamp(night * 1.10, 0, 1));
        skyHor = lerp3(skyHor, [0.07, 0.11, 0.23], clamp(night * 1.05, 0, 1));

        // Mendung saat hujan
        skyTop = lerp3(skyTop, [0.12, 0.16, 0.22], rain * 0.55);
        skyMid = lerp3(skyMid, [0.18, 0.22, 0.29], rain * 0.55);
        skyHor = lerp3(skyHor, [0.22, 0.26, 0.33], rain * 0.55);

        const sunCol = lerp3(
            lerp3([1.0, 0.97, 0.90], [1.0, 0.58, 0.28], sunset),
            [0.36, 0.48, 0.78],
            night
        );
        const sunElev = lerp(0.55, 0.14, sunset);
        const sunDir = [0.36, night > 0.5 ? 0.38 : sunElev, 0.78];

        return {
            night, sunset, rain,
            skyTop, skyMid, skyHor,
            fogCol: lerp3(skyHor, skyMid, 0.22),
            fogDensity: 0.0052 + rain * 0.0045 + night * 0.0018,
            sunDir, sunCol
        };
    }

    /* ---------- Render Satu Kendaraan 3D + Roda Berputar ---------- */
    function drawVehicle3D(engine, lib, kind, pose, opts, glowsOut) {
        const M4 = BR.gl3d.M4;
        const m = lib.vehicles[kind];
        if (!m) return;

        const baseMat = M4.compose(
            [pose.x, pose.y || 0, pose.z],
            pose.yaw || 0, pose.pitch || 0, pose.roll || 0,
            pose.scale || [1, 1, 1]
        );

        const isMirror = pose.scale && pose.scale[1] < 0;
        const dark = opts.night || 0;
        const brake = !!opts.brake;
        const strobo = !!opts.strobo;
        const flash = Math.floor((opts.t || 0) * 12) % 2 === 0;
        const liv = opts.livery || 'garuda';

        if (kind === 'cone') {
            engine.drawMesh(m.base, baseMat, { roughness: 0.85 });
            engine.drawMesh(m.orange, baseMat, { roughness: 0.45 });
            engine.drawMesh(m.stripe, baseMat, { roughness: 0.25, emissive: dark > 0.2 ? 0.45 : 0.05 });
            return;
        }

        // Gambar roda 3D berputar
        if (m.wheelPos) {
            const spin = opts.spin || 0;
            const steer = opts.steerAng || 0;
            for (let i = 0; i < m.wheelPos.length; i++) {
                const wp = m.wheelPos[i];
                const isFront = i >= m.wheelPos.length - 2 && kind !== 'moto' ? true : (kind === 'moto' && i === 1);
                const wLocal = M4.compose(
                    wp,
                    isFront ? steer : 0,
                    spin,
                    0,
                    [m.wheelW, m.wheelR, m.wheelR]
                );
                const wMat = M4.mul(baseMat, wLocal);
                engine.drawMesh(lib.wheel.tread, wMat, { roughness: 0.88, metallic: 0.05 });
                engine.drawMesh(lib.wheel.cap, wMat, { tex: lib.tex.wheel, roughness: 0.25, metallic: 0.55 });
            }
        }

        const hb = opts.highBeam || 0;
        if (m.type === 'bus') {
            const sideT = m.isSDD ? lib.tex.sddSide[liv] : lib.tex.busSide[liv];
            const rearT = m.isSDD ? lib.tex.sddRear[liv] : lib.tex.busRear[liv];
            const frontT = m.isSDD ? lib.tex.sddFront[liv] : lib.tex.busFront[liv];

            engine.drawMesh(m.side, baseMat, { tex: sideT, metallic: 0.40, roughness: 0.18 });
            engine.drawMesh(m.rear, baseMat, { tex: rearT, metallic: 0.36, roughness: 0.20, emissive: dark > 0.25 ? 0.10 : 0.0 });
            engine.drawMesh(m.front, baseMat, { tex: frontT, metallic: 0.36, roughness: 0.16 });
            engine.drawMesh(m.roof, baseMat, { metallic: 0.22, roughness: 0.28 });
            engine.drawMesh(m.chrome, baseMat, { metallic: 0.85, roughness: 0.14 });
            engine.drawMesh(m.headLights, baseMat, { emissive: hb > 0.05 ? 3.8 : (dark > 0.12 || opts.garage ? 1.8 : 0.5), roughness: 0.1 });
            engine.drawMesh(m.tailLights, baseMat, {
                tint: brake ? [1.2, 0.12, 0.14, 1] : [0.95, 0.12, 0.14, 1],
                emissive: brake ? 2.4 : (dark > 0.12 || opts.garage ? 1.15 : 0.35),
                roughness: 0.1
            });
            if (strobo) {
                const sc = flash ? [0.0, 0.98, 0.86, 1] : [1.0, 0.18, 0.52, 1];
                engine.drawMesh(m.strobo, baseMat, { tint: sc, emissive: 2.3, roughness: 0.1 });
            }
            const blinkOn = opts.blink && Math.floor((opts.t || 0) * 3.4) % 2 === 0;
            const bL = opts.blink === -1 || opts.blink === 2;
            const bR = opts.blink === 1 || opts.blink === 2;
            if (blinkOn && bL && m.blinkL) engine.drawMesh(m.blinkL, baseMat, { emissive: 3.0, roughness: 0.1 });
            if (blinkOn && bR && m.blinkR) engine.drawMesh(m.blinkR, baseMat, { emissive: 3.0, roughness: 0.1 });

            if (glowsOut && !isMirror) {
                const hl = (m.isSDD ? 9.8 : 9.2) * 0.5;
                const hw = (m.isSDD ? 2.6 : 2.55) * 0.40;
                const tailAlpha = brake ? 0.82 : (dark > 0.15 || opts.garage ? 0.45 : 0.15);
                const tailSz = brake ? 1.55 : 0.95;
                const cy = Math.cos(pose.yaw || 0), sy = Math.sin(pose.yaw || 0);
                const toW = (lx, ly, lz) => [pose.x + lx * cy + lz * sy, (pose.y || 0) + ly, pose.z - lx * sy + lz * cy];
                if (blinkOn) {
                    if (bL) {
                        glowsOut.push({ pos: toW(-hw * 1.15, 0.78, -hl - 0.10), s: 1.25, col: [1.0, 0.68, 0.02, 0.88] });
                        glowsOut.push({ pos: toW(-hw * 1.15, 0.68, hl + 0.10), s: 1.25, col: [1.0, 0.68, 0.02, 0.88] });
                    }
                    if (bR) {
                        glowsOut.push({ pos: toW(hw * 1.15, 0.78, -hl - 0.10), s: 1.25, col: [1.0, 0.68, 0.02, 0.88] });
                        glowsOut.push({ pos: toW(hw * 1.15, 0.68, hl + 0.10), s: 1.25, col: [1.0, 0.68, 0.02, 0.88] });
                    }
                }
                if (opts.garage || dark > 0.12 || brake || hb > 0.05) {
                    if (opts.garage || dark > 0.12 || brake) {
                        glowsOut.push({ pos: toW(-hw, 1.0, -hl - 0.12), s: tailSz, col: [1.0, 0.14, 0.16, tailAlpha] });
                        glowsOut.push({ pos: toW(hw, 1.0, -hl - 0.12), s: tailSz, col: [1.0, 0.14, 0.16, tailAlpha] });
                    }
                    if (opts.garage || dark > 0.18 || hb > 0.05) {
                        const hs = hb > 0.05 ? 3.2 : 1.5;
                        const ha = hb > 0.05 ? 0.95 : 0.65;
                        const hc = hb > 0.05 ? [0.88, 0.97, 1.0, ha] : [1.0, 0.96, 0.82, ha];
                        glowsOut.push({ pos: toW(-hw * 0.85, 0.82, hl + 0.16), s: hs, col: hc });
                        glowsOut.push({ pos: toW(hw * 0.85, 0.82, hl + 0.16), s: hs, col: hc });
                    }
                    if (strobo) {
                        const sc = flash ? [0.0, 0.98, 0.86, 0.55] : [1.0, 0.18, 0.55, 0.55];
                        const stY = (m.isSDD ? 4.05 : 3.45) - 1.1;
                        glowsOut.push({ pos: toW(-0.45, stY, -hl - 0.08), s: 1.15, col: sc });
                        glowsOut.push({ pos: toW(0.45, stY, -hl - 0.08), s: 1.15, col: flash ? [1.0, 0.72, 0.05, 0.55] : [0.0, 0.95, 0.88, 0.55] });
                    }
                }
            }
        } else if (m.type === 'car') {
            const c = hexToVec3(opts.color || '#2563eb');
            const onc = !!opts.oncoming;
            const dim = !!opts.dimFlash;
            engine.drawMesh(m.body, baseMat, { tint: [c[0], c[1], c[2], 1], metallic: 0.48, roughness: 0.16 });
            engine.drawMesh(m.glass, baseMat, { metallic: 0.18, roughness: 0.04 });
            engine.drawMesh(m.trim, baseMat, { metallic: 0.35, roughness: 0.35 });
            engine.drawMesh(m.headLights, baseMat, { emissive: hb > 0.05 ? 3.8 : (dim ? 3.5 : (onc ? (dark > 0.12 ? 2.4 : 1.25) : (dark > 0.12 || opts.garage ? 1.6 : 0.4))) });
            engine.drawMesh(m.tailLights, baseMat, { emissive: brake ? 2.2 : (dark > 0.12 || opts.garage ? 1.05 : 0.35) });
            const blinkOn = opts.blink && Math.floor((opts.t || 0) * 3.4) % 2 === 0;
            const bL = opts.blink === -1 || opts.blink === 2;
            const bR = opts.blink === 1 || opts.blink === 2;
            if (blinkOn && bL && m.blinkL) engine.drawMesh(m.blinkL, baseMat, { emissive: 3.0 });
            if (blinkOn && bR && m.blinkR) engine.drawMesh(m.blinkR, baseMat, { emissive: 3.0 });

            if (glowsOut && !isMirror) {
                const hl = (opts.len || 4.6) * 0.5;
                const hw = (opts.w || 1.92) * 0.36;
                const cy = Math.cos(pose.yaw || 0), sy = Math.sin(pose.yaw || 0);
                const toW = (lx, ly, lz) => [pose.x + lx * cy + lz * sy, (pose.y || 0) + ly, pose.z - lx * sy + lz * cy];
                if (blinkOn) {
                    if (bL) {
                        glowsOut.push({ pos: toW(-hw * 1.25, 0.65, -hl - 0.10), s: 0.95, col: [1.0, 0.68, 0.02, 0.85] });
                        glowsOut.push({ pos: toW(-hw * 1.25, 0.62, hl + 0.10), s: 0.95, col: [1.0, 0.68, 0.02, 0.85] });
                    }
                    if (bR) {
                        glowsOut.push({ pos: toW(hw * 1.25, 0.65, -hl - 0.10), s: 0.95, col: [1.0, 0.68, 0.02, 0.85] });
                        glowsOut.push({ pos: toW(hw * 1.25, 0.62, hl + 0.10), s: 0.95, col: [1.0, 0.68, 0.02, 0.85] });
                    }
                }
                if (onc) {
                    const hs = dim ? 2.45 : (dark > 0.15 ? 1.65 : 1.05);
                    const ha = dim ? 0.95 : (dark > 0.15 ? 0.72 : 0.40);
                    const hc = dim ? [0.92, 0.98, 1.0, ha] : [1.0, 0.96, 0.84, ha];
                    glowsOut.push({ pos: toW(-hw, 0.68, hl + 0.12), s: hs, col: hc });
                    glowsOut.push({ pos: toW(hw, 0.68, hl + 0.12), s: hs, col: hc });
                } else if (dark > 0.12 || brake || opts.garage || hb > 0.05) {
                    if (dark > 0.12 || brake || opts.garage) {
                        const a = brake ? 0.72 : 0.36;
                        glowsOut.push({ pos: toW(-hw, 0.74, -hl - 0.10), s: brake ? 1.1 : 0.75, col: [1.0, 0.12, 0.14, a] });
                        glowsOut.push({ pos: toW(hw, 0.74, -hl - 0.10), s: brake ? 1.1 : 0.75, col: [1.0, 0.12, 0.14, a] });
                    }
                    if (opts.garage || hb > 0.05) {
                        const hs = hb > 0.05 ? 2.8 : 1.2;
                        const hc = hb > 0.05 ? [0.88, 0.97, 1.0, 0.92] : [1.0, 0.96, 0.84, 0.58];
                        glowsOut.push({ pos: toW(-hw, 0.65, hl + 0.14), s: hs, col: hc });
                        glowsOut.push({ pos: toW(hw, 0.65, hl + 0.14), s: hs, col: hc });
                    }
                }
            }
        } else if (m.type === 'truck') {
            const c = hexToVec3(opts.color || '#d35400');
            const onc = !!opts.oncoming;
            const dim = !!opts.dimFlash;
            engine.drawMesh(m.cab, baseMat, { tint: [c[0], c[1], c[2], 1], metallic: 0.30, roughness: 0.28 });
            engine.drawMesh(m.glass, baseMat, { metallic: 0.15, roughness: 0.06 });
            engine.drawMesh(m.cargo, baseMat, { tex: lib.tex.truckBox[opts.color] || lib.tex.truckBox['#d35400'], metallic: 0.22, roughness: 0.42 });
            engine.drawMesh(m.trim, baseMat, { metallic: 0.5, roughness: 0.4 });
            engine.drawMesh(m.headLights, baseMat, { emissive: dim ? 3.5 : (onc ? (dark > 0.12 ? 2.4 : 1.35) : (dark > 0.12 ? 1.5 : 0.3)) });
            engine.drawMesh(m.tailLights, baseMat, { emissive: dark > 0.12 ? 1.2 : 0.4 });
            if (glowsOut && !isMirror) {
                if (onc) {
                    const hs = dim ? 2.75 : (dark > 0.15 ? 1.85 : 1.15);
                    const ha = dim ? 0.96 : (dark > 0.15 ? 0.76 : 0.44);
                    glowsOut.push({ pos: [pose.x - 0.86, 0.68, pose.z - 4.72], s: hs, col: [1.0, 0.95, 0.80, ha] });
                    glowsOut.push({ pos: [pose.x + 0.86, 0.68, pose.z - 4.72], s: hs, col: [1.0, 0.95, 0.80, ha] });
                } else if (dark > 0.15) {
                    glowsOut.push({ pos: [pose.x - 0.9, 0.56, pose.z - 4.75], s: 0.85, col: [1.0, 0.15, 0.15, 0.42] });
                    glowsOut.push({ pos: [pose.x + 0.9, 0.56, pose.z - 4.75], s: 0.85, col: [1.0, 0.15, 0.15, 0.42] });
                }
            }
        } else if (m.type === 'ambulance') {
            const onc = !!opts.oncoming;
            const rotFlip = Math.floor((opts.t || 0) * 11) % 2 === 0;
            engine.drawMesh(m.side, baseMat, { tex: lib.tex.ambSide, metallic: 0.32, roughness: 0.20 });
            engine.drawMesh(m.rear, baseMat, { tex: lib.tex.ambRear, metallic: 0.30, roughness: 0.22 });
            engine.drawMesh(m.front, baseMat, { tex: lib.tex.ambFront, metallic: 0.32, roughness: 0.20 });
            engine.drawMesh(m.roof, baseMat, { metallic: 0.2, roughness: 0.3 });
            engine.drawMesh(m.headLights, baseMat, { emissive: 3.2 });
            engine.drawMesh(m.tailLights, baseMat, { emissive: brake ? 2.2 : 1.15 });
            engine.drawMesh(m.rotRed, baseMat, { emissive: rotFlip ? 3.5 : 0.3 });
            engine.drawMesh(m.rotBlue, baseMat, { emissive: rotFlip ? 0.3 : 3.5 });
            if (glowsOut && !isMirror) {
                const cy = Math.cos(pose.yaw || 0), sy = Math.sin(pose.yaw || 0);
                const toW = (lx, ly, lz) => [pose.x + lx * cy + lz * sy, (pose.y || 0) + ly, pose.z - lx * sy + lz * cy];
                glowsOut.push({ pos: toW(-0.45, 2.55, 1.45), s: rotFlip ? 2.6 : 1.0, col: [1.0, 0.12, 0.18, rotFlip ? 0.92 : 0.25] });
                glowsOut.push({ pos: toW(0.45, 2.55, 1.45), s: rotFlip ? 1.0 : 2.6, col: [0.12, 0.56, 1.0, rotFlip ? 0.25 : 0.92] });
                glowsOut.push({ pos: toW(-0.72, 0.76, 2.80), s: onc ? 2.1 : 1.2, col: [0.95, 0.98, 1.0, onc ? 0.85 : 0.55] });
                glowsOut.push({ pos: toW(0.72, 0.76, 2.80), s: onc ? 2.1 : 1.2, col: [0.95, 0.98, 1.0, onc ? 0.85 : 0.55] });
            }
        } else if (m.type === 'moto') {
            const c = hexToVec3(opts.color || '#2a9d8f');
            const onc = !!opts.oncoming;
            engine.drawMesh(m.body, baseMat, { metallic: 0.4, roughness: 0.3 });
            engine.drawMesh(m.rider, baseMat, { tint: [c[0], c[1], c[2], 1], roughness: 0.65 });
            engine.drawMesh(m.helm, baseMat, { metallic: 0.35, roughness: 0.15 });
            if (m.headLights) engine.drawMesh(m.headLights, baseMat, { emissive: onc ? 2.2 : 0.5 });
            engine.drawMesh(m.tailLights, baseMat, { emissive: 1.2 });
            if (glowsOut && !isMirror) {
                if (onc) {
                    glowsOut.push({ pos: [pose.x, 0.80, pose.z - 0.82], s: dark > 0.15 ? 1.25 : 0.8, col: [1.0, 0.96, 0.85, dark > 0.15 ? 0.72 : 0.4] });
                } else if (dark > 0.15) {
                    glowsOut.push({ pos: [pose.x, 0.72, pose.z - 0.9], s: 0.55, col: [1.0, 0.14, 0.14, 0.45] });
                }
            }
        }
    }

    /* ---------- Render Showroom Garasi 3D (dengan Refleksi Lantai Realistis) ---------- */
    function renderGarageGL(engine, lib, g, glW, glH) {
        const gl = engine.gl;
        const M4 = BR.gl3d.M4;
        const aspect = glW / Math.max(1, glH);
        const isPort = glH > glW;
        const v = g.v;
        const isBus = v.kind === 'bus' || v.kind === 'sdd';

        const fov = (isPort ? 48 : 42) * Math.PI / 180;
        const dist = isBus ? (isPort ? 14.5 : 12.2) : (isPort ? 9.8 : 7.8);
        const eyeY = isBus ? (isPort ? 3.2 : 2.9) : (isPort ? 2.1 : 1.85);
        // Sedikit geser target ke bawah agar bus tampil pas di area terbuka tengah menu!
        const targetY = isBus ? (isPort ? 0.95 : 1.05) : (isPort ? 0.55 : 0.62);

        const camPos = [0, eyeY, -dist];
        const view = M4.lookAt(camPos, [0, targetY, 0], [0, 1, 0]);
        const proj = M4.perspective(fov, aspect, 0.3, 120);

        const flash = Math.floor(g.t * 12) % 2 === 0;
        const scene = {
            proj, view, fov, aspect, camPos,
            bend: [0, 0, 0],
            sunDir: [0.45, 0.82, -0.55],
            sunCol: [1.0, 0.96, 0.90],
            skyTop: [0.06, 0.10, 0.22],
            skyMid: [0.12, 0.18, 0.34],
            skyHor: [0.22, 0.28, 0.42],
            fogCol: [0.06, 0.09, 0.16],
            fogDensity: 0.016,
            night: 0.28,
            rain: 0,
            sunset: 0.15,
            meters: 0,
            time: g.t,
            playerPos: [0, 0, 0],
            stroboCol: g.stroboOn ? (flash ? [0, 0.9, 0.8] : [0.95, 0.2, 0.5]) : [0, 0, 0]
        };

        gl.viewport(0, 0, glW, glH);
        gl.clearColor(0.05, 0.08, 0.15, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        engine.drawSky(scene);
        engine.useMain(scene);

        const idM = M4.identity();
        // Dinding & lampu studio garasi
        engine.drawMesh(lib.garage.walls, idM, { roughness: 0.72, metallic: 0.15 });
        engine.drawMesh(lib.garage.studioLights, idM, { emissive: 2.2, roughness: 0.1 });

        const yaw = g.garageYaw !== undefined ? g.garageYaw : (-2.35 + g.t * 0.4);
        const vOpts = { color: v.color, livery: g.livery, t: g.t, night: 0.32, strobo: g.stroboOn, garage: true, w: v.w, len: v.len };

        // PASS 1: Refleksi cermin kendaraan di bawah lantai epoxy (y = -scaleY)
        gl.frontFace(gl.CW);
        drawVehicle3D(engine, lib, v.kind, { x: 0, y: 0, z: 0, yaw, scale: [1, -1, 1] }, vOpts, null);
        gl.frontFace(gl.CCW);

        // PASS 2: Lantai Epoxy Semi-Transparan + Cincin Turntable Neon
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        engine.drawMesh(lib.garage.floor, idM, { tex: lib.tex.garageFloor, metallic: 0.35, roughness: 0.18, surfType: 2.0 });
        engine.drawMesh(lib.garage.ring, idM, { emissive: 1.85, roughness: 0.1 });
        gl.disable(gl.BLEND);

        // PASS 3: Kendaraan Hero Asli di atas Turntable + Bloom Lampu
        const glows = [];
        drawVehicle3D(engine, lib, v.kind, { x: 0, y: 0.02, z: 0, yaw, scale: [1, 1, 1] }, vOpts, glows);

        if (glows.length) {
            engine.beginSprites(scene, true);
            for (const glw of glows) engine.drawSprite(glw.pos, glw.s, glw.s, glw.col, lib.tex.glow);
            engine.endSprites();
        }
        return scene;
    }

    /* ---------- Render Thumbnail 3D Nyata untuk 4 Kartu Garasi ---------- */
    function renderCardSnapshot(engine, lib, vKey, liveryId, targetCanvas) {
        const gl = engine.gl;
        const M4 = BR.gl3d.M4;
        const v = BR.textures3d.VEHICLES[vKey];
        const isBus = v.kind === 'bus' || v.kind === 'sdd';
        const tw = targetCanvas.width, th = targetCanvas.height;
        const rw = Math.min(tw, gl.canvas.width || tw);
        const rh = Math.min(th, gl.canvas.height || th);

        gl.viewport(0, 0, rw, rh);
        gl.clearColor(0.06, 0.10, 0.20, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        const dist = isBus ? 11.4 : 6.8;
        const camPos = [0, isBus ? 2.6 : 1.75, -dist];
        const view = M4.lookAt(camPos, [0, isBus ? 1.45 : 0.78, 0], [0, 1, 0]);
        const fov = 40 * Math.PI / 180;
        const proj = M4.perspective(fov, rw / Math.max(1, rh), 0.2, 60);

        const scene = {
            proj, view, fov, aspect: rw / Math.max(1, rh), camPos,
            bend: [0, 0, 0],
            sunDir: [0.55, 0.80, -0.60],
            sunCol: [1.0, 0.96, 0.90],
            skyTop: [0.09, 0.16, 0.34],
            skyMid: [0.16, 0.26, 0.46],
            skyHor: [0.24, 0.32, 0.48],
            fogCol: [0.08, 0.12, 0.22],
            fogDensity: 0.0,
            night: 0.18, rain: 0, sunset: 0.1, meters: 0, time: 0.5,
            playerPos: [0, 0, 0], stroboCol: [0, 0, 0]
        };

        engine.drawSky(scene);
        engine.useMain(scene);
        drawVehicle3D(engine, lib, v.kind, { x: 0, y: 0, z: 0, yaw: -2.42 }, {
            color: v.color, livery: liveryId, t: 0.5, night: 0.2, strobo: isBus, garage: true, w: v.w, len: v.len
        }, null);

        const c2 = targetCanvas.getContext('2d');
        c2.clearRect(0, 0, tw, th);
        const srcH = gl.canvas.height || rh;
        c2.drawImage(gl.canvas, 0, srcH - rh, rw, rh, 0, 0, tw, th);
    }

    /* ---------- Render Dunia Jalan Tol 3D Aktif ---------- */
    function renderHighwayGL(engine, lib, g, glW, glH) {
        const gl = engine.gl;
        const M4 = BR.gl3d.M4;
        const aspect = glW / Math.max(1, glH);
        const isPort = glH > glW;
        const p = g.p, v = g.v;
        const isBus = v.kind === 'bus' || v.kind === 'sdd';
        const mode = g.camMode || 'chase';

        // Kelengkungan & perbukitan jalan tol halus di GPU Vertex Shader
        const bendX = Math.sin(g.meters * 0.0042) * 0.00115 + Math.sin(g.meters * 0.0095) * 0.00045;
        const bendY = Math.sin(g.meters * 0.0072) * 0.00038;
        const bend = [bendX, 0, bendY];

        // Kamera dinamis (FOV melebar halus saat Nitro!)
        let camPos, target, fovDeg, upVec = [0, 1, 0];
        if (mode === 'cabin') {
            // POV SUPIR DI KABIN (Setir Kanan khas Bus Indonesia / BUSSID!)
            const steerNorm = clamp(p.vx / v.steer, -1, 1);
            const suspBob = Math.sin(g.meters * 0.55) * (isBus ? 0.032 : 0.015) * clamp(p.speed / 14, 0, 1);
            camPos = [
                p.x + (isBus ? 0.46 : 0.26),
                (isBus ? 2.48 : 1.28) + suspBob,
                p.z + v.len * 0.36
            ];
            target = [
                camPos[0] + steerNorm * 1.3 + bendX * 920,
                camPos[1] - 0.58 - (g.pitch || 0) * 5.0 + bendY * 920,
                p.z + 34
            ];
            const rollCam = -steerNorm * 0.028;
            upVec = [Math.sin(rollCam), Math.cos(rollCam), 0];
            fovDeg = isPort ? 66 : 58;
        } else if (mode === 'high') {
            camPos = [p.x * 0.58, isBus ? 9.6 : 7.8, isPort ? -18.8 : -15.6];
            target = [p.x * 0.42 + bendX * 700, 1.2, 24];
            fovDeg = isPort ? 58 : 50;
        } else {
            // POV Belakang (Chase) ditinggikan agar pandangan jalan di depan atap bus sangat lega & jelas!
            const isSDD = v.kind === 'sdd';
            const chaseY = isSDD ? (isPort ? 8.1 : 7.0) : (isBus ? (isPort ? 7.3 : 6.25) : (isPort ? 5.3 : 4.45));
            const chaseZ = isPort ? -17.4 : (isBus ? -14.2 : -10.8);
            camPos = [p.x * 0.72, chaseY, chaseZ];
            target = [p.x * 0.54 + bendX * 720, isBus ? 1.65 : 1.15, 24];
            fovDeg = isPort ? 58 : 52;
        }
        if (g.nitroOn) fovDeg += 6.5;

        // Efek getar tabrakan pada kamera 3D
        if (g.shake > 0) {
            camPos[0] += (Math.random() - 0.5) * g.shake * 0.03;
            camPos[1] += (Math.random() - 0.5) * g.shake * 0.03;
        }

        const fov = fovDeg * Math.PI / 180;
        const view = M4.lookAt(camPos, target, upVec);
        const proj = M4.perspective(fov, aspect, 0.4, 340);
        const vp = M4.mul(proj, view.mat);

        const atm = computeAtmosphere(g);
        const flash = Math.floor(g.t * 14) % 2 === 0;
        const stroboCol = g.stroboOn ? (flash ? [0.0, 0.95, 0.85] : [1.0, 0.15, 0.48]) : [0, 0, 0];

        const scene = {
            proj, view, vp, fov, aspect, camPos, bend,
            sunDir: atm.sunDir, sunCol: atm.sunCol,
            skyTop: atm.skyTop, skyMid: atm.skyMid, skyHor: atm.skyHor,
            fogCol: atm.fogCol, fogDensity: atm.fogDensity,
            night: atm.night, rain: atm.rain, sunset: atm.sunset,
            meters: g.meters, time: g.t, highBeam: g.highBeam || 0,
            playerPos: [p.x, g.braking ? 1.0 : 0.0, p.z + v.len * 0.48],
            stroboCol
        };

        gl.viewport(0, 0, glW, glH);
        gl.clearColor(atm.fogCol[0], atm.fogCol[1], atm.fogCol[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // 1. Langit Atmosferik, Matahari/Bulan, Awan & Bintang
        engine.drawSky(scene);

        // 2. Dunia 3D (Jalan Tol, Bahu, Kerb, Rumput, Guardrail & Pegunungan)
        engine.useMain(scene);
        const idM = M4.identity();

        // Gunung Berapi jauh (sedikit mengikuti pan belokan)
        const mntMat = M4.compose([-bendX * 26000, 0, 0], 0, 0, 0, [1, 1, 1]);
        engine.drawMesh(lib.props.mountain, mntMat, { roughness: 0.92, metallic: 0 });

        engine.drawMesh(lib.ribbons.road, idM, { tex: lib.tex.road, roughness: 0.72, metallic: 0.05, surfType: 1.0, uvOff: [0, g.meters / 28] });
        engine.drawMesh(lib.ribbons.kerb, idM, { tex: lib.tex.kerb, roughness: 0.65, surfType: 1.0, uvOff: [0, g.meters / 7] });
        engine.drawMesh(lib.ribbons.shoulder, idM, { roughness: 0.85, surfType: 1.0, uvOff: [0, g.meters / 28] });
        engine.drawMesh(lib.ribbons.grass, idM, { tex: lib.tex.grass, roughness: 0.94, surfType: 0.0, uvOff: [0, g.meters / 26] });
        engine.drawMesh(lib.ribbons.rail, idM, { metallic: 0.68, roughness: 0.30, noCull: true });

        const glows = [];

        // 3. Properti Pinggir Tol 3D
        for (const s of g.scenery) {
            if (s.z < -20 || s.z > DRAW_DIST) continue;
            if (s.type === 'palm') {
                const m = M4.compose([s.x, 0, s.z], s.rot || 0, 0, 0, [s.sc || 1, s.sc || 1, s.sc || 1]);
                engine.drawMesh(lib.props.palmTrunk, m, { roughness: 0.88 });
                engine.drawMesh(lib.props.palmLeaf, m, { roughness: 0.65, noCull: true });
            } else if (s.type === 'tree') {
                const m = M4.compose([s.x, 0, s.z], s.rot || 0, 0, 0, [s.sc || 1, s.sc || 1, s.sc || 1]);
                engine.drawMesh(lib.props.treeTrunk, m, { roughness: 0.9 });
                engine.drawMesh(lib.props.treeCrown, m, { roughness: 0.82 });
            } else if (s.type === 'lamp') {
                const yaw = s.side > 0 ? Math.PI : 0;
                const m = M4.compose([s.x, 0, s.z], yaw, 0, 0, [1, 1, 1]);
                engine.drawMesh(lib.props.lampPole, m, { metallic: 0.65, roughness: 0.32 });
                engine.drawMesh(lib.props.lampBulb, m, { emissive: atm.night > 0.15 ? 2.2 : 0.25 });
                if (atm.night > 0.15) {
                    const bx = s.x + (s.side > 0 ? -2.2 : 2.2);
                    glows.push({ pos: [bx, 6.42, s.z], s: 2.3, col: [1.0, 0.86, 0.52, clamp(atm.night * 0.72, 0, 0.68)] });
                }
            } else if (s.type === 'gantry') {
                const m = M4.compose([0, 0, s.z], 0, 0, 0, [1, 1, 1]);
                const pair = lib.tex.tollSigns[(s.signIdx || 0) % lib.tex.tollSigns.length];
                engine.drawMesh(lib.props.gantrySteel, m, { metallic: 0.55, roughness: 0.35 });
                engine.drawMesh(lib.props.gantrySignL, m, { tex: pair[0], roughness: 0.35, emissive: atm.night > 0.2 ? 0.55 : 0.08 });
                engine.drawMesh(lib.props.gantrySignR, m, { tex: pair[1], roughness: 0.35, emissive: atm.night > 0.2 ? 0.55 : 0.08 });
            }
        }

        // 4. Pickups 3D Berputar
        for (const k of g.pickups) {
            if (k.z < -8 || k.z > DRAW_DIST) continue;
            const bob = 0.65 + Math.sin(g.t * 4.2 + k.ph) * 0.15;
            const rot = g.t * 2.8 + k.ph;
            if (k.type === 'coin') {
                const m = M4.compose([k.x, bob + 0.3, k.z], rot, Math.PI * 0.5, 0, [1, 1, 1]);
                engine.drawMesh(lib.props.coin, m, { metallic: 0.85, roughness: 0.15, emissive: 0.35 });
                glows.push({ pos: [k.x, bob + 0.3, k.z], s: 1.1, col: [1.0, 0.85, 0.25, 0.32] });
            } else if (k.type === 'fuel') {
                const m = M4.compose([k.x, bob, k.z], rot, 0, 0, [1.2, 1.2, 1.2]);
                engine.drawMesh(lib.props.fuel, m, { metallic: 0.25, roughness: 0.28, emissive: 0.45 });
                glows.push({ pos: [k.x, bob + 0.45, k.z], s: 1.9, col: [0.30, 0.95, 0.52, 0.42] });
            } else if (k.type === 'nitro') {
                const m = M4.compose([k.x, bob, k.z], rot, 0.25, 0, [1.2, 1.2, 1.2]);
                engine.drawMesh(lib.props.nitro, m, { metallic: 0.5, roughness: 0.18, emissive: 0.95 });
                glows.push({ pos: [k.x, bob + 0.45, k.z], s: 2.0, col: [0.05, 0.92, 1.0, 0.52] });
            } else {
                const m = M4.compose([k.x, bob, k.z], rot, 0, 0, [1.25, 1.25, 1.25]);
                engine.drawMesh(lib.props.heart, m, { metallic: 0.35, roughness: 0.2, emissive: 0.75 });
                glows.push({ pos: [k.x, bob + 0.45, k.z], s: 1.9, col: [1.0, 0.35, 0.62, 0.48] });
            }
        }

        // 4b. Kerucut penutup lajur 0 & 3 (jalan Jonggol-Sentul menyempit: 1 kiri + 1 kanan lawan arah)
        if (g.zoneA != null) {
            const zA = g.zoneA - g.meters;
            const zB = g.zoneB != null ? g.zoneB - g.meters : 1e9;
            const stepC = 7;
            const startZ = Math.max(zA, -12);
            const endZ = Math.min(zB, DRAW_DIST - 6);
            const coneOpt = { color: '#f97316', t: g.t, night: atm.night, w: 1.05, len: 1.05 };
            const putCone = (cx, cz) => drawVehicle3D(engine, lib, 'cone', { x: cx, y: 0, z: cz, yaw: 0, roll: 0, pitch: 0 }, coneOpt, glows);
            const firstZ = Math.ceil((g.meters + startZ) / stepC) * stepC - g.meters;
            for (let cz = firstZ; cz <= endZ; cz += stepC) {
                putCone(-LANE_W, cz);
                putCone(LANE_W, cz);
            }
            // Taper miring di awal & akhir zona
            for (const [edgeZ, dirT] of [[zA, -1], [zB, 1]]) {
                if (edgeZ > DRAW_DIST - 6) continue;
                for (let i = 0; i < 5; i++) {
                    const tz = edgeZ + dirT * (4 - i) * 3.2;
                    if (tz < -12 || tz > DRAW_DIST - 6) continue;
                    const txL = LANE_W + (4 - i) / 4 * (ROAD_HALF - LANE_W - 0.9);
                    const txR = LANE_W - (4 - i) / 4 * (LANE_W - 0.9);
                    putCone(-txL, tz);
                    putCone(txR, tz);
                }
            }
        }

        // 5. Lalu Lintas 3D (2 lajur kiri searah, 2 lajur kanan lawan arah yaw=PI)
        for (const t of g.traffic) {
            if (t.z < -26 || t.z > DRAW_DIST) continue;
            const onc = t.dir === -1;
            let swYaw = t.sw && t.sw.warn <= 0 ? t.sw.dir * 0.08 : 0;
            if (t.yieldMove) swYaw = Math.sign(t.yieldMove.toX - t.yieldMove.fromX) * 0.12;
            const stopPitch = (t.yieldStop || 0) > 0 && Math.abs(t.s) > 0.5 ? 0.045 : 0;
            drawVehicle3D(engine, lib, t.kind, {
                x: t.dx, y: 0, z: t.z,
                yaw: onc ? (Math.PI - swYaw) : swYaw,
                roll: onc ? swYaw * 0.22 : -swYaw * 0.22,
                pitch: stopPitch
            }, {
                color: t.color, t: g.t, night: atm.night, brake: t.brake,
                oncoming: onc, dimFlash: !!t.dimFlash, blink: t.blink || 0,
                spin: Math.abs(t.s) < 0.3 ? 0 : g.t * 15, w: t.w, len: t.len
            }, glows);
        }

        // 6. Kendaraan Pemain 3D (kecuali saat Kamera Kabin)
        if (mode !== 'cabin') {
            const blinkHide = g.inv > 0 && Math.floor(g.inv * 14) % 2 === 0;
            if (!blinkHide) {
                const steerNorm = clamp(p.vx / v.steer, -1, 1);
                drawVehicle3D(engine, lib, v.kind, {
                    x: p.x, y: 0, z: p.z,
                    yaw: steerNorm * 0.085,
                    roll: -steerNorm * 0.042,
                    pitch: g.pitch || 0
                }, {
                    color: v.color, livery: g.livery, t: g.t, night: atm.night,
                    strobo: g.stroboOn, brake: g.braking, highBeam: g.highBeam || 0,
                    blink: g.hazardOn ? 2 : (g.turnSig || 0),
                    steerAng: steerNorm * 0.30, spin: g.meters * 2.2,
                    w: v.w, len: v.len
                }, glows);
            }
        }

        // 7. Bloom Lampu & Partikel Api Nitro (Additive Sprites)
        if (glows.length || g.parts.length) {
            engine.beginSprites(scene, true);
            for (const glw of glows) engine.drawSprite(glw.pos, glw.s, glw.s, glw.col, lib.tex.glow);
            for (const q of g.parts) {
                if (!q.glow) continue;
                const a = clamp(q.life / q.max, 0, 1);
                const r = (q.size + q.grow * (1 - a)) * 0.45;
                engine.drawSprite([q.x, q.y, q.z], r, r, [q.rgb[0], q.rgb[1], q.rgb[2], a * 0.9], lib.tex.glow);
            }
            // Asap knalpot & cipratan air ban (Alpha Blend Sprites)
            engine.beginSprites(scene, false);
            for (const q of g.parts) {
                if (q.glow) continue;
                const a = clamp(q.life / q.max, 0, 1);
                const r = (q.size + q.grow * (1 - a)) * 0.55;
                engine.drawSprite([q.x, q.y, q.z], r, r, [q.rgb[0], q.rgb[1], q.rgb[2], a * 0.42], lib.tex.smoke);
            }
            engine.endSprites();
        }

        return scene;
    }

    function gearLabel(kmh, v) {
        if (kmh < 2) return 'N';
        if (v && v.topKmh >= 300) {
            return kmh < 55 ? '1' : kmh < 105 ? '2' : kmh < 155 ? '3' : kmh < 210 ? '4' : kmh < 260 ? '5' : kmh < 305 ? '6' : '7';
        }
        return kmh < 32 ? '1' : kmh < 58 ? '2' : kmh < 88 ? '3' : kmh < 120 ? '4' : kmh < 155 ? '5' : '6';
    }

    /* ---------- Overlay Kabin Sopir Realistis Ala BUSSID (Setir Kanan) ---------- */
    function drawCabinOverlay(ctx, g, view) {
        const W = view.W, H = view.H;
        const isPort = H > W;
        const steer = clamp(g.p.vx / g.v.steer, -1, 1);
        const isBus = g.vk === 'bus' || g.vk === 'sdd';
        const liv = BR.textures3d.LIVERIES[g.livery || 'garuda'] || BR.textures3d.LIVERIES.garuda;
        const kmh = Math.round(g.p.speed * 3.6);
        const gear = gearLabel(kmh, g.v);
        const vibY = Math.sin(g.meters * 0.65) * 1.4 * clamp(g.p.speed / 18, 0, 1);
        const flashSt = Math.floor(g.t * 12) % 2 === 0;

        // Deteksi kendaraan di titik buta & pantauan kaca spion belakang saat ada yang mau menyalip
        let blindL = false, blindR = false;
        const mirrorL = [], mirrorR = [];
        for (const t of g.traffic) {
            if (Math.abs(t.z - g.p.z) < 9.0 && Math.abs(t.dx - g.p.x) < 4.8) {
                if (t.dx < g.p.x) blindL = true;
                else blindR = true;
            }
            if (t.dir === 1 && t.z < g.p.z + 1 && t.z > -32 && Math.abs(t.dx - g.p.x) < 6.4) {
                const depth = clamp(-t.z / 32, 0.05, 0.95);
                if (t.dx < g.p.x) mirrorL.push({ depth, kind: t.kind });
                else mirrorR.push({ depth, kind: t.kind });
            }
        }

        ctx.save();
        ctx.translate(0, vibY);

        // 1. Pendar kaca & refleksi strobo lembut di bagian atas kaca depan
        const tintG = ctx.createLinearGradient(0, 0, 0, H * 0.24);
        tintG.addColorStop(0, 'rgba(6,16,36,0.42)');
        tintG.addColorStop(1, 'rgba(6,16,36,0)');
        ctx.fillStyle = tintG;
        ctx.fillRect(0, 0, W, H * 0.24);

        if (g.stroboOn && g.dark > 0.12) {
            const stG = ctx.createLinearGradient(0, 0, W, 0);
            stG.addColorStop(0, flashSt ? 'rgba(0,245,212,0.16)' : 'rgba(255,42,133,0.16)');
            stG.addColorStop(0.5, 'rgba(255,183,3,0.08)');
            stG.addColorStop(1, flashSt ? 'rgba(255,42,133,0.16)' : 'rgba(0,245,212,0.16)');
            ctx.fillStyle = stG;
            ctx.fillRect(0, H * 0.08, W, H * 0.06);
        }

        // 2. Spion Tanduk Luar Kiri & Kanan (khas Jetbus 3+ SHD!)
        const drawSideMirror = (isLeft) => {
            const mw = isPort ? 44 : 56, mh = isPort ? 76 : 92;
            const mx = isLeft ? 8 : W - mw - 8;
            const my = H * 0.34;
            // Tangkai spion
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(isLeft ? 0 : W, my + mh * 0.35);
            ctx.lineTo(isLeft ? mx + 6 : mx + mw - 6, my + mh * 0.35);
            ctx.stroke();
            // Rumah spion
            ctx.fillStyle = '#0f172a';
            rr(ctx, mx - 3, my - 3, mw + 6, mh + 6, 10); ctx.fill();
            ctx.strokeStyle = (isLeft ? blindL : blindR) ? '#ef4444' : '#475569';
            ctx.lineWidth = (isLeft ? blindL : blindR) ? 2.5 : 1.5;
            ctx.stroke();
            // Refleksi cermin jalan belakang
            const mg = ctx.createLinearGradient(0, my, 0, my + mh);
            mg.addColorStop(0, g.dark > 0.45 ? '#0b1530' : '#4f86c6');
            mg.addColorStop(0.45, g.dark > 0.45 ? '#162447' : '#8cb8e8');
            mg.addColorStop(0.48, '#282d38');
            mg.addColorStop(1, '#161a22');
            ctx.fillStyle = mg;
            rr(ctx, mx, my, mw, mh, 7); ctx.fill();
            // Garis aspal di cermin
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(mx + mw * 0.5, my + mh * 0.5);
            ctx.lineTo(mx + (isLeft ? mw * 0.15 : mw * 0.85), my + mh - 3);
            ctx.stroke();
            // Pantulan lampu kendaraan belakang yang mendekat untuk menyalip
            const mList = isLeft ? mirrorL : mirrorR;
            for (const mc of mList) {
                const cy = my + mh * (0.50 + (1 - mc.depth) * 0.42);
                const cx = mx + mw * (isLeft ? 0.42 : 0.58);
                const r = 1.5 + (1 - mc.depth) * 3.2;
                ctx.fillStyle = mc.kind === 'ambulance' ? '#38bdf8' : '#fef08a';
                ctx.beginPath();
                ctx.arc(cx - r * 0.9, cy, r * 0.55, 0, TAU);
                ctx.arc(cx + r * 0.9, cy, r * 0.55, 0, TAU);
                ctx.fill();
            }
            // Lampu indikator blind-spot di kaca spion
            if (isLeft ? blindL : blindR) {
                ctx.fillStyle = flashSt ? '#ff3b4e' : '#fbbf24';
                ctx.beginPath();
                ctx.arc(mx + mw * 0.5, my + 14, 6, 0, TAU);
                ctx.fill();
            }
        };
        if (isBus) {
            drawSideMirror(true);
            drawSideMirror(false);
        }

        // 3. Wiper Ganda Pantograf + Butiran Hujan saat Hujan
        if (g.rain > 0.06) {
            const wAng = -0.42 + Math.sin(g.t * 5.4) * 0.72;
            ctx.strokeStyle = '#0f141e';
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            for (const wx of [W * 0.30, W * 0.68]) {
                ctx.save();
                ctx.translate(wx, H * 0.76);
                ctx.rotate(wAng);
                ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -H * 0.45); ctx.stroke();
                ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(4, -14); ctx.lineTo(4, -H * 0.43); ctx.stroke();
                ctx.restore();
            }
        }

        // 4. Konsol Atap & Sun Visor (tengah bersih untuk pill koin/jarak)
        const visorH = Math.max(50, H * 0.095);
        const vg = ctx.createLinearGradient(0, 0, 0, visorH);
        vg.addColorStop(0, '#050811');
        vg.addColorStop(0.75, '#111829');
        vg.addColorStop(1, '#1e293b');
        ctx.fillStyle = vg;
        ctx.fillRect(0, -6, W, visorH + 6);
        ctx.fillStyle = liv.pri;
        ctx.fillRect(0, visorH - 3, W, 3);

        // 5. Pilar-A Kiri & Kanan + Pegangan Tangan Krom
        const pilW = isPort ? W * 0.06 : W * 0.052;
        const pLg = ctx.createLinearGradient(0, 0, pilW, 0);
        pLg.addColorStop(0, '#090d16'); pLg.addColorStop(1, '#1c2436');
        ctx.fillStyle = pLg;
        ctx.beginPath();
        ctx.moveTo(0, visorH); ctx.lineTo(pilW * 1.15, visorH);
        ctx.lineTo(pilW * 0.55, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

        const pRg = ctx.createLinearGradient(W - pilW, 0, W, 0);
        pRg.addColorStop(0, '#1c2436'); pRg.addColorStop(1, '#090d16');
        ctx.fillStyle = pRg;
        ctx.beginPath();
        ctx.moveTo(W, visorH); ctx.lineTo(W - pilW * 1.15, visorH);
        ctx.lineTo(W - pilW * 0.55, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();

        // Pegangan krom (grab handle) di pilar
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(pilW * 0.88, H * 0.24); ctx.lineTo(pilW * 0.72, H * 0.44); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(W - pilW * 0.88, H * 0.24); ctx.lineTo(W - pilW * 0.72, H * 0.44); ctx.stroke();

        // 6. Spion Tengah Kabin (dengan LED Running Text) & Gantungan Ketupat Berayun
        const mx = W * 0.5, my = visorH + 5;
        const mirrorW = 166;
        ctx.fillStyle = '#090e1a';
        rr(ctx, mx - mirrorW * 0.5, my, mirrorW, 24, 7); ctx.fill();
        ctx.strokeStyle = g.teloletT > 0 ? '#fbbf24' : '#475569'; ctx.lineWidth = 1.8; ctx.stroke();
        const bannerTxt = g.teloletT > 0 ? '♫ OM TELOLET OM! ♫' : (isBus ? liv.po : g.v.name.toUpperCase());
        ctx.fillStyle = g.teloletT > 0 ? (flashSt ? '#00f5d4' : '#fbbf24') : liv.glow;
        ctx.font = '900 10.5px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(bannerTxt, mx, my + 12.5);

        const swing = -steer * 0.48 + Math.sin(g.t * 4.4) * 0.04;
        ctx.save();
        ctx.translate(mx, my + 24);
        ctx.rotate(swing);
        ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.stroke();
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.moveTo(0, 22); ctx.lineTo(10, 34); ctx.lineTo(0, 46); ctx.lineTo(-10, 34);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-4.5, 30.5, 9, 7);
        ctx.restore();

        // 7. Dasbor Mewah Jetbus 3+ (Setir Kanan!)
        const dashTop = H * (isPort ? 0.74 : 0.71);
        const wheelX = W * (isPort ? 0.50 : 0.62);
        const wheelY = H * (isPort ? 0.89 : 0.90);

        // Badan utama dasbor melengkung dengan tudung spidometer di kanan
        const dg = ctx.createLinearGradient(0, dashTop, 0, H);
        dg.addColorStop(0, '#232c40');
        dg.addColorStop(0.22, '#141b2b');
        dg.addColorStop(0.65, '#0c111d');
        dg.addColorStop(1, '#060910');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.moveTo(0, dashTop + 26);
        ctx.lineTo(W * 0.34, dashTop + 14);
        ctx.quadraticCurveTo(wheelX, dashTop - 36, W * 0.86, dashTop + 14);
        ctx.lineTo(W, dashTop + 26);
        ctx.lineTo(W, H + 10); ctx.lineTo(0, H + 10);
        ctx.closePath();
        ctx.fill();

        // Garis kilau vinil atas & lis kayu/titanium dasbor
        ctx.strokeStyle = 'rgba(203,213,225,0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(16, dashTop + 38);
        ctx.quadraticCurveTo(W * 0.45, dashTop + 24, W - 16, dashTop + 38);
        ctx.stroke();

        // 8. Tablet GPS / Radar 2+2 Lajur di Tengah-Kiri Dasbor (landscape & portrait)
        if (!isPort) {
            const gx = W * 0.14, gy = dashTop + 26, gw = 166, gh = 104;
            ctx.fillStyle = '#070b14';
            rr(ctx, gx - 5, gy - 5, gw + 10, gh + 10, 10); ctx.fill();
            ctx.strokeStyle = '#334155'; ctx.lineWidth = 2; ctx.stroke();
            ctx.fillStyle = '#0b1326';
            rr(ctx, gx, gy, gw, gh, 6); ctx.fill();

            // Judul GPS
            ctx.fillStyle = '#38bdf8'; ctx.font = '900 9px ' + FONT; ctx.textAlign = 'left';
            ctx.fillText('GPS PANTURA 2+2', gx + 8, gy + 14);
            ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'right';
            ctx.fillText(g.meters >= 1000 ? (g.meters / 1000).toFixed(1) + ' km' : Math.floor(g.meters) + ' m', gx + gw - 8, gy + 14);

            // Peta Mini 4 Lajur (2 kiri searah, 2 kanan lawan arah) di dalam layar GPS!
            const mx0 = gx + 10, my0 = gy + 22, mw0 = 76, mh0 = gh - 30;
            ctx.fillStyle = '#182032';
            rr(ctx, mx0, my0, mw0, mh0, 5); ctx.fill();
            for (let l = 1; l < LANES; l++) {
                const lx = mx0 + (mw0 * l) / LANES;
                ctx.strokeStyle = l === 2 ? '#facc15' : 'rgba(255,255,255,0.22)';
                ctx.lineWidth = l === 2 ? 2 : 1;
                ctx.beginPath(); ctx.moveTo(lx, my0 + 2); ctx.lineTo(lx, my0 + mh0 - 2); ctx.stroke();
            }
            const gX = wx => mx0 + ((wx + ROAD_HALF) / (ROAD_HALF * 2)) * mw0;
            const gY = wz => my0 + mh0 - 8 - clamp(wz / 140, 0, 1) * (mh0 - 14);
            ctx.fillStyle = '#00f5d4';
            ctx.fillRect(gX(g.p.x) - 3, gY(0) - 4, 6, 8);
            for (const t of g.traffic) {
                if (t.z < -4 || t.z > 140) continue;
                ctx.fillStyle = t.dir === -1 ? '#ef4444' : '#fbbf24';
                ctx.fillRect(gX(t.dx) - 2.5, gY(t.z) - 3, 5, 6);
            }

            // Panel sakelar LED kabin di sebelah kanan peta GPS
            const bx0 = gx + 96;
            const switches = [
                ['HAZARD', g.hazardOn, '#ef4444'],
                ['TEMBAK', (g.highBeam || 0) > 0.1, '#60a5fa'],
                ['STROBO', g.stroboOn, '#00f5d4'],
                ['TELOLET', g.teloletT > 0, '#fbbf24']
            ];
            switches.forEach(([nm, on, col], idx) => {
                const sy = gy + 24 + idx * 18;
                ctx.fillStyle = on ? col : 'rgba(255,255,255,0.08)';
                rr(ctx, bx0, sy, 62, 14, 4); ctx.fill();
                ctx.fillStyle = on ? '#070b14' : '#64748b';
                ctx.font = '900 8.5px ' + FONT; ctx.textAlign = 'center';
                ctx.fillText(nm, bx0 + 31, sy + 10);
            });
        }

        // 9. Panel Instrumen Spidometer & RPM Terintegrasi di Balik Setir
        const clW = isPort ? 220 : 254, clH = isPort ? 86 : 94;
        const clX = wheelX - clW * 0.5, clY = dashTop - 4;
        ctx.fillStyle = '#060912';
        rr(ctx, clX, clY, clW, clH, 16); ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.lineWidth = 2; ctx.stroke();

        // Dial kiri (RPM) & Dial kanan (Speed)
        const drawMiniDial = (cx, cy, r, norm, col, lbl, valTxt) => {
            const sA = Math.PI * 0.78, eA = Math.PI * 2.22;
            ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(cx, cy, r, sA, eA); ctx.stroke();
            ctx.strokeStyle = col;
            ctx.beginPath(); ctx.arc(cx, cy, r, sA, lerp(sA, eA, clamp(norm, 0, 1))); ctx.stroke();
            const nA = lerp(sA, eA, clamp(norm, 0, 1));
            ctx.strokeStyle = '#ff3b4e'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(nA) * (r - 5), cy + Math.sin(nA) * (r - 5)); ctx.stroke();
            ctx.fillStyle = '#e2e8f0'; ctx.font = '900 11px ' + FONT; ctx.textAlign = 'center';
            ctx.fillText(valTxt, cx, cy + 5);
            ctx.fillStyle = '#64748b'; ctx.font = 'bold 7.5px ' + FONT;
            ctx.fillText(lbl, cx, cy + 15);
        };
        const maxKmhDial = (g.v && g.v.topKmh) ? Math.max(210, g.v.topKmh + 10) : 210;
        const stepGear = g.vk === 'ferrari' ? 50 : 36;
        const rpmNorm = ((kmh % stepGear) / stepGear) * 0.5 + clamp(kmh / maxKmhDial, 0, 1) * 0.5;
        drawMiniDial(clX + 44, clY + 46, 28, rpmNorm, '#f59e0b', 'RPM', (rpmNorm * (g.vk === 'ferrari' ? 9.0 : 2.8)).toFixed(1));
        drawMiniDial(clX + clW - 44, clY + 46, 28, kmh / maxKmhDial, g.nitroOn ? '#00f5d4' : '#38bdf8', 'KM/J', String(kmh));

        // Layar MID Digital tengah instrumen (Gigi + Kecepatan + Status + Indikator Sein Q/W)
        ctx.fillStyle = '#0d1930';
        rr(ctx, wheelX - 38, clY + 14, 76, 58, 8); ctx.fill();
        const sigBlink = Math.floor(g.t * 3.4) % 2 === 0;
        const lArrow = (g.turnSig === -1 || g.hazardOn) && sigBlink;
        const rArrow = (g.turnSig === 1 || g.hazardOn) && sigBlink;
        ctx.font = '900 11px ' + FONT;
        ctx.fillStyle = lArrow ? (g.hazardOn ? '#ef4444' : '#4ade80') : 'rgba(100,116,139,0.35)';
        ctx.textAlign = 'left'; ctx.fillText('◀', wheelX - 33, clY + 34);
        ctx.fillStyle = rArrow ? (g.hazardOn ? '#ef4444' : '#4ade80') : 'rgba(100,116,139,0.35)';
        ctx.textAlign = 'right'; ctx.fillText('▶', wheelX + 33, clY + 34);
        ctx.fillStyle = '#fbbf24'; ctx.font = '900 18px ' + FONT; ctx.textAlign = 'center';
        ctx.fillText(gear === 'N' ? 'N' : 'G' + gear, wheelX, clY + 36);
        ctx.fillStyle = '#ffffff'; ctx.font = '900 15px ' + FONT;
        ctx.fillText(kmh + ' km/j', wheelX, clY + 54);
        ctx.fillStyle = g.wrongWay ? '#ef4444' : '#4ade80';
        ctx.font = 'bold 8px ' + FONT;
        ctx.fillText(g.wrongWay ? 'LAWAN ARAH!' : 'SEARAH', wheelX, clY + 66);

        // 10. Setir Bus Mewah 4-Palang (Kulit + Kayu + Emblem AF) Berputar Halus
        const sr = Math.min(W, H) * (isPort ? 0.20 : 0.175);
        ctx.save();
        ctx.translate(wheelX, wheelY);
        ctx.rotate(steer * 1.45);

        // Bayangan lembut setir
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = sr * 0.21;
        ctx.beginPath(); ctx.arc(0, 4, sr, 0, TAU); ctx.stroke();

        // Palang setir silver metalik
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = sr * 0.14;
        ctx.beginPath();
        ctx.moveTo(-sr * 0.94, 4); ctx.lineTo(sr * 0.94, 4);
        ctx.moveTo(-sr * 0.36, sr * 0.90); ctx.lineTo(0, 0);
        ctx.moveTo(sr * 0.36, sr * 0.90); ctx.lineTo(0, 0);
        ctx.stroke();

        // Lingkar setir kulit hitam + highlight
        ctx.strokeStyle = '#181e2a';
        ctx.lineWidth = sr * 0.165;
        ctx.beginPath(); ctx.arc(0, 0, sr, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = sr * 0.035;
        ctx.beginPath(); ctx.arc(0, 0, sr - sr * 0.04, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();

        // Inlay kayu mewah di kiri & kanan pegangan setir
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = sr * 0.12;
        ctx.beginPath(); ctx.arc(0, 0, sr, -0.58, 0.58); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, sr, Math.PI - 0.58, Math.PI + 0.58); ctx.stroke();
        // Marker tengah atas setir (kuning)
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = sr * 0.16;
        ctx.beginPath(); ctx.arc(0, 0, sr, -Math.PI * 0.5 - 0.08, -Math.PI * 0.5 + 0.08); ctx.stroke();

        // Klakson tengah & logo
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(0, 0, sr * 0.34, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = '#f59e0b';
        ctx.font = '900 ' + Math.round(sr * 0.17) + 'px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('AF', 0, -2);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold ' + Math.round(sr * 0.08) + 'px ' + FONT;
        ctx.fillText('BUS', 0, sr * 0.14);
        ctx.restore();

        ctx.restore();
    }

    /* ---------- Overlay HUD BUSSID, Hujan, Speed Lines & Teks 3D ---------- */
    function renderOverlay2D(ctx, g, view, scene) {
        const W = view.W, H = view.H;
        ctx.clearRect(0, 0, W, H);
        if (g.idle) return;

        // Kabin Sopir jika aktif
        if (g.camMode === 'cabin') drawCabinOverlay(ctx, g, view);

        // Garis kecepatan Nitro / > 135 km/j
        const kmh = Math.round(g.p.speed * 3.6);
        if (kmh > 135 || g.nitroOn) {
            const al = g.nitroOn ? 0.34 : clamp((kmh - 135) / 70, 0, 0.20);
            ctx.strokeStyle = 'rgba(186,230,253,' + al + ')';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            for (const l of g.lines) {
                const lx = l.x * W, ly = l.y * H;
                const dx = lx - W * 0.5, dy = ly - H * 0.42;
                const len = Math.hypot(dx, dy) || 1;
                ctx.moveTo(lx, ly);
                ctx.lineTo(lx + (dx / len) * l.l * 0.85, ly + (dy / len) * l.l * 0.85);
            }
            ctx.stroke();
        }

        // Hujan ringan di layar
        if (g.rain > 0.03) {
            ctx.strokeStyle = 'rgba(195,220,255,' + (0.38 * g.rain) + ')';
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            const n = Math.floor(g.drops.length * g.rain);
            for (let i = 0; i < n; i++) {
                const d = g.drops[i];
                const dx = d.x * W, dy = d.y * H;
                ctx.moveTo(dx, dy);
                ctx.lineTo(dx - 3.5, dy + d.l);
            }
            ctx.stroke();
        }

        // Gelombang Suara Telolet di atas bus + Gelombang Klakson Panjang kendaraan lawan arah
        if (g.teloletT > 0 && g.camMode !== 'cabin' && scene && scene.vp) {
            const tp = BR.gl3d.M4.projectPoint(g.p.x, g.v.h + 0.6, g.p.z, scene.vp, W, H, scene.bend);
            if (tp) {
                ctx.save();
                ctx.strokeStyle = '#fbbf24';
                ctx.lineWidth = 2.5;
                const waveR = (Math.max(0, 1.4 - g.teloletT) * 95) % 52 + 14;
                ctx.globalAlpha = clamp(g.teloletT, 0, 0.9);
                ctx.beginPath(); ctx.arc(tp.x, tp.y, waveR, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
                ctx.beginPath(); ctx.arc(tp.x, tp.y, waveR * 0.62, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
                ctx.restore();
            }
        }
        if (scene && scene.vp) {
            for (const t of g.traffic) {
                if ((t.hornDuelT || 0) <= 0 || t.z < 2 || t.z > 160) continue;
                const hp = BR.gl3d.M4.projectPoint(t.dx, t.h * 0.65, t.z - t.len * 0.5, scene.vp, W, H, scene.bend);
                if (!hp) continue;
                ctx.save();
                ctx.strokeStyle = '#ff6b6b';
                ctx.lineWidth = 2.5;
                const r0 = (Math.max(0, 1.8 - t.hornDuelT) * 90) % 44 + 10;
                ctx.globalAlpha = clamp(t.hornDuelT, 0, 0.9);
                ctx.beginPath(); ctx.arc(hp.x, hp.y, r0, 0, TAU); ctx.stroke();
                ctx.beginPath(); ctx.arc(hp.x, hp.y, r0 * 0.55, 0, TAU); ctx.stroke();
                ctx.restore();
            }
        }

        // Teks mengambang terproyeksi 3D
        if (scene && scene.vp) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (const tx of g.texts) {
                const p = BR.gl3d.M4.projectPoint(tx.x || 0, tx.y || 2.8, tx.z || 0, scene.vp, W, H, scene.bend);
                if (!p) continue;
                ctx.globalAlpha = clamp(tx.life / 0.5, 0, 1);
                ctx.font = '900 18px ' + FONT;
                ctx.lineWidth = 4;
                ctx.strokeStyle = 'rgba(0,0,0,0.75)';
                const yy = p.y - (1.1 - tx.life) * 44;
                ctx.strokeText(tx.txt, p.x, yy);
                ctx.fillStyle = tx.color;
                ctx.fillText(tx.txt, p.x, yy);
            }
            ctx.globalAlpha = 1;
        }

        // Vignette Nitro & Flash Tabrakan
        if (g.nitroOn) {
            const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.36, W / 2, H / 2, Math.max(W, H) * 0.72);
            vg.addColorStop(0, 'rgba(0,245,212,0)');
            vg.addColorStop(1, 'rgba(0,245,212,0.24)');
            ctx.fillStyle = vg;
            ctx.fillRect(0, 0, W, H);
        }
        if (g.inv > 1.45) {
            ctx.fillStyle = 'rgba(239,68,68,' + ((g.inv - 1.45) * 1.3) + ')';
            ctx.fillRect(0, 0, W, H);
        }

        // HUD Utama BUSSID
        const v = g.v;
        const gear = gearLabel(kmh, v);
        ctx.save();

        // 1. Panel Skor, Nyawa, Bensin & Nitro (Kiri Atas)
        const px = 14, py = 12, pw = 216, ph = 114;
        ctx.fillStyle = 'rgba(7, 12, 26, 0.72)';
        rr(ctx, px, py, pw, ph, 14); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.2; ctx.stroke();

        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 10px ' + FONT;
        ctx.fillText('SKOR • JONGGOL → SENTUL', px + 12, py + 18);
        ctx.fillStyle = '#ffffff'; ctx.font = '900 26px ' + FONT;
        ctx.fillText(String(Math.floor(g.meters + g.bonus)), px + 12, py + 44);

        if (g.combo > 1 && g.comboT > 0) {
            ctx.fillStyle = '#00f5d4'; ctx.font = '900 13px ' + FONT;
            ctx.fillText('SALIP x' + g.combo + '!', px + 132, py + 42);
        }

        for (let i = 0; i < v.hp; i++) {
            ctx.fillStyle = i < g.hp ? '#f43f5e' : 'rgba(255,255,255,0.16)';
            heartPath(ctx, px + 20 + i * 24, py + 62, 7.5);
            ctx.fill();
        }

        const fl = g.fuel / 100, low = g.fuel < 25;
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        rr(ctx, px + 12, py + 76, 134, 9, 4.5); ctx.fill();
        ctx.fillStyle = low && Math.floor(g.t * 5) % 2 === 0 ? '#ef4444' : low ? '#f97316' : '#4ade80';
        if (fl > 0.01) { rr(ctx, px + 12, py + 76, Math.max(8, 134 * fl), 9, 4.5); ctx.fill(); }
        ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 10px ' + FONT;
        ctx.fillText(g.modChit ? 'BENSIN ∞' : 'BENSIN', px + 152, py + 84);

        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        rr(ctx, px + 12, py + 92, 134, 9, 4.5); ctx.fill();
        ctx.fillStyle = g.nitroOn ? '#a5f3fc' : '#38bdf8';
        if (g.nitro > 0.01) { rr(ctx, px + 12, py + 92, Math.max(8, 134 * g.nitro), 9, 4.5); ctx.fill(); }
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(g.modChit ? 'NITRO ∞' : 'NITRO', px + 152, py + 100);

        // 2. Pill Tengah Atas (Koin + Jarak + Timer Bertahan)
        const distTxt = g.meters >= 1000 ? (g.meters / 1000).toFixed(2) + ' km' : Math.floor(g.meters) + ' m';
        const elSec = Math.floor(g.elapsed || 0);
        const timerTxt = String(Math.floor(elSec / 60)).padStart(2, '0') + ':' + String(elSec % 60).padStart(2, '0');
        const mw = 258;
        ctx.fillStyle = 'rgba(7, 12, 26, 0.74)';
        rr(ctx, W * 0.5 - mw * 0.5, 12, mw, 36, 18); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath(); ctx.arc(W * 0.5 - 102, 30, 6.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = '900 14px ' + FONT; ctx.textAlign = 'left';
        ctx.fillText(String(g.coins), W * 0.5 - 91, 35);
        ctx.textAlign = 'center'; ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 13px ' + FONT;
        ctx.fillText(distTxt, W * 0.5 - 4, 35);
        ctx.textAlign = 'right'; ctx.fillStyle = '#00f5d4'; ctx.font = '900 13px ' + FONT;
        ctx.fillText('⏱ ' + timerTxt, W * 0.5 + 114, 35);

        // 3. Speedometer Bulat BUSSID (Kanan Bawah — disembunyikan di POV Kabin karena sudah ada di dasbor!)
        const touchMode = document.body.classList.contains('touch');
        const inCabin = g.camMode === 'cabin';
        if (!inCabin) {
            const sx = W - 76, sy = H - (touchMode ? 176 : 74), sr = 56;
            ctx.fillStyle = 'rgba(7, 12, 26, 0.78)';
            ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
            ctx.strokeStyle = g.nitroOn ? '#00f5d4' : 'rgba(245,158,11,0.55)';
            ctx.lineWidth = 3; ctx.stroke();

            const startA = Math.PI * 0.75, endA = Math.PI * 2.25;
            const spMax = (v && v.topKmh) ? (v.topKmh + 10) : 210;
            const spNorm = clamp(kmh / spMax, 0, 1);
            ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 7;
            ctx.beginPath(); ctx.arc(sx, sy, sr - 10, startA, endA); ctx.stroke();
            ctx.strokeStyle = g.nitroOn ? '#00f5d4' : (kmh > spMax * 0.72 ? '#f43f5e' : '#f59e0b');
            ctx.beginPath(); ctx.arc(sx, sy, sr - 10, startA, lerp(startA, endA, spNorm)); ctx.stroke();

            const needleA = lerp(startA, endA, spNorm);
            ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + Math.cos(needleA) * (sr - 14), sy + Math.sin(needleA) * (sr - 14));
            ctx.stroke();

            ctx.fillStyle = '#ffffff'; ctx.font = '900 22px ' + FONT; ctx.textAlign = 'center';
            ctx.fillText(String(kmh), sx, sy + 6);
            ctx.fillStyle = '#94a3b8'; ctx.font = 'bold 9px ' + FONT;
            ctx.fillText('KM/J', sx, sy + 18);

            ctx.fillStyle = '#f59e0b';
            rr(ctx, sx - 13, sy + 23, 26, 17, 5); ctx.fill();
            ctx.fillStyle = '#1c1200'; ctx.font = '900 11px ' + FONT;
            ctx.fillText('G' + gear, sx, sy + 35);
        }

        // 4. Mini Radar 4 Lajur 2 Arah (di POV Kabin landscape sudah ada di Tablet GPS dasbor!)
        if (!inCabin || H > W) {
            const rx = W - 46, ry = 66, rw = 34, rh = 114;
            ctx.fillStyle = 'rgba(7, 12, 26, 0.72)';
            rr(ctx, rx, ry, rw, rh, 8); ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1; ctx.stroke();
            for (let l = 1; l < LANES; l++) {
                const lx = rx + (rw * l) / LANES;
                if (l === 2) {
                    ctx.strokeStyle = 'rgba(250,204,21,0.85)';
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(lx - 1, ry + 4); ctx.lineTo(lx - 1, ry + rh - 4);
                    ctx.moveTo(lx + 1, ry + 4); ctx.lineTo(lx + 1, ry + rh - 4);
                    ctx.stroke();
                } else {
                    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
                    ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.moveTo(lx, ry + 4); ctx.lineTo(lx, ry + rh - 4); ctx.stroke();
                }
            }
            const mapRX = wx => rx + ((wx + ROAD_HALF) / (ROAD_HALF * 2)) * rw;
            const mapRY = wz => ry + rh - 10 - clamp(wz / 145, 0, 1) * (rh - 18);
            ctx.fillStyle = '#00f5d4';
            ctx.fillRect(mapRX(g.p.x) - 2.5, mapRY(0) - 4, 5, 8);
            for (const t of g.traffic) {
                if (t.z < -20 || t.z > 145) continue;
                const tx = mapRX(t.dx), ty = mapRY(clamp(t.z, -4, 145));
                if (t.kind === 'ambulance') {
                    ctx.fillStyle = Math.floor(g.t * 10) % 2 === 0 ? '#ef4444' : '#3b82f6';
                    ctx.fillRect(tx - 3, ty - 4, 6, 8);
                } else if (t.dir === -1) {
                    ctx.fillStyle = '#ff3b4e';
                    ctx.beginPath();
                    ctx.moveTo(tx, ty + 4); ctx.lineTo(tx - 3, ty - 3); ctx.lineTo(tx + 3, ty - 3);
                    ctx.closePath(); ctx.fill();
                } else {
                    ctx.fillStyle = t.kind === 'cone' ? '#fb923c' : '#fbbf24';
                    ctx.fillRect(tx - 2, ty - 3, 4, 6);
                }
            }
        }

        // 4b. Banner AMBULANCE RACING 120 KM/J (setiap 2 menit!) & Indikator NGEBLONG
        const activeAmb = g.traffic.find(t => t.kind === 'ambulance' && t.z > -24 && t.z < 180);
        if (activeAmb || (g.ambAlertT || 0) > 0) {
            const fl = Math.floor(g.t * 10) % 2 === 0;
            const bw = 290, bh = 28, bx = W * 0.5 - bw * 0.5, by = 54;
            ctx.fillStyle = fl ? 'rgba(220,38,38,0.92)' : 'rgba(29,78,216,0.92)';
            rr(ctx, bx, by, bw, bh, 14); ctx.fill();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
            ctx.fillStyle = '#ffffff'; ctx.font = '900 12px ' + FONT; ctx.textAlign = 'center';
            const laneNum = activeAmb ? (' (LAJUR ' + (activeAmb.lane + 1) + ')') : '';
            ctx.fillText('🚑 AMBULANCE RACING 120 KM/J!' + laneNum, W * 0.5, by + 18);
        } else if (g.wrongWay) {
            const flash = Math.floor(g.t * 6) % 2 === 0;
            const bw = 216, bh = 26, bx = W * 0.5 - bw * 0.5, by = 54;
            ctx.fillStyle = flash ? 'rgba(220, 38, 38, 0.85)' : 'rgba(180, 83, 9, 0.85)';
            rr(ctx, bx, by, bw, bh, 13); ctx.fill();
            ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.4; ctx.stroke();
            ctx.fillStyle = '#ffffff'; ctx.font = '900 11.5px ' + FONT; ctx.textAlign = 'center';
            ctx.fillText('! LAWAN ARAH • BONUS NGEBLONG x2 !', W * 0.5, by + 17);
        }

        // 4b. Banner penyempitan jalan Jonggol -> Sentul (menit 1 sempit, menit 2 normal lagi)
        let zTxt = null, zNormal = false;
        if (g.zoneA != null && !g.over) {
            const dA = g.zoneA - g.meters;
            const dB = g.zoneB != null ? g.zoneB - g.meters : null;
            if (dA > 0) zTxt = '⚠ JALAN MENYEMPIT ' + Math.ceil(dA) + ' m LAGI';
            else if (dB === null || dB > 0) {
                if (dB !== null && dB < 140) { zTxt = 'JALAN NORMAL 4 JALUR ' + Math.ceil(dB) + ' m LAGI'; zNormal = true; }
                else zTxt = '⚠ JALAN SEMPIT • 1 KIRI 1 KANAN LAWAN ARAH';
            }
        }
        if (zTxt) {
            const zw = 292, zh = 26, zx = W * 0.5 - zw * 0.5, zy = g.wrongWay ? 84 : 54;
            const zf = Math.floor(g.t * 3) % 2 === 0;
            ctx.fillStyle = zNormal ? 'rgba(21, 128, 61, 0.88)' : (zf ? 'rgba(180, 83, 9, 0.90)' : 'rgba(120, 53, 15, 0.90)');
            rr(ctx, zx, zy, zw, zh, 13); ctx.fill();
            ctx.strokeStyle = zNormal ? '#bbf7d0' : '#fde68a'; ctx.lineWidth = 1.4; ctx.stroke();
            ctx.fillStyle = '#ffffff'; ctx.font = '900 11.5px ' + FONT; ctx.textAlign = 'center';
            ctx.fillText(zTxt, W * 0.5, zy + 17);
        }

        // 5. Peringatan Bensin
        if (low && g.fuel > 0 && !g.over) {
            ctx.textAlign = 'center';
            ctx.fillStyle = Math.floor(g.t * 4) % 2 ? 'rgba(239,68,68,0.95)' : 'rgba(251,191,36,0.95)';
            ctx.font = '900 16px ' + FONT;
            ctx.fillText('BENSIN HAMPIR HABIS! AMBIL JERIGEN!', W * 0.5, 74 + (g.wrongWay ? 24 : 0) + (zTxt ? 30 : 0));
        }

        // 5b. Badge Mode Ngelayap (Mod Chit 'tyuiop')
        if (g.modChit) {
            const cw = 224, ch = 22, cx = 14, cy = 132;
            ctx.fillStyle = 'rgba(139, 92, 246, 0.85)';
            rr(ctx, cx, cy, cw, ch, 11); ctx.fill();
            ctx.strokeStyle = '#00f5d4'; ctx.lineWidth = 1.4; ctx.stroke();
            ctx.fillStyle = '#ffffff'; ctx.font = '900 10.5px ' + FONT; ctx.textAlign = 'center';
            ctx.fillText('☠ MODE NGELAYAP • MOD CHIT AKTIF', cx + cw * 0.5, cy + 14.5);
        }

        // 5c. Info Parkir / Berhenti 0 km/j
        if (g.parked && !g.over && g.cd <= 0 && g.fuel > 0) {
            const pw2 = 248, ph2 = 24, px2 = W * 0.5 - pw2 * 0.5, py2 = inCabin ? H * 0.61 : H - (touchMode ? 124 : 68);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
            rr(ctx, px2, py2, pw2, ph2, 12); ctx.fill();
            ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.3; ctx.stroke();
            ctx.fillStyle = '#fef08a'; ctx.font = '900 11px ' + FONT; ctx.textAlign = 'center';
            ctx.fillText('BERHENTI 0 KM/J • TEKAN ↑ UNTUK GAS', W * 0.5, py2 + 16);
        }

        // 6. Status Tombol Desktop (Kiri Bawah)
        if (!touchMode) {
            const bx = 14, by = H - 34;
            const sigFlash = Math.floor(g.t * 3.4) % 2 === 0;
            const pills = [
                ['[Q] ◀ SEIN', g.turnSig === -1 ? (sigFlash ? '#fbbf24' : '#78350f') : '#94a3b8'],
                ['[W] HAZARD', g.hazardOn ? (sigFlash ? '#ef4444' : '#7f1d1d') : '#94a3b8'],
                ['[E] SEIN ▶', g.turnSig === 1 ? (sigFlash ? '#fbbf24' : '#78350f') : '#94a3b8'],
                ['[R] TEMBAK', (g.highBeam || 0) > 0.1 ? '#60a5fa' : '#cbd5e1'],
                ['[V] POV SUPIR', g.camMode === 'cabin' ? '#00f5d4' : '#cbd5e1'],
                ['[T] TELOLET', g.teloletT > 0 ? '#fbbf24' : '#cbd5e1']
            ];
            let cx = bx;
            ctx.font = 'bold 11px ' + FONT;
            for (const [txt, col] of pills) {
                const w = ctx.measureText(txt).width + 16;
                ctx.fillStyle = 'rgba(7,12,26,0.68)';
                rr(ctx, cx, by, w, 24, 12); ctx.fill();
                ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.stroke();
                ctx.fillStyle = col; ctx.textAlign = 'center';
                ctx.fillText(txt, cx + w / 2, by + 16);
                cx += w + 8;
            }
        }

        // 7. Countdown 3 - 2 - 1 - GAS! (Hilang tuntas saat g.cd <= -0.5)
        if (g.cd > -0.5) {
            let txt, a;
            if (g.cd > 0.4) {
                txt = String(Math.ceil(g.cd - 0.4));
                a = (g.cd - 0.4) % 1;
            } else {
                txt = 'GAS!';
                a = clamp((g.cd + 0.5) / 0.9, 0, 1);
            }
            ctx.save();
            ctx.translate(W * 0.5, H * 0.36);
            const sc = g.cd > 0.4 ? 1 + (1 - a) * 0.32 : 1 + (1 - a) * 0.15;
            ctx.scale(sc, sc);
            ctx.globalAlpha = g.cd > 0.4 ? 0.35 + a * 0.65 : a;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.font = '900 ' + Math.round(Math.min(W, H) * 0.21) + 'px ' + FONT;
            ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.strokeText(txt, 0, 0);
            ctx.fillStyle = txt === 'GAS!' ? '#4ade80' : '#fbbf24';
            ctx.fillText(txt, 0, 0);
            ctx.restore();
        }

        ctx.restore();
    }

    BR.world3d = {
        LANES, LANE_W, ROAD_HALF, DRAW_DIST, laneX,
        renderGarageGL, renderHighwayGL, renderCardSnapshot, renderOverlay2D
    };
})();
