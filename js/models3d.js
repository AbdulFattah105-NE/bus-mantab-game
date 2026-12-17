/* =========================================================
   BUS RUSH - Sculpted 3D Models & Highway Geometry Builder
   Membangun mesh 3D berprofil halus untuk Jetbus 3+ SHD/SDD,
   MPV, Sport GT, Truk Pantura, Pohon Tropis, Gerbang Tol,
   Gunung Nusantara, dan Showroom Garasi 3D.
   ========================================================= */
(() => {
    'use strict';
    const BR = window.BR = window.BR || {};
    const TAU = Math.PI * 2;

    /* ---------- MeshBuilder (Stride 12: pos3, norm3, uv2, col4) ---------- */
    class MeshBuilder {
        constructor() { this.d = []; }

        v(p, n, uv, col) {
            const c = col || [1, 1, 1, 1];
            this.d.push(
                p[0], p[1], p[2],
                n[0], n[1], n[2],
                uv[0], uv[1],
                c[0], c[1], c[2], c[3] !== undefined ? c[3] : 1
            );
        }

        tri(a, b, c, na, nb, nc, ua, ub, uc, col) {
            this.v(a, na, ua, col);
            this.v(b, nb, ub, col);
            this.v(c, nc, uc, col);
        }

        // Quad CCW dilihat dari luar: bl -> br -> tr -> tl
        // Outward normal (LH +Z fwd): normalize(cross(tr - bl, br - bl))
        quad(bl, br, tr, tl, uBL, uBR, uTR, uTL, col, customN) {
            let n = customN;
            if (!n) {
                const ux = tr[0] - bl[0], uy = tr[1] - bl[1], uz = tr[2] - bl[2];
                const vx = br[0] - bl[0], vy = br[1] - bl[1], vz = br[2] - bl[2];
                let nx = uy * vz - uz * vy;
                let ny = uz * vx - ux * vz;
                let nz = ux * vy - uy * vx;
                const l = Math.hypot(nx, ny, nz) || 1;
                n = [nx / l, ny / l, nz / l];
            }
            const a = uBL || [0, 0], b = uBR || [1, 0], c = uTR || [1, 1], d = uTL || [0, 1];
            this.tri(bl, br, tr, n, n, n, a, b, c, col);
            this.tri(bl, tr, tl, n, n, n, a, c, d, col);
        }

        box(x0, y0, z0, x1, y1, z1, col, skip) {
            skip = skip || {};
            if (!skip.rear) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], null, null, null, null, col);
            if (!skip.front) this.quad([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], null, null, null, null, col);
            if (!skip.top) this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], null, null, null, null, col);
            if (!skip.bot) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], null, null, null, null, col);
            if (!skip.left) this.quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], null, null, null, null, col);
            if (!skip.right) this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], null, null, null, null, col);
        }

        frustum(x0, y0, z0, x1, y1, z1, tx0, tx1, tz0, tz1, col, skip) {
            skip = skip || {};
            if (!skip.rear) this.quad([x0, y0, z0], [x1, y0, z0], [tx1, y1, tz0], [tx0, y1, tz0], null, null, null, null, col);
            if (!skip.front) this.quad([x1, y0, z1], [x0, y0, z1], [tx0, y1, tz1], [tx1, y1, tz1], null, null, null, null, col);
            if (!skip.top) this.quad([tx0, y1, tz0], [tx1, y1, tz0], [tx1, y1, tz1], [tx0, y1, tz1], null, null, null, null, col);
            if (!skip.bot) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], null, null, null, null, col);
            if (!skip.left) this.quad([x0, y0, z1], [x0, y0, z0], [tx0, y1, tz0], [tx0, y1, tz1], null, null, null, null, col);
            if (!skip.right) this.quad([x1, y0, z0], [x1, y0, z1], [tx1, y1, tz1], [tx1, y1, tz0], null, null, null, null, col);
        }

        // Ekstrusi profil 2D melengkung [z, y, halfW] dari belakang ke depan untuk bodi mobil realistis
        extrudeProfile(stations, col) {
            // stations: [{ z, yBot, yTop, wBot, wTop }, ...] diurutkan dari belakang (z min) ke depan (z max)
            for (let i = 0; i < stations.length - 1; i++) {
                const a = stations[i], b = stations[i + 1];
                // Atap (top)
                this.quad([-a.wTop, a.yTop, a.z], [a.wTop, a.yTop, a.z], [b.wTop, b.yTop, b.z], [-b.wTop, b.yTop, b.z], null, null, null, null, col);
                // Sisi kanan
                this.quad([a.wBot, a.yBot, a.z], [b.wBot, b.yBot, b.z], [b.wTop, b.yTop, b.z], [a.wTop, a.yTop, a.z], null, null, null, null, col);
                // Sisi kiri
                this.quad([-b.wBot, b.yBot, b.z], [-a.wBot, a.yBot, a.z], [-a.wTop, a.yTop, a.z], [-b.wTop, b.yTop, b.z], null, null, null, null, col);
                // Kolong bawah
                this.quad([-b.wBot, b.yBot, b.z], [b.wBot, b.yBot, b.z], [a.wBot, a.yBot, a.z], [-a.wBot, a.yBot, a.z], null, null, null, null, col);
            }
            const first = stations[0], last = stations[stations.length - 1];
            // Tutup belakang
            this.quad([-first.wBot, first.yBot, first.z], [first.wBot, first.yBot, first.z], [first.wTop, first.yTop, first.z], [-first.wTop, first.yTop, first.z], null, null, null, null, col);
            // Tutup depan
            this.quad([last.wBot, last.yBot, last.z], [-last.wBot, last.yBot, last.z], [-last.wTop, last.yTop, last.z], [last.wTop, last.yTop, last.z], null, null, null, null, col);
        }

        cylinderY(cx, y0, y1, cz, rBot, rTop, segs, col) {
            for (let i = 0; i < segs; i++) {
                const a0 = (i / segs) * TAU;
                const a1 = ((i + 1) / segs) * TAU;
                const c0 = Math.cos(a0), s0 = Math.sin(a0);
                const c1 = Math.cos(a1), s1 = Math.sin(a1);
                // CCW dari luar (di LH +Z fwd: a0 -> a1 mengitari Y searah +X -> +Z -> -X -> -Z? Cek!)
                // v0=(c0, y0, s0), v1=(c1, y0, s1), v2=(c1, y1, s1):
                // cross(v2-v0, v1-v0): jika s1 > s0 di c=1: (0, H, +ds) x (0, 0, +ds) = (+H*ds, 0, 0) -> OUTWARD!
                const p0 = [cx + c0 * rBot, y0, cz + s0 * rBot];
                const p1 = [cx + c1 * rBot, y0, cz + s1 * rBot];
                const p2 = [cx + c1 * rTop, y1, cz + s1 * rTop];
                const p3 = [cx + c0 * rTop, y1, cz + s0 * rTop];
                const n0 = [c0, 0, s0], n1 = [c1, 0, s1];
                this.tri(p0, p1, p2, n0, n1, n1, [i / segs, 0], [(i + 1) / segs, 0], [(i + 1) / segs, 1], col);
                this.tri(p0, p2, p3, n0, n1, n0, [i / segs, 0], [(i + 1) / segs, 1], [i / segs, 1], col);
            }
        }

        sphere(cx, cy, cz, rx, ry, rz, lat, lon, col) {
            for (let j = 0; j < lat; j++) {
                const t0 = -Math.PI * 0.5 + (j / lat) * Math.PI;
                const t1 = -Math.PI * 0.5 + ((j + 1) / lat) * Math.PI;
                const ct0 = Math.cos(t0), st0 = Math.sin(t0);
                const ct1 = Math.cos(t1), st1 = Math.sin(t1);
                for (let i = 0; i < lon; i++) {
                    const p0 = (i / lon) * TAU, p1 = ((i + 1) / lon) * TAU;
                    const cp0 = Math.cos(p0), sp0 = Math.sin(p0);
                    const cp1 = Math.cos(p1), sp1 = Math.sin(p1);
                    const n00 = [ct0 * cp0, st0, ct0 * sp0];
                    const n10 = [ct0 * cp1, st0, ct0 * sp1];
                    const n11 = [ct1 * cp1, st1, ct1 * sp1];
                    const n01 = [ct1 * cp0, st1, ct1 * sp0];
                    const v00 = [cx + n00[0] * rx, cy + n00[1] * ry, cz + n00[2] * rz];
                    const v10 = [cx + n10[0] * rx, cy + n10[1] * ry, cz + n10[2] * rz];
                    const v11 = [cx + n11[0] * rx, cy + n11[1] * ry, cz + n11[2] * rz];
                    const v01 = [cx + n01[0] * rx, cy + n01[1] * ry, cz + n01[2] * rz];
                    this.tri(v00, v10, v11, n00, n10, n11, [0, 0], [1, 0], [1, 1], col);
                    this.tri(v00, v11, v01, n00, n11, n01, [0, 0], [1, 1], [0, 1], col);
                }
            }
        }

        build(engine) {
            return engine.createMesh(new Float32Array(this.d));
        }
    }

    /* ---------- 1. Roda 3D Realistis (Silinder Ban + Velg 5-Spoke) ---------- */
    function buildWheelMeshes(engine) {
        const tread = new MeshBuilder();
        const cap = new MeshBuilder();
        const segs = 18;
        const r = 1.0, hw = 0.5;
        for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * TAU;
            const a1 = ((i + 1) / segs) * TAU;
            const y0 = Math.sin(a0) * r, z0 = Math.cos(a0) * r;
            const y1 = Math.sin(a1) * r, z1 = Math.cos(a1) * r;
            const n0 = [0, y0, z0], n1 = [0, y1, z1];
            // Tapak ban melingkar
            const p0 = [-hw, y0, z0], p1 = [hw, y0, z0], p2 = [hw, y1, z1], p3 = [-hw, y1, z1];
            tread.tri(p0, p1, p2, n0, n0, n1, [0, 0], [1, 0], [1, 1], [0.10, 0.11, 0.14, 1]);
            tread.tri(p0, p2, p3, n0, n1, n1, [0, 0], [1, 1], [0, 1], [0.10, 0.11, 0.14, 1]);

            // Tutup velg kanan (+X)
            cap.tri(
                [hw, 0, 0], [hw, y0, z0], [hw, y1, z1],
                [1, 0, 0], [1, 0, 0], [1, 0, 0],
                [0.5, 0.5], [0.5 + z0 * 0.5, 0.5 + y0 * 0.5], [0.5 + z1 * 0.5, 0.5 + y1 * 0.5]
            );
            // Tutup velg kiri (-X)
            cap.tri(
                [-hw, 0, 0], [-hw, y1, z1], [-hw, y0, z0],
                [-1, 0, 0], [-1, 0, 0], [-1, 0, 0],
                [0.5, 0.5], [0.5 + z1 * 0.5, 0.5 + y1 * 0.5], [0.5 + z0 * 0.5, 0.5 + y0 * 0.5]
            );
        }
        return { tread: tread.build(engine), cap: cap.build(engine) };
    }

    /* ---------- 2. Jetbus 3+ SHD & SDD Tingkat ---------- */
    function buildBusModel(engine, cfg) {
        const hw = cfg.w * 0.5;
        const hl = cfg.len * 0.5;
        const h = cfg.h;
        const isSDD = cfg.kind === 'sdd';
        const yBot = 0.40;
        const yRoof = h - 0.24;
        const zFrontTop = hl - 0.42;
        const zRearTop = -hl + 0.16;
        const hwTop = hw * 0.94;

        // Samping (UV penuh untuk busSideTex)
        const side = new MeshBuilder();
        // Kanan (+X): u=0 belakang, u=1 depan
        side.quad([hw, yBot, -hl], [hw, yBot, hl], [hwTop, yRoof, zFrontTop], [hwTop, yRoof, zRearTop], [0, 0], [1, 0], [1, 1], [0, 1]);
        // Kiri (-X): u=0 depan, u=1 belakang agar tulisan PO selalu terbaca kiri-ke-kanan!
        side.quad([-hw, yBot, hl], [-hw, yBot, -hl], [-hwTop, yRoof, zRearTop], [-hwTop, yRoof, zFrontTop], [0, 0], [1, 0], [1, 1], [0, 1]);

        // Belakang (UV penuh untuk busRearTex)
        const rear = new MeshBuilder();
        rear.quad([-hw, yBot, -hl], [hw, yBot, -hl], [hwTop, yRoof, zRearTop], [-hwTop, yRoof, zRearTop], [0, 0], [1, 0], [1, 1], [0, 1]);

        // Depan miring aerodinamis (UV penuh untuk busFrontTex)
        const front = new MeshBuilder();
        front.quad([hw, yBot, hl], [-hw, yBot, hl], [-hwTop, yRoof, zFrontTop], [hwTop, yRoof, zFrontTop], [0, 0], [1, 0], [1, 1], [0, 1]);

        // Atap + AC Thermo King + Sunroof
        const roof = new MeshBuilder();
        roof.quad([-hwTop, yRoof, zRearTop], [hwTop, yRoof, zRearTop], [hwTop, yRoof, zFrontTop], [-hwTop, yRoof, zFrontTop], null, null, null, null, [0.95, 0.96, 0.98, 1]);
        // Bevel pinggir atap halus
        roof.frustum(-hw * 0.62, yRoof, -hl * 0.50, hw * 0.62, h, hl * 0.44, -hw * 0.48, hw * 0.48, -hl * 0.42, hl * 0.36, [0.92, 0.94, 0.97, 1]);
        // Kisi ventilasi AC di atas pod
        roof.box(-hw * 0.38, h, -hl * 0.30, hw * 0.38, h + 0.03, hl * 0.24, [0.22, 0.26, 0.32, 1]);

        // Trim gelap, spion tanduk krom, knalpot ganda, karpet lumpur, terompet Basuri
        const chrome = new MeshBuilder();
        // Spion tanduk Jetbus kiri & kanan
        chrome.box(-hw - 0.34, yRoof - 0.72, hl - 0.12, -hw, yRoof - 0.64, hl - 0.04, [0.85, 0.88, 0.92, 1]);
        chrome.box(-hw - 0.36, yRoof - 1.12, hl - 0.06, -hw - 0.22, yRoof - 0.64, hl + 0.06, [0.16, 0.18, 0.24, 1]);
        chrome.box(hw, yRoof - 0.72, hl - 0.12, hw + 0.34, yRoof - 0.64, hl - 0.04, [0.85, 0.88, 0.92, 1]);
        chrome.box(hw + 0.22, yRoof - 1.12, hl - 0.06, hw + 0.36, yRoof - 0.64, hl + 0.06, [0.16, 0.18, 0.24, 1]);
        // Knalpot ganda krom belakang
        chrome.box(-hw * 0.46, 0.22, -hl - 0.16, -hw * 0.34, 0.36, -hl + 0.04, [0.85, 0.88, 0.94, 1]);
        chrome.box(hw * 0.34, 0.22, -hl - 0.16, hw * 0.46, 0.36, -hl + 0.04, [0.85, 0.88, 0.94, 1]);
        // 4 Terompet Telolet Basuri di atap depan!
        for (const tx of [-0.46, -0.18, 0.18, 0.46]) {
            chrome.frustum(tx - 0.07, yRoof, hl * 0.48, tx + 0.07, yRoof + 0.14, hl * 0.76, tx - 0.05, tx + 0.05, hl * 0.48, hl * 0.76, [0.9, 0.92, 0.95, 1]);
        }
        // Karpet lumpur & kolong bawah
        chrome.box(-hw * 0.92, 0.18, -hl - 0.02, -hw * 0.50, 0.44, -hl + 0.04, [0.10, 0.11, 0.14, 1]);
        chrome.box(hw * 0.50, 0.18, -hl - 0.02, hw * 0.92, 0.44, -hl + 0.04, [0.10, 0.11, 0.14, 1]);
        chrome.box(-hw * 0.96, 0.36, -hl + 0.05, hw * 0.96, 0.42, hl - 0.05, [0.08, 0.09, 0.12, 1]);

        // Lampu Depan & Belakang 3D Emissive
        const headLights = new MeshBuilder();
        headLights.box(-hw * 0.86, 0.68, hl - 0.03, -hw * 0.52, 0.96, hl + 0.04, [1, 0.97, 0.86, 1]);
        headLights.box(hw * 0.52, 0.68, hl - 0.03, hw * 0.86, 0.96, hl + 0.04, [1, 0.97, 0.86, 1]);
        // Marker LED atas depan
        headLights.box(-hw * 0.74, yRoof - 0.14, zFrontTop - 0.02, hw * 0.74, yRoof - 0.06, zFrontTop + 0.05, [1, 0.85, 0.4, 1]);

        const tailLights = new MeshBuilder();
        tailLights.box(-hw * 0.90, 0.84, -hl - 0.04, -hw * 0.64, 1.16, -hl + 0.03, [1, 0.12, 0.14, 1]);
        tailLights.box(hw * 0.64, 0.84, -hl - 0.04, hw * 0.90, 1.16, -hl + 0.03, [1, 0.12, 0.14, 1]);
        // Lampu rem ke-3 di atas kaca belakang
        tailLights.box(-0.38, yRoof - 0.14, zRearTop - 0.04, 0.38, yRoof - 0.07, zRearTop + 0.02, [1, 0.15, 0.15, 1]);

        // Bar Strobo belakang & depan
        const stroboRear = new MeshBuilder();
        stroboRear.box(-hw * 0.66, yRoof - (isSDD ? 0.75 : 0.96), zRearTop - 0.05, hw * 0.66, yRoof - (isSDD ? 0.63 : 0.83), zRearTop + 0.02, [1, 1, 1, 1]);
        stroboRear.box(-hw * 0.64, yRoof - 1.55, zFrontTop - 0.04, hw * 0.64, yRoof - 1.43, zFrontTop + 0.05, [1, 1, 1, 1]);

        // Lampu Sein Kiri & Kanan (depan + belakang)
        const blinkL = new MeshBuilder();
        blinkL.box(-hw - 0.02, 0.72, -hl - 0.03, -hw + 0.22, 0.84, -hl + 0.16, [1.0, 0.68, 0.02, 1]);
        blinkL.box(-hw - 0.02, 0.62, hl - 0.16, -hw + 0.22, 0.74, hl + 0.04, [1.0, 0.68, 0.02, 1]);
        const blinkR = new MeshBuilder();
        blinkR.box(hw - 0.22, 0.72, -hl - 0.03, hw + 0.02, 0.84, -hl + 0.16, [1.0, 0.68, 0.02, 1]);
        blinkR.box(hw - 0.22, 0.62, hl - 0.16, hw + 0.02, 0.74, hl + 0.04, [1.0, 0.68, 0.02, 1]);

        const wheelPos = isSDD
            ? [[-hw + 0.08, 0.46, -hl * 0.64], [hw - 0.08, 0.46, -hl * 0.64],
               [-hw + 0.08, 0.46, -hl * 0.34], [hw - 0.08, 0.46, -hl * 0.34],
               [-hw + 0.08, 0.46, hl * 0.58], [hw - 0.08, 0.46, hl * 0.58]]
            : [[-hw + 0.08, 0.46, -hl * 0.58], [hw - 0.08, 0.46, -hl * 0.58],
               [-hw + 0.08, 0.46, hl * 0.58], [hw - 0.08, 0.46, hl * 0.58]];

        return {
            type: 'bus',
            isSDD,
            side: side.build(engine),
            rear: rear.build(engine),
            front: front.build(engine),
            roof: roof.build(engine),
            chrome: chrome.build(engine),
            headLights: headLights.build(engine),
            tailLights: tailLights.build(engine),
            strobo: stroboRear.build(engine),
            blinkL: blinkL.build(engine),
            blinkR: blinkR.build(engine),
            wheelPos,
            wheelR: 0.46,
            wheelW: 0.30
        };
    }

    /* ---------- 3. Mobil Sculpted 3D (Sedan, MPV/SUV, Sport GT, Ferrari) ---------- */
    function buildCarModel(engine, kind, w, len, h) {
        const hw = w * 0.5;
        const hl = len * 0.5;
        const isFerrari = kind === 'ferrari';
        const isSport = kind === 'sport' || isFerrari;
        const isSUV = kind === 'suv' || kind === 'family';

        const body = new MeshBuilder();
        const glass = new MeshBuilder();
        const trim = new MeshBuilder();
        const headL = new MeshBuilder();
        const tailL = new MeshBuilder();

        const y0 = isFerrari ? 0.18 : (isSport ? 0.24 : 0.30);
        const waist = isFerrari ? h * 0.62 : (isSport ? h * 0.58 : h * 0.52);

        // Profil aerodinamis dari belakang (-hl) ke depan (+hl)
        body.extrudeProfile([
            { z: -hl, yBot: y0 + 0.08, yTop: waist - 0.04, wBot: hw * 0.94, wTop: hw * 0.92 },
            { z: -hl * 0.85, yBot: y0, yTop: waist, wBot: hw, wTop: hw * 0.98 },
            { z: hl * 0.52, yBot: y0, yTop: waist, wBot: hw, wTop: hw * 0.98 },
            { z: hl * 0.88, yBot: y0, yTop: waist - (isFerrari ? 0.24 : isSport ? 0.18 : 0.12), wBot: hw * 0.98, wTop: hw * 0.92 },
            { z: hl, yBot: y0 + 0.04, yTop: waist - (isFerrari ? 0.34 : isSport ? 0.26 : 0.20), wBot: hw * 0.90, wTop: hw * 0.84 }
        ]);

        // Kabin kaca sculpted (menyempit ke atap)
        const cBack = isSUV ? -hl * 0.84 : (isFerrari ? -hl * 0.58 : -hl * 0.66);
        const cBackTop = isSUV ? -hl * 0.72 : (isFerrari ? -hl * 0.26 : -hl * 0.36);
        const cFrontTop = isSUV ? hl * 0.24 : hl * 0.18;
        const cFront = isSUV ? hl * 0.52 : (isFerrari ? hl * 0.52 : hl * 0.48);

        // Atap cat sewarna bodi
        body.quad([-hw * 0.78, h, cBackTop], [hw * 0.78, h, cBackTop], [hw * 0.78, h, cFrontTop], [-hw * 0.78, h, cFrontTop]);
        // Kaca depan, belakang & samping mengkilap gelap
        glass.extrudeProfile([
            { z: cBack, yBot: waist - 0.02, yTop: waist, wBot: hw * 0.92, wTop: hw * 0.92 },
            { z: cBackTop, yBot: waist - 0.02, yTop: h - 0.02, wBot: hw * 0.92, wTop: hw * 0.77 },
            { z: cFrontTop, yBot: waist - 0.02, yTop: h - 0.02, wBot: hw * 0.92, wTop: hw * 0.77 },
            { z: cFront, yBot: waist - 0.02, yTop: waist, wBot: hw * 0.92, wTop: hw * 0.90 }
        ], [0.06, 0.13, 0.24, 1]);

        // Bumper bawah, grille, spion & knalpot
        trim.box(-hw * 0.96, y0 - 0.02, -hl - 0.04, hw * 0.96, y0 + 0.24, -hl + 0.14, [0.12, 0.14, 0.18, 1]);
        trim.box(-hw * 0.62, y0 + 0.10, hl - 0.04, hw * 0.62, waist - 0.24, hl + 0.04, [0.09, 0.11, 0.15, 1]);
        // Spion samping
        trim.box(-hw - 0.18, waist + 0.04, cFront - 0.38, -hw + 0.02, waist + 0.18, cFront - 0.18, [0.14, 0.16, 0.22, 1]);
        trim.box(hw - 0.02, waist + 0.04, cFront - 0.38, hw + 0.18, waist + 0.18, cFront - 0.18, [0.14, 0.16, 0.22, 1]);
        // Plat nomor belakang
        trim.box(-0.28, y0 + 0.26, -hl - 0.03, 0.28, y0 + 0.44, -hl + 0.02, [0.92, 0.94, 0.96, 1]);

        if (isFerrari) {
            // Front splitter karbon, side air-intake vents & diffuser knalpot 4 pipa khas Ferrari
            trim.box(-hw * 1.01, y0 - 0.03, hl * 0.78, hw * 1.01, y0 + 0.06, hl + 0.09, [0.08, 0.09, 0.12, 1]);
            trim.box(-hw * 1.01, y0 - 0.02, -hl * 0.60, -hw * 0.92, y0 + 0.10, hl * 0.56, [0.08, 0.09, 0.12, 1]);
            trim.box(hw * 0.92, y0 - 0.02, -hl * 0.60, hw * 1.01, y0 + 0.10, hl * 0.56, [0.08, 0.09, 0.12, 1]);
            // Air intake samping karbon
            trim.box(-hw - 0.01, waist - 0.30, -hl * 0.46, -hw + 0.08, waist - 0.04, -hl * 0.12, [0.07, 0.08, 0.11, 1]);
            trim.box(hw - 0.08, waist - 0.30, -hl * 0.46, hw + 0.01, waist - 0.04, -hl * 0.12, [0.07, 0.08, 0.11, 1]);
            // Kaca mesin V8 belakang + kisi karbon
            trim.box(-hw * 0.48, waist - 0.02, -hl * 0.86, hw * 0.48, waist + 0.03, cBack, [0.10, 0.11, 0.14, 1]);
            // Sayap aero karbon belakang
            trim.box(-hw * 0.98, waist + 0.20, -hl * 0.98, hw * 0.98, waist + 0.27, -hl * 0.74, [0.09, 0.10, 0.13, 1]);
            trim.box(-hw * 0.54, waist - 0.02, -hl * 0.92, -hw * 0.46, waist + 0.20, -hl * 0.80, [0.10, 0.11, 0.15, 1]);
            trim.box(hw * 0.46, waist - 0.02, -hl * 0.92, hw * 0.54, waist + 0.20, -hl * 0.80, [0.10, 0.11, 0.15, 1]);
            // Emblem perisai kuning Scuderia + strip balap kuning-emas
            trim.box(-hw - 0.015, waist - 0.10, cFront - 0.12, -hw + 0.02, waist, cFront + 0.02, [1.0, 0.86, 0.08, 1]);
            trim.box(hw - 0.02, waist - 0.10, cFront - 0.12, hw + 0.015, waist, cFront + 0.02, [1.0, 0.86, 0.08, 1]);
            trim.box(-0.07, h + 0.012, cBackTop, 0.07, h + 0.022, cFrontTop, [1.0, 0.86, 0.08, 1]);
            trim.box(-0.07, waist - 0.16, cFront, 0.07, waist - 0.01, hl * 0.90, [1.0, 0.86, 0.08, 1]);
            // Quad exhaust krom di diffuser belakang
            for (const ex of [-0.56, -0.40, 0.40, 0.56]) {
                trim.box(ex - 0.05, y0 + 0.04, -hl - 0.08, ex + 0.05, y0 + 0.14, -hl + 0.04, [0.78, 0.82, 0.88, 1]);
            }
        } else if (isSport) {
            // Spoiler Sayap GT Karbon + Striping Putih + Diffuser
            trim.box(-hw * 0.96, waist + 0.24, -hl * 0.96, hw * 0.96, waist + 0.32, -hl * 0.72, [0.10, 0.11, 0.15, 1]);
            trim.box(-hw * 0.56, waist - 0.04, -hl * 0.90, -hw * 0.46, waist + 0.24, -hl * 0.78, [0.12, 0.14, 0.18, 1]);
            trim.box(hw * 0.46, waist - 0.04, -hl * 0.90, hw * 0.56, waist + 0.24, -hl * 0.78, [0.12, 0.14, 0.18, 1]);
            // Dual racing stripes putih di atap & kap mesin
            trim.box(-0.22, h + 0.015, cBackTop, -0.06, h + 0.025, cFrontTop, [0.95, 0.96, 0.98, 1]);
            trim.box(0.06, h + 0.015, cBackTop, 0.22, h + 0.025, cFrontTop, [0.95, 0.96, 0.98, 1]);
            trim.box(-0.22, waist - 0.12, cFront, -0.06, waist - 0.01, hl * 0.88, [0.95, 0.96, 0.98, 1]);
            trim.box(0.06, waist - 0.12, cFront, 0.22, waist - 0.01, hl * 0.88, [0.95, 0.96, 0.98, 1]);
        } else if (isSUV) {
            // Roof rail perak MPV/SUV
            trim.box(-hw * 0.68, h, cBackTop + 0.15, -hw * 0.60, h + 0.08, cFrontTop - 0.1, [0.78, 0.82, 0.88, 1]);
            trim.box(hw * 0.60, h, cBackTop + 0.15, hw * 0.68, h + 0.08, cFrontTop - 0.1, [0.78, 0.82, 0.88, 1]);
        }

        // Lampu depan & lampu belakang LED
        headL.box(-hw * 0.88, waist - 0.28, hl - 0.06, -hw * 0.48, waist - 0.12, hl + 0.03, [1, 0.97, 0.86, 1]);
        headL.box(hw * 0.48, waist - 0.28, hl - 0.06, hw * 0.88, waist - 0.12, hl + 0.03, [1, 0.97, 0.86, 1]);
        if (isFerrari) {
            // Quad LED lampu belakang bulat ikonik Ferrari
            for (const tx of [-hw * 0.82, -hw * 0.56, hw * 0.56, hw * 0.82]) {
                tailL.box(tx - 0.09, waist - 0.24, -hl - 0.04, tx + 0.09, waist - 0.08, -hl + 0.04, [1, 0.10, 0.12, 1]);
            }
        } else {
            tailL.box(-hw * 0.90, waist - 0.24, -hl - 0.04, -hw * 0.46, waist - 0.08, -hl + 0.04, [1, 0.10, 0.12, 1]);
            tailL.box(hw * 0.46, waist - 0.24, -hl - 0.04, hw * 0.90, waist - 0.08, -hl + 0.04, [1, 0.10, 0.12, 1]);
            if (isSport) {
                tailL.box(-hw * 0.46, waist - 0.20, -hl - 0.04, hw * 0.46, waist - 0.14, -hl + 0.02, [1, 0.10, 0.12, 1]);
            }
        }

        const blinkL = new MeshBuilder();
        blinkL.box(-hw - 0.01, waist - 0.24, -hl - 0.04, -hw + 0.24, waist - 0.14, -hl + 0.16, [1.0, 0.68, 0.02, 1]);
        blinkL.box(-hw - 0.01, waist - 0.28, hl - 0.16, -hw + 0.24, waist - 0.16, hl + 0.03, [1.0, 0.68, 0.02, 1]);
        const blinkR = new MeshBuilder();
        blinkR.box(hw - 0.24, waist - 0.24, -hl - 0.04, hw + 0.01, waist - 0.14, -hl + 0.16, [1.0, 0.68, 0.02, 1]);
        blinkR.box(hw - 0.24, waist - 0.28, hl - 0.16, hw + 0.01, waist - 0.16, hl + 0.03, [1.0, 0.68, 0.02, 1]);

        const wr = isSport ? 0.34 : 0.37;
        return {
            type: 'car',
            body: body.build(engine),
            glass: glass.build(engine),
            trim: trim.build(engine),
            headLights: headL.build(engine),
            tailLights: tailL.build(engine),
            blinkL: blinkL.build(engine),
            blinkR: blinkR.build(engine),
            wheelPos: [
                [-hw + 0.08, wr, -hl * 0.58], [hw - 0.08, wr, -hl * 0.58],
                [-hw + 0.08, wr, hl * 0.58], [hw - 0.08, wr, hl * 0.58]
            ],
            wheelR: wr,
            wheelW: 0.24
        };
    }

    /* ---------- 4. Truk Pantura 3D ---------- */
    function buildTruckModel(engine) {
        const hw = 1.24, hl = 4.6, h = 3.35;
        const cab = new MeshBuilder();
        const glass = new MeshBuilder();
        const box = new MeshBuilder();
        const trim = new MeshBuilder();
        const headL = new MeshBuilder();
        const tailL = new MeshBuilder();

        // Kepala truk cab-over depan
        cab.frustum(-hw * 0.94, 0.48, hl * 0.42, hw * 0.94, h * 0.82, hl, -hw * 0.88, hw * 0.88, hl * 0.44, hl - 0.24);
        glass.quad([hw * 0.82, 1.55, hl - 0.10], [-hw * 0.82, 1.55, hl - 0.10], [-hw * 0.80, h * 0.76, hl - 0.22], [hw * 0.80, h * 0.76, hl - 0.22], null, null, null, null, [0.08, 0.16, 0.28, 1]);
        // Kontainer kargo belakang (UV penuh untuk truckBoxTex)
        box.box(-hw, 0.86, -hl, hw, h, hl * 0.38);
        // Sasis, bumper besi & tangki
        trim.box(-hw * 0.88, 0.44, -hl, hw * 0.88, 0.86, hl * 0.42, [0.14, 0.16, 0.20, 1]);
        trim.box(-hw * 0.96, 0.42, -hl - 0.08, hw * 0.96, 0.66, -hl + 0.06, [0.18, 0.20, 0.25, 1]);
        trim.box(-hw * 0.96, 0.42, hl - 0.06, hw * 0.96, 0.74, hl + 0.06, [0.76, 0.80, 0.86, 1]);

        headL.box(-hw * 0.86, 0.56, hl - 0.02, -hw * 0.52, 0.78, hl + 0.07, [1, 0.95, 0.82, 1]);
        headL.box(hw * 0.52, 0.56, hl - 0.02, hw * 0.86, 0.78, hl + 0.07, [1, 0.95, 0.82, 1]);
        tailL.box(-hw * 0.88, 0.48, -hl - 0.10, -hw * 0.54, 0.64, -hl - 0.02, [1, 0.12, 0.12, 1]);
        tailL.box(hw * 0.54, 0.48, -hl - 0.10, hw * 0.88, 0.64, -hl - 0.02, [1, 0.12, 0.12, 1]);

        return {
            type: 'truck',
            cab: cab.build(engine),
            glass: glass.build(engine),
            cargo: box.build(engine),
            trim: trim.build(engine),
            headLights: headL.build(engine),
            tailLights: tailL.build(engine),
            wheelPos: [
                [-hw + 0.14, 0.46, -hl * 0.72], [hw - 0.14, 0.46, -hl * 0.72],
                [-hw + 0.14, 0.46, -hl * 0.42], [hw - 0.14, 0.46, -hl * 0.42],
                [-hw + 0.14, 0.46, hl * 0.68], [hw - 0.14, 0.46, hl * 0.68]
            ],
            wheelR: 0.46,
            wheelW: 0.30
        };
    }

    /* ---------- 5. Motor + Pengendara & Kerucut Jalan 3D ---------- */
    function buildMotoModel(engine) {
        const body = new MeshBuilder();
        const rider = new MeshBuilder();
        const helm = new MeshBuilder();
        const headL = new MeshBuilder();
        const tailL = new MeshBuilder();

        body.box(-0.18, 0.36, -0.78, 0.18, 0.84, 0.68, [0.16, 0.18, 0.24, 1]);
        body.box(-0.42, 0.84, 0.44, 0.42, 0.92, 0.54, [0.7, 0.74, 0.8, 1]); // setang
        rider.frustum(-0.28, 0.82, -0.24, 0.28, 1.46, 0.18, -0.22, 0.22, -0.14, 0.24);
        helm.sphere(0, 1.66, 0.06, 0.19, 0.21, 0.22, 8, 10, [0.94, 0.96, 0.98, 1]);
        headL.box(-0.12, 0.72, 0.62, 0.12, 0.90, 0.74, [1, 0.97, 0.86, 1]);
        tailL.box(-0.10, 0.66, -0.82, 0.10, 0.78, -0.74, [1, 0.14, 0.14, 1]);

        return {
            type: 'moto',
            body: body.build(engine),
            rider: rider.build(engine),
            helm: helm.build(engine),
            headLights: headL.build(engine),
            tailLights: tailL.build(engine),
            wheelPos: [[0, 0.30, -0.74], [0, 0.30, 0.74]],
            wheelR: 0.30,
            wheelW: 0.14
        };
    }

    /* ---------- 5b. Ambulance Racing 3D (Lightbar Merah-Biru) ---------- */
    function buildAmbulanceModel(engine) {
        const hw = 1.08, hl = 2.75, h = 2.45;
        const yBot = 0.36;
        const yRoof = h - 0.14;
        const zFrontTop = hl - 0.45;

        const side = new MeshBuilder();
        side.quad([hw, yBot, -hl], [hw, yBot, hl], [hw * 0.94, yRoof, zFrontTop], [hw * 0.94, yRoof, -hl + 0.08], [0, 0], [1, 0], [1, 1], [0, 1]);
        side.quad([-hw, yBot, hl], [-hw, yBot, -hl], [-hw * 0.94, yRoof, -hl + 0.08], [-hw * 0.94, yRoof, zFrontTop], [0, 0], [1, 0], [1, 1], [0, 1]);

        const rear = new MeshBuilder();
        rear.quad([-hw, yBot, -hl], [hw, yBot, -hl], [hw * 0.94, yRoof, -hl + 0.08], [-hw * 0.94, yRoof, -hl + 0.08], [0, 0], [1, 0], [1, 1], [0, 1]);

        const front = new MeshBuilder();
        front.quad([hw, yBot, hl], [-hw, yBot, hl], [-hw * 0.94, yRoof, zFrontTop], [hw * 0.94, yRoof, zFrontTop], [0, 0], [1, 0], [1, 1], [0, 1]);

        const roof = new MeshBuilder();
        roof.quad([-hw * 0.94, yRoof, -hl + 0.08], [hw * 0.94, yRoof, -hl + 0.08], [hw * 0.94, yRoof, zFrontTop], [-hw * 0.94, yRoof, zFrontTop], null, null, null, null, [0.95, 0.97, 0.99, 1]);
        roof.box(-hw * 0.72, yRoof, hl * 0.45, hw * 0.72, h + 0.04, hl * 0.68, [0.16, 0.19, 0.26, 1]);

        // Rotator Sirine Merah & Biru di atap!
        const rotRed = new MeshBuilder();
        rotRed.box(-hw * 0.72, yRoof + 0.04, hl * 0.46, -0.06, h + 0.16, hl * 0.67, [1.0, 0.12, 0.18, 1]);
        const rotBlue = new MeshBuilder();
        rotBlue.box(0.06, yRoof + 0.04, hl * 0.46, hw * 0.72, h + 0.16, hl * 0.67, [0.12, 0.56, 1.0, 1]);

        const headL = new MeshBuilder();
        headL.box(-hw * 0.86, 0.62, hl - 0.04, -hw * 0.48, 0.88, hl + 0.05, [1, 0.98, 0.88, 1]);
        headL.box(hw * 0.48, 0.62, hl - 0.04, hw * 0.86, 0.88, hl + 0.05, [1, 0.98, 0.88, 1]);
        const tailL = new MeshBuilder();
        tailL.box(-hw * 0.88, 0.72, -hl - 0.04, -hw * 0.58, 1.12, -hl + 0.03, [1, 0.12, 0.14, 1]);
        tailL.box(hw * 0.58, 0.72, -hl - 0.04, hw * 0.88, 1.12, -hl + 0.03, [1, 0.12, 0.14, 1]);

        return {
            type: 'ambulance',
            side: side.build(engine),
            rear: rear.build(engine),
            front: front.build(engine),
            roof: roof.build(engine),
            rotRed: rotRed.build(engine),
            rotBlue: rotBlue.build(engine),
            headLights: headL.build(engine),
            tailLights: tailL.build(engine),
            wheelPos: [
                [-hw + 0.08, 0.38, -hl * 0.58], [hw - 0.08, 0.38, -hl * 0.58],
                [-hw + 0.08, 0.38, hl * 0.58], [hw - 0.08, 0.38, hl * 0.58]
            ],
            wheelR: 0.38,
            wheelW: 0.24
        };
    }

    function buildConeModel(engine) {
        const base = new MeshBuilder();
        base.box(-0.44, 0, -0.44, 0.44, 0.10, 0.44, [0.12, 0.13, 0.16, 1]);
        const orange = new MeshBuilder();
        orange.cylinderY(0, 0.10, 0.46, 0, 0.34, 0.24, 12, [1.0, 0.40, 0.08, 1]);
        orange.cylinderY(0, 0.66, 1.04, 0, 0.18, 0.08, 12, [1.0, 0.40, 0.08, 1]);
        const stripe = new MeshBuilder();
        stripe.cylinderY(0, 0.46, 0.66, 0, 0.24, 0.18, 12, [0.98, 0.98, 1.0, 1]);
        return { base: base.build(engine), orange: orange.build(engine), stripe: stripe.build(engine) };
    }

    /* ---------- 6. Jalan Tol, Rumput, Kerb & Guardrail Kontinu ---------- */
    function buildHighwayRibbons(engine, roadHalf) {
        const zStart = -24, zEnd = 256, segs = 76;
        const dz = (zEnd - zStart) / segs;

        const road = new MeshBuilder();
        const grass = new MeshBuilder();
        const kerb = new MeshBuilder();
        const rail = new MeshBuilder();
        const shoulder = new MeshBuilder();

        for (let i = 0; i < segs; i++) {
            const z0 = zStart + i * dz;
            const z1 = z0 + dz;
            const v0 = z0 / 28, v1 = z1 / 28;
            // Aspal 4 lajur
            road.quad(
                [-roadHalf, 0, z0], [roadHalf, 0, z0], [roadHalf, 0, z1], [-roadHalf, 0, z1],
                [0, v0], [1, v0], [1, v1], [0, v1]
            );
            // Kerb merah-putih terangkat
            const k0 = roadHalf, k1 = roadHalf + 0.55;
            const kv0 = z0 / 7, kv1 = z1 / 7;
            kerb.quad([-k1, 0.12, z0], [-k0, 0.12, z0], [-k0, 0.12, z1], [-k1, 0.12, z1], [0, kv0], [1, kv0], [1, kv1], [0, kv1]);
            kerb.quad([k0, 0.12, z0], [k1, 0.12, z0], [k1, 0.12, z1], [k0, 0.12, z1], [0, kv0], [1, kv0], [1, kv1], [0, kv1]);
            // Sisi dalam kerb
            kerb.quad([-k0, 0, z0], [-k0, 0, z1], [-k0, 0.12, z1], [-k0, 0.12, z0], [0, kv0], [0, kv1], [1, kv1], [1, kv0]);
            kerb.quad([k0, 0, z1], [k0, 0, z0], [k0, 0.12, z0], [k0, 0.12, z1], [0, kv1], [0, kv0], [1, kv0], [1, kv1]);

            // Bahu jalan beton/kerikil
            const s1 = roadHalf + 2.8;
            shoulder.quad([-s1, 0.04, z0], [-k1, 0.04, z0], [-k1, 0.04, z1], [-s1, 0.04, z1], [0, v0], [1, v0], [1, v1], [0, v1], [0.28, 0.27, 0.25, 1]);
            shoulder.quad([k1, 0.04, z0], [s1, 0.04, z0], [s1, 0.04, z1], [k1, 0.04, z1], [0, v0], [1, v0], [1, v1], [0, v1], [0.28, 0.27, 0.25, 1]);

            // Rumput & persawahan kiri-kanan luas
            const gOut = 155;
            const gv0 = z0 / 26, gv1 = z1 / 26;
            grass.quad([-gOut, -0.05, z0], [-s1, 0.02, z0], [-s1, 0.02, z1], [-gOut, -0.05, z1], [0, gv0], [6, gv0], [6, gv1], [0, gv1]);
            grass.quad([s1, 0.02, z0], [gOut, -0.05, z0], [gOut, -0.05, z1], [s1, 0.02, z1], [0, gv0], [6, gv0], [6, gv1], [0, gv1]);

            // Guardrail baja W-beam 3D di kedua bahu jalan
            const gx = roadHalf + 2.55;
            const rCol = [0.76, 0.80, 0.86, 1];
            // Balok horizontal sisi menghadap jalan + atas
            rail.quad([-gx, 0.48, z0], [-gx, 0.48, z1], [-gx, 0.80, z1], [-gx, 0.80, z0], null, null, null, null, rCol);
            rail.quad([-gx - 0.12, 0.80, z0], [-gx, 0.80, z0], [-gx, 0.80, z1], [-gx - 0.12, 0.80, z1], null, null, null, null, rCol);
            rail.quad([gx, 0.48, z1], [gx, 0.48, z0], [gx, 0.80, z0], [gx, 0.80, z1], null, null, null, null, rCol);
            rail.quad([gx, 0.80, z0], [gx + 0.12, 0.80, z0], [gx + 0.12, 0.80, z1], [gx, 0.80, z1], null, null, null, null, rCol);
        }

        return {
            road: road.build(engine),
            kerb: kerb.build(engine),
            shoulder: shoulder.build(engine),
            grass: grass.build(engine),
            rail: rail.build(engine)
        };
    }

    /* ---------- 7. Properti Pinggir Tol 3D (Palem, Pohon, Lampu, Gerbang Tol, Gunung) ---------- */
    function buildProps(engine, roadHalf) {
        // Pohon Kelapa 3D melengkung dengan 7 pelepah daun 3D
        const palmTrunk = new MeshBuilder();
        let ox = 0;
        for (let s = 0; s < 5; s++) {
            const y0 = s * 1.45, y1 = (s + 1) * 1.45;
            const nx = ox + s * 0.14;
            palmTrunk.cylinderY(ox, y0, y1, 0, 0.28 - s * 0.03, 0.25 - s * 0.03, 7, [0.42, 0.29, 0.19, 1]);
            ox = nx;
        }
        const palmLeaf = new MeshBuilder();
        const topY = 7.25;
        for (let f = 0; f < 7; f++) {
            const ang = (f / 7) * TAU;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const px = -sa, pz = ca;
            // 2 segmen melengkung per pelepah
            const p0 = [ox, topY, 0];
            const p1 = [ox + ca * 1.6, topY + 0.55, sa * 1.6];
            const p2 = [ox + ca * 3.1, topY - 0.45, sa * 3.1];
            const w1 = 0.46, w2 = 0.22;
            const cL = [0.16, 0.52, 0.22, 1];
            palmLeaf.quad(
                [p0[0] - px * 0.14, p0[1], p0[2] - pz * 0.14],
                [p0[0] + px * 0.14, p0[1], p0[2] + pz * 0.14],
                [p1[0] + px * w1, p1[1], p1[2] + pz * w1],
                [p1[0] - px * w1, p1[1], p1[2] - pz * w1],
                null, null, null, null, cL
            );
            palmLeaf.quad(
                [p1[0] - px * w1, p1[1], p1[2] - pz * w1],
                [p1[0] + px * w1, p1[1], p1[2] + pz * w1],
                [p2[0] + px * w2, p2[1], p2[2] + pz * w2],
                [p2[0] - px * w2, p2[1], p2[2] - pz * w2],
                null, null, null, null, [0.12, 0.42, 0.18, 1]
            );
        }

        // Pohon Tropis Rimbun 3D (batang + 5 gugus dedaunan bulat halus)
        const treeTrunk = new MeshBuilder();
        treeTrunk.cylinderY(0, 0, 3.2, 0, 0.34, 0.20, 7, [0.36, 0.24, 0.16, 1]);
        const treeCrown = new MeshBuilder();
        treeCrown.sphere(0, 4.2, 0, 2.0, 1.8, 2.0, 7, 9, [0.14, 0.44, 0.20, 1]);
        treeCrown.sphere(-1.1, 3.6, 0.5, 1.3, 1.2, 1.3, 6, 8, [0.12, 0.38, 0.18, 1]);
        treeCrown.sphere(1.1, 3.7, -0.4, 1.35, 1.25, 1.35, 6, 8, [0.18, 0.50, 0.22, 1]);
        treeCrown.sphere(0.2, 5.2, 0.2, 1.35, 1.2, 1.35, 6, 8, [0.22, 0.56, 0.26, 1]);

        // Lampu Jalan Tol 3D
        const lampPole = new MeshBuilder();
        lampPole.cylinderY(0, 0, 6.8, 0, 0.14, 0.08, 7, [0.64, 0.69, 0.76, 1]);
        lampPole.box(-0.08, 6.6, -0.08, 2.3, 6.76, 0.08, [0.64, 0.69, 0.76, 1]); // lengan mengarah +X (dirotasi untuk sisi kanan)
        lampPole.box(1.9, 6.46, -0.22, 2.55, 6.64, 0.22, [0.25, 0.28, 0.34, 1]);
        const lampBulb = new MeshBuilder();
        lampBulb.box(1.96, 6.38, -0.16, 2.50, 6.48, 0.16, [1.0, 0.90, 0.65, 1]);

        // Gerbang / Gantry Penunjuk Jalan Tol 3D melintang 4 lajur
        const span = roadHalf + 2.4;
        const gantrySteel = new MeshBuilder();
        gantrySteel.cylinderY(-span, 0, 7.2, 0, 0.32, 0.28, 8, [0.66, 0.72, 0.78, 1]);
        gantrySteel.cylinderY(span, 0, 7.2, 0, 0.32, 0.28, 8, [0.66, 0.72, 0.78, 1]);
        gantrySteel.box(-span, 6.6, -0.26, span, 7.05, 0.26, [0.58, 0.64, 0.72, 1]);
        gantrySteel.box(-span, 5.55, -0.18, span, 5.80, 0.18, [0.52, 0.58, 0.66, 1]);
        for (let bx = -span + 1.5; bx < span; bx += 2.2) {
            gantrySteel.box(bx - 0.08, 5.80, -0.14, bx + 0.08, 6.60, 0.14, [0.52, 0.58, 0.66, 1]);
        }
        // Dua papan hijau depan (menghadap -Z ke pengemudi)
        const gantrySignL = new MeshBuilder();
        gantrySignL.quad([-5.8, 5.15, -0.32], [-0.4, 5.15, -0.32], [-0.4, 7.25, -0.32], [-5.8, 7.25, -0.32], [0, 0], [1, 0], [1, 1], [0, 1]);
        const gantrySignR = new MeshBuilder();
        gantrySignR.quad([0.4, 5.15, -0.32], [5.8, 5.15, -0.32], [5.8, 7.25, -0.32], [0.4, 7.25, -0.32], [0, 0], [1, 0], [1, 1], [0, 1]);

        // Gunung Berapi Nusantara jauh di cakrawala (3D Cone Peaks)
        const mountain = new MeshBuilder();
        const peaks = [
            [-95, 225, 62, 76], [85, 232, 54, 70], [-28, 240, 44, 65],
            [165, 215, 48, 66], [-170, 210, 50, 68]
        ];
        for (const [mx, mz, mh, mr] of peaks) {
            mountain.cylinderY(mx, -4, mh, mz, mr, 4.5, 10, [0.16, 0.24, 0.30, 1]);
        }

        // Pickups 3D (Koin, Jerigen Bensin, Nitro, Nyawa)
        const coin = new MeshBuilder();
        coin.cylinderY(0, -0.12, 0.12, 0, 0.55, 0.55, 14, [1.0, 0.80, 0.15, 1]);

        const fuel = new MeshBuilder();
        fuel.box(-0.36, 0, -0.22, 0.36, 0.78, 0.22, [0.92, 0.16, 0.18, 1]);
        fuel.box(-0.18, 0.78, -0.10, 0.24, 0.94, 0.10, [0.95, 0.85, 0.2, 1]);

        const nitro = new MeshBuilder();
        nitro.cylinderY(0, 0, 0.95, 0, 0.26, 0.26, 10, [0.05, 0.85, 0.96, 1]);

        const heart = new MeshBuilder();
        heart.sphere(-0.22, 0.55, 0, 0.28, 0.28, 0.20, 7, 8, [1.0, 0.28, 0.52, 1]);
        heart.sphere(0.22, 0.55, 0, 0.28, 0.28, 0.20, 7, 8, [1.0, 0.28, 0.52, 1]);
        heart.cylinderY(0, 0.08, 0.52, 0, 0.04, 0.42, 8, [1.0, 0.28, 0.52, 1]);

        return {
            palmTrunk: palmTrunk.build(engine),
            palmLeaf: palmLeaf.build(engine),
            treeTrunk: treeTrunk.build(engine),
            treeCrown: treeCrown.build(engine),
            lampPole: lampPole.build(engine),
            lampBulb: lampBulb.build(engine),
            gantrySteel: gantrySteel.build(engine),
            gantrySignL: gantrySignL.build(engine),
            gantrySignR: gantrySignR.build(engine),
            mountain: mountain.build(engine),
            coin: coin.build(engine),
            fuel: fuel.build(engine),
            nitro: nitro.build(engine),
            heart: heart.build(engine)
        };
    }

    /* ---------- 8. Garasi Showroom 3D Realistis ---------- */
    function buildGarageHall(engine) {
        const floor = new MeshBuilder();
        // Lantai epoxy semi-transparan agar pantulan mirror bus di bawahnya terlihat realistis!
        floor.quad([-22, 0, -22], [22, 0, -22], [22, 0, 22], [-22, 0, 22], [0, 0], [6, 0], [6, 6], [0, 6], [1, 1, 1, 0.82]);

        // Cincin lampu neon turntable
        const ring = new MeshBuilder();
        const segs = 40, rIn = 5.35, rOut = 5.65;
        for (let i = 0; i < segs; i++) {
            const a0 = (i / segs) * TAU, a1 = ((i + 1) / segs) * TAU;
            const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
            ring.quad(
                [c0 * rIn, 0.025, s0 * rIn], [c0 * rOut, 0.025, s0 * rOut],
                [c1 * rOut, 0.025, s1 * rOut], [c1 * rIn, 0.025, s1 * rIn],
                null, null, null, null, [1.0, 0.74, 0.10, 1]
            );
        }

        // Dinding & Pilar Industrial Showroom PO Nusantara
        const walls = new MeshBuilder();
        walls.box(-20, 0, 14, 20, 11, 15, [0.11, 0.14, 0.21, 1]);
        walls.box(-20, 0, -20, -19, 11, 15, [0.09, 0.12, 0.18, 1]);
        walls.box(19, 0, -20, 20, 11, 15, [0.09, 0.12, 0.18, 1]);
        // Pilar baja + balok atap
        for (const px of [-14, -6, 6, 14]) {
            walls.box(px - 0.45, 0, 13.2, px + 0.45, 10.5, 14.2, [0.22, 0.26, 0.34, 1]);
        }
        walls.box(-19, 9.2, -16, 19, 9.8, 14.5, [0.08, 0.10, 0.15, 1]);

        // Lampu Studio LED Garasi di langit-langit
        const studioLights = new MeshBuilder();
        for (const lx of [-5.5, 0, 5.5]) {
            studioLights.box(lx - 0.35, 8.85, -5.0, lx + 0.35, 9.15, 5.0, [0.92, 0.97, 1.0, 1]);
        }
        // Strip aksen cyan di dinding belakang
        studioLights.box(-16, 4.6, 13.85, 16, 4.82, 13.98, [0.0, 0.88, 0.82, 1]);

        return {
            floor: floor.build(engine),
            ring: ring.build(engine),
            walls: walls.build(engine),
            studioLights: studioLights.build(engine)
        };
    }

    function createLibrary(engine, roadHalf) {
        const T = BR.textures3d;
        const tex = {
            road: engine.uploadTexture(T.createRoadTexture(), { repeat: true, aniso: true }),
            grass: engine.uploadTexture(T.createGrassTexture(), { repeat: true, aniso: true }),
            kerb: engine.uploadTexture(T.createKerbTexture(), { repeat: true, aniso: true }),
            garageFloor: engine.uploadTexture(T.createGarageFloorTexture(), { repeat: true, aniso: true }),
            wheel: engine.uploadTexture(T.createWheelTexture(), { repeat: false }),
            glow: engine.uploadTexture(T.createGlowSprite(), { repeat: false, mipmap: false }),
            smoke: engine.uploadTexture(T.createSmokeSprite(), { repeat: false, mipmap: false }),
            busSide: {}, busRear: {}, busFront: {},
            sddSide: {}, sddRear: {}, sddFront: {},
            ambSide: engine.uploadTexture(T.createAmbulanceSideTexture(), { aniso: true }),
            ambRear: engine.uploadTexture(T.createAmbulanceRearTexture(), { aniso: true }),
            ambFront: engine.uploadTexture(T.createAmbulanceFrontTexture(), { aniso: true }),
            truckBox: {},
            tollSigns: [
                [engine.uploadTexture(T.createTollSignTexture('JALUR KIRI (SEARAH)', '↑ SENTUL CITY 18 KM')),
                 engine.uploadTexture(T.createTollSignTexture('JALUR KANAN', '↓ LAWAN ARAH!'))],
                [engine.uploadTexture(T.createTollSignTexture('JONGGOL → SENTUL', '↑ SENTUL CITY')),
                 engine.uploadTexture(T.createTollSignTexture('HATI-HATI NGEBLONG', '↓ ARAH BERLAWANAN'))],
                [engine.uploadTexture(T.createTollSignTexture('REST AREA KM 57', '↑ SPBU • KOPI')),
                 engine.uploadTexture(T.createTollSignTexture('LAJUR KANAN', '↓ AWAS KENDARAAN'))]
            ]
        };

        for (const liv of T.LIVERY_ORDER) {
            tex.busSide[liv] = engine.uploadTexture(T.createBusSideTexture(liv, false), { aniso: true });
            tex.busRear[liv] = engine.uploadTexture(T.createBusRearTexture(liv, false, T.VEHICLES.bus.plate), { aniso: true });
            tex.busFront[liv] = engine.uploadTexture(T.createBusFrontTexture(liv, false, T.VEHICLES.bus.plate), { aniso: true });

            tex.sddSide[liv] = engine.uploadTexture(T.createBusSideTexture(liv, true), { aniso: true });
            tex.sddRear[liv] = engine.uploadTexture(T.createBusRearTexture(liv, true, T.VEHICLES.sdd.plate), { aniso: true });
            tex.sddFront[liv] = engine.uploadTexture(T.createBusFrontTexture(liv, true, T.VEHICLES.sdd.plate), { aniso: true });
        }

        const truckCols = ['#c0392b', '#2c3e50', '#27ae60', '#d35400'];
        const truckLbls = ['PANTURA CARGO', 'LOGISTIK JAWA', 'EKSPEDISI NUSANTARA', 'MUATAN BERAT'];
        truckCols.forEach((c, i) => {
            tex.truckBox[c] = engine.uploadTexture(T.createTruckBoxTexture(c, truckLbls[i]), { aniso: true });
        });

        const vehicles = {
            bus: buildBusModel(engine, T.VEHICLES.bus),
            sdd: buildBusModel(engine, T.VEHICLES.sdd),
            family: buildCarModel(engine, 'family', T.VEHICLES.family.w, T.VEHICLES.family.len, T.VEHICLES.family.h),
            sport: buildCarModel(engine, 'sport', T.VEHICLES.sport.w, T.VEHICLES.sport.len, T.VEHICLES.sport.h),
            ferrari: buildCarModel(engine, 'ferrari', T.VEHICLES.ferrari.w, T.VEHICLES.ferrari.len, T.VEHICLES.ferrari.h),
            car: buildCarModel(engine, 'car', 1.92, 4.5, 1.50),
            suv: buildCarModel(engine, 'suv', 2.08, 5.0, 1.86),
            truck: buildTruckModel(engine),
            ambulance: buildAmbulanceModel(engine),
            moto: buildMotoModel(engine),
            cone: buildConeModel(engine)
        };

        return {
            tex,
            wheel: buildWheelMeshes(engine),
            vehicles,
            ribbons: buildHighwayRibbons(engine, roadHalf),
            props: buildProps(engine, roadHalf),
            garage: buildGarageHall(engine)
        };
    }

    BR.models3d = { MeshBuilder, createLibrary };
})();
