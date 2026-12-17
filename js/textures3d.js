/* =========================================================
   BUS RUSH - Procedural High-Res Textures for WebGL 3D
   Menghasilkan tekstur aspal tol, livery PO Jetbus 3+,
   kaca, truk Pantura, papan Gerbang Tol, garasi & partikel.
   ========================================================= */
(() => {
    'use strict';
    const BR = window.BR = window.BR || {};
    const FONT = "'Trebuchet MS','Segoe UI',system-ui,sans-serif";

    const LIVERIES = {
        garuda: { name: 'Garuda Emas', pri: '#f59e0b', pri2: '#d97706', sec: '#7f1d1d', acc: '#fef08a', roof: '#f1f5f9', glow: '#ffd166', po: 'GARUDA TRANS', route: 'SURABAYA - BALI' },
        sinar: { name: 'Sinar Biru', pri: '#1d6ef2', pri2: '#134bc4', sec: '#0b1e4d', acc: '#38bdf8', roof: '#eef5ff', glow: '#4cc9f0', po: 'SINAR PANTURA', route: 'JAKARTA - SOLO' },
        puspa: { name: 'Puspa Merah', pri: '#dc2626', pri2: '#991b1b', sec: '#171923', acc: '#facc15', roof: '#f8fafc', glow: '#ff758f', po: 'PUSPA JAYA', route: 'BANDUNG - MALANG' },
        ratu: { name: 'Ratu Hijau', pri: '#059669', pri2: '#047857', sec: '#063322', acc: '#a3e635', roof: '#ecfdf5', glow: '#4ade80', po: 'RATU WISATA', route: 'JOGJA - BALI' },
        cyber: { name: 'Cyber Malam', pri: '#1e2436', pri2: '#111522', sec: '#090c14', acc: '#00f5d4', roof: '#252c40', glow: '#ff2a85', po: 'CYBER BUS', route: 'TRANS JAWA VIP' }
    };
    const LIVERY_ORDER = ['garuda', 'sinar', 'puspa', 'ratu', 'cyber'];

    const VEHICLES = {
        bus: { name: 'Jetbus 3+ SHD', kind: 'bus', w: 2.55, len: 9.2, h: 3.45, hp: 3, steer: 13.2, max: 1.0, price: 0, color: '#f59e0b', plate: 'B 7788 AF' },
        family: { name: 'MPV Nusantara', kind: 'family', w: 1.96, len: 4.85, h: 1.82, hp: 2, steer: 17.5, max: 1.08, price: 150, color: '#2563eb', plate: 'D 1455 KJ' },
        sport: { name: 'Sedan Sport GT', kind: 'sport', w: 1.96, len: 4.65, h: 1.34, hp: 1, steer: 21.0, max: 1.20, price: 400, color: '#dc2626', plate: 'B 1 GTO' },
        sdd: { name: 'Jetbus SDD Tingkat', kind: 'sdd', w: 2.60, len: 9.8, h: 4.05, hp: 4, steer: 12.4, max: 1.06, price: 650, color: '#1d6ef2', plate: 'L 9999 SD' },
        ferrari: { name: 'Ferrari F8 Rosso', kind: 'ferrari', w: 2.04, len: 4.55, h: 1.20, hp: 2, steer: 23.5, max: 2.21, topKmh: 350, price: 1500, color: '#dc2626', plate: 'B 350 FER' }
    };
    const V_ORDER = ['bus', 'family', 'sport', 'sdd', 'ferrari'];

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
    }

    function rr(ctx, x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    /* ---------- 1. Tekstur Aspal Jalan Tol 4 Lajur ---------- */
    function createRoadTexture() {
        const W = 1024, H = 1024;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');

        // Dasar aspal gelap bertekstur
        ctx.fillStyle = '#2d3139';
        ctx.fillRect(0, 0, W, H);

        // Noise agregat halus aspal
        const img = ctx.getImageData(0, 0, W, H);
        const d = img.data;
        let seed = 1337;
        for (let i = 0; i < d.length; i += 4) {
            seed = (seed * 16807) % 2147483647;
            const n = ((seed & 255) - 128) * 0.16;
            d[i] = Math.max(0, Math.min(255, d[i] + n));
            d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
            d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
        }
        ctx.putImageData(img, 0, 0);

        // Sambungan aspal & jejak ban halus per lajur (4 lajur)
        for (let l = 0; l < 4; l++) {
            const cx = (l + 0.5) * (W / 4);
            for (const off of [-48, 48]) {
                const g = ctx.createLinearGradient(cx + off - 34, 0, cx + off + 34, 0);
                g.addColorStop(0, 'rgba(0,0,0,0)');
                g.addColorStop(0.5, 'rgba(12,14,18,0.28)');
                g.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = g;
                ctx.fillRect(cx + off - 34, 0, 68, H);
            }
        }

        // Retakan / sambungan melintang tipis agar terasa kecepatannya
        ctx.fillStyle = 'rgba(15,18,24,0.22)';
        for (let y = 0; y < H; y += 256) {
            ctx.fillRect(0, y, W, 3);
        }

        // Garis bahu putih solid di tepi kiri & kanan (jalan raya 2 arah Indonesia)
        ctx.fillStyle = 'rgba(241,245,249,0.92)';
        ctx.fillRect(20, 0, 12, H);
        ctx.fillRect(W - 32, 0, 12, H);

        // Garis tepi gelap debu di pinggir luar
        const eL = ctx.createLinearGradient(0, 0, 26, 0);
        eL.addColorStop(0, 'rgba(10,12,16,0.55)');
        eL.addColorStop(1, 'rgba(10,12,16,0)');
        ctx.fillStyle = eL;
        ctx.fillRect(0, 0, 26, H);
        const eR = ctx.createLinearGradient(W, 0, W - 26, 0);
        eR.addColorStop(0, 'rgba(10,12,16,0.55)');
        eR.addColorStop(1, 'rgba(10,12,16,0)');
        ctx.fillStyle = eR;
        ctx.fillRect(W - 26, 0, 26, H);

        // GARIS TENGAH KUNING GANDA (Pemisah 2 lajur kiri searah & 2 lajur kanan lawan arah!)
        const mid = W * 0.5;
        ctx.fillStyle = '#facc15';
        ctx.fillRect(mid - 14, 0, 10, H);
        ctx.fillRect(mid + 4, 0, 10, H);
        // Mata kucing / reflektor median di tengah garis ganda
        for (let y = 64; y < H; y += 256) {
            ctx.fillStyle = '#fef08a';
            ctx.fillRect(mid - 3, y, 6, 14);
        }

        // Marka putus-putus putih pemisah 2 lajur di sisi kiri (W/4) & sisi kanan (3W/4)
        ctx.fillStyle = 'rgba(241,245,249,0.90)';
        for (const lx of [W * 0.25, W * 0.75]) {
            for (let y = 40; y < H; y += 256) {
                ctx.fillRect(lx - 5, y, 10, 118);
            }
        }

        // Panah arah aspal tipis: Lajur kiri (0,1) mengarah maju (atas), Lajur kanan (2,3) lawan arah (bawah)
        const drawRoadArrow = (cx, cy, dirUp) => {
            ctx.save();
            ctx.translate(cx, cy);
            if (!dirUp) ctx.rotate(Math.PI);
            ctx.fillStyle = dirUp ? 'rgba(241,245,249,0.22)' : 'rgba(252,165,165,0.22)';
            ctx.beginPath();
            ctx.moveTo(0, -56);
            ctx.lineTo(28, -16);
            ctx.lineTo(11, -16);
            ctx.lineTo(11, 52);
            ctx.lineTo(-11, 52);
            ctx.lineTo(-11, -16);
            ctx.lineTo(-28, -16);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        };
        drawRoadArrow(W * 0.125, H * 0.5, true);
        drawRoadArrow(W * 0.375, H * 0.5, true);
        drawRoadArrow(W * 0.625, H * 0.5, false);
        drawRoadArrow(W * 0.875, H * 0.5, false);
        return cv;
    }

    /* ---------- 2. Tekstur Rumput / Sawah & Bahu Kerb ---------- */
    function createGrassTexture() {
        const W = 512, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#24582a';
        ctx.fillRect(0, 0, W, H);
        // Strip petak sawah / kebun halus
        ctx.fillStyle = '#1e4b24';
        ctx.fillRect(0, 0, W, H * 0.5);
        for (let i = 0; i < 6000; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(80,150,70,0.16)' : 'rgba(12,32,16,0.18)';
            ctx.fillRect(Math.random() * W, Math.random() * H, 4 + Math.random() * 14, 2 + Math.random() * 6);
        }
        return cv;
    }

    function createKerbTexture() {
        const cv = makeCanvas(64, 256);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(0, 0, 64, 128);
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(0, 128, 64, 128);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(0, 0, 8, 256);
        ctx.fillRect(56, 0, 8, 256);
        return cv;
    }

    /* ---------- 3. Tekstur Bus Jetbus 3+ SHD / SDD (Side, Rear, Front) ---------- */
    function createBusSideTexture(livId, isSDD) {
        const liv = LIVERIES[livId] || LIVERIES.garuda;
        const W = 1024, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');

        // Cat bodi metalik gradasi
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, liv.roof);
        bg.addColorStop(0.10, liv.pri);
        bg.addColorStop(0.65, liv.pri2);
        bg.addColorStop(1, liv.sec);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Grafis Selendang Livery PO melengkung dinamis (kiri=belakang, kanan=depan)
        ctx.fillStyle = liv.sec;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.58);
        ctx.bezierCurveTo(W * 0.28, H * 0.42, W * 0.62, H * 0.72, W, H * 0.60);
        ctx.lineTo(W, H);
        ctx.lineTo(0, H);
        ctx.closePath();
        ctx.fill();

        // Garis aksen terang menyapu
        ctx.strokeStyle = liv.acc;
        ctx.lineWidth = 22;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.55);
        ctx.bezierCurveTo(W * 0.28, H * 0.39, W * 0.62, H * 0.69, W, H * 0.57);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.51);
        ctx.bezierCurveTo(W * 0.28, H * 0.35, W * 0.62, H * 0.65, W, H * 0.53);
        ctx.stroke();

        // Jendela penumpang gelap mengkilap + tirai kabin tipis
        const drawWindowBand = (y0, y1) => {
            const wg = ctx.createLinearGradient(0, y0, 0, y1);
            wg.addColorStop(0, '#091529');
            wg.addColorStop(0.45, '#173054');
            wg.addColorStop(0.55, '#0c1c36');
            wg.addColorStop(1, '#071120');
            ctx.fillStyle = wg;
            rr(ctx, W * 0.04, y0, W * 0.92, y1 - y0, 14);
            ctx.fill();

            // Refleksi miring kaca
            ctx.fillStyle = 'rgba(180,225,255,0.14)';
            for (let i = 0; i < 6; i++) {
                const wx = W * (0.08 + i * 0.145);
                ctx.beginPath();
                ctx.moveTo(wx, y0 + 6);
                ctx.lineTo(wx + 46, y0 + 6);
                ctx.lineTo(wx + 12, y1 - 6);
                ctx.lineTo(wx - 14, y1 - 6);
                ctx.closePath();
                ctx.fill();
            }
            // Pilar pemisah kaca + tirai
            ctx.fillStyle = '#0d111a';
            for (let i = 1; i < 7; i++) {
                const px = W * (0.04 + i * (0.92 / 7));
                ctx.fillRect(px - 5, y0, 10, y1 - y0);
            }
            ctx.strokeStyle = 'rgba(226,232,240,0.45)';
            ctx.lineWidth = 4;
            rr(ctx, W * 0.04, y0, W * 0.92, y1 - y0, 14);
            ctx.stroke();
        };

        if (isSDD) {
            drawWindowBand(H * 0.07, H * 0.31);
            drawWindowBand(H * 0.38, H * 0.58);
        } else {
            drawWindowBand(H * 0.10, H * 0.45);
        }

        // Selendang krom khas Jetbus 3+ di bagian depan kaca
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(W * 0.80, H * 0.11);
        ctx.lineTo(W * 0.84, H * 0.11);
        ctx.lineTo(W * 0.77, H * 0.46);
        ctx.lineTo(W * 0.73, H * 0.46);
        ctx.closePath();
        ctx.fill();

        // Garis pintu bagasi & panel bawah
        ctx.strokeStyle = 'rgba(0,0,0,0.42)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
            ctx.strokeRect(W * (0.24 + i * 0.13), H * 0.73, W * 0.125, H * 0.22);
        }

        // Nama PO Bus besar & tajam
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 10;
        ctx.font = '900 48px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(liv.po, W * 0.48, H * 0.67);
        ctx.font = '800 18px ' + FONT;
        ctx.fillStyle = liv.acc;
        ctx.fillText(isSDD ? 'SUPER DOUBLE DECKER • VVIP CLASS' : 'JETBUS 3+ SHD • EXECUTIVE CLASS', W * 0.48, H * 0.76);
        ctx.restore();

        // Lampu sein / marker samping
        ctx.fillStyle = '#fbbf24';
        for (const mx of [0.16, 0.45, 0.72]) {
            rr(ctx, W * mx, H * 0.90, 22, 9, 4);
            ctx.fill();
        }
        return cv;
    }

    function createBusRearTexture(livId, isSDD, plate) {
        const liv = LIVERIES[livId] || LIVERIES.garuda;
        const W = 512, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');

        // Bodi belakang metalik
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, liv.roof);
        bg.addColorStop(0.08, liv.pri);
        bg.addColorStop(0.68, liv.pri2);
        bg.addColorStop(1, liv.sec);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Panel engine cowl gelap modern
        ctx.fillStyle = liv.sec;
        ctx.fillRect(0, H * 0.64, W, H * 0.36);

        // Aksen stripe melengkung belakang
        ctx.fillStyle = liv.acc;
        ctx.beginPath();
        ctx.moveTo(0, H * 0.55);
        ctx.quadraticCurveTo(W * 0.5, H * 0.48, W, H * 0.55);
        ctx.lineTo(W, H * 0.62);
        ctx.quadraticCurveTo(W * 0.5, H * 0.55, 0, H * 0.62);
        ctx.closePath();
        ctx.fill();

        // Kaca belakang (double glass untuk SDD)
        const drawRearGlass = (y0, y1) => {
            const wg = ctx.createLinearGradient(0, y0, 0, y1);
            wg.addColorStop(0, '#0a162b');
            wg.addColorStop(0.5, '#193257');
            wg.addColorStop(1, '#081120');
            ctx.fillStyle = wg;
            rr(ctx, W * 0.10, y0, W * 0.80, y1 - y0, 18);
            ctx.fill();
            // Kilau kaca
            ctx.fillStyle = 'rgba(186,230,253,0.16)';
            ctx.beginPath();
            ctx.moveTo(W * 0.14, y0 + 8);
            ctx.lineTo(W * 0.42, y0 + 8);
            ctx.lineTo(W * 0.26, y1 - 8);
            ctx.lineTo(W * 0.12, y1 - 8);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 6;
            rr(ctx, W * 0.10, y0, W * 0.80, y1 - y0, 18);
            ctx.stroke();
        };

        if (isSDD) {
            drawRearGlass(H * 0.08, H * 0.30);
            drawRearGlass(H * 0.34, H * 0.50);
        } else {
            drawRearGlass(H * 0.09, H * 0.41);
        }

        // Stiker khas Bus Mania & LED Display Box
        ctx.fillStyle = '#070a12';
        rr(ctx, W * 0.16, H * 0.13, W * 0.68, H * 0.09, 8);
        ctx.fill();
        ctx.fillStyle = liv.glow;
        ctx.font = '900 28px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isSDD ? 'JETBUS SDD VVIP' : 'JETBUS 3+ SHD', W * 0.5, H * 0.176);

        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '800 14px ' + FONT;
        ctx.fillText('WONDERFUL INDONESIA', W * 0.5, isSDD ? H * 0.44 : H * 0.365);

        // Kisi-kisi mesin belakang (engine grille)
        ctx.fillStyle = '#111520';
        rr(ctx, W * 0.16, H * 0.68, W * 0.68, H * 0.13, 8);
        ctx.fill();
        ctx.fillStyle = '#252c3e';
        for (let i = 0; i < 4; i++) {
            ctx.fillRect(W * 0.19, H * (0.70 + i * 0.025), W * 0.62, 5);
        }

        // Emblem PO di atas plat
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '900 22px ' + FONT;
        ctx.fillText(liv.po, W * 0.5, H * 0.64);

        // Bumper bawah + Plat nomor Indonesia
        ctx.fillStyle = '#151923';
        ctx.fillRect(0, H * 0.87, W, H * 0.13);
        ctx.fillStyle = '#0a0c10';
        rr(ctx, W * 0.34, H * 0.84, W * 0.32, H * 0.09, 5);
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        rr(ctx, W * 0.34, H * 0.84, W * 0.32, H * 0.09, 5);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 24px ' + FONT;
        ctx.fillText(plate || 'B 7788 AF', W * 0.5, H * 0.885);

        // Housing lampu belakang LED Jetbus 3+
        ctx.fillStyle = '#2a080d';
        rr(ctx, W * 0.04, H * 0.72, W * 0.14, H * 0.13, 8); ctx.fill();
        rr(ctx, W * 0.82, H * 0.72, W * 0.14, H * 0.13, 8); ctx.fill();
        // Striping reflektor merah-putih wajib Dishub
        for (let i = 0; i < 6; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#ef4444' : '#f8fafc';
            ctx.fillRect(W * (0.05 + i * 0.04), H * 0.94, W * 0.04, 10);
            ctx.fillRect(W * (0.71 + i * 0.04), H * 0.94, W * 0.04, 10);
        }
        return cv;
    }

    function createBusFrontTexture(livId, isSDD, plate) {
        const liv = LIVERIES[livId] || LIVERIES.garuda;
        const W = 512, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');

        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, liv.roof);
        bg.addColorStop(0.10, liv.pri);
        bg.addColorStop(0.74, liv.pri2);
        bg.addColorStop(1, liv.sec);
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Kaca depan ganda SHD dengan bando krom ikonik!
        const wg = ctx.createLinearGradient(0, H * 0.08, 0, H * 0.64);
        wg.addColorStop(0, '#0a162b');
        wg.addColorStop(0.45, '#1d3b66');
        wg.addColorStop(0.55, '#0b1930');
        wg.addColorStop(1, '#071120');
        ctx.fillStyle = wg;
        rr(ctx, W * 0.07, H * 0.09, W * 0.86, H * 0.56, 22);
        ctx.fill();

        // Bando pemisah kaca SHD / SDD
        ctx.fillStyle = isSDD ? liv.sec : '#dbe4f0';
        ctx.fillRect(W * 0.07, H * 0.34, W * 0.86, H * 0.05);

        // Papan Tujuan LED
        ctx.fillStyle = '#070a12';
        rr(ctx, W * 0.18, H * 0.11, W * 0.64, H * 0.075, 6);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.font = '900 22px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(liv.route, W * 0.5, H * 0.148);

        // Wiper depan
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(W * 0.25, H * 0.63); ctx.lineTo(W * 0.44, H * 0.50);
        ctx.moveTo(W * 0.75, H * 0.63); ctx.lineTo(W * 0.56, H * 0.50);
        ctx.stroke();

        // Grille krom & logo depan
        ctx.fillStyle = '#111622';
        rr(ctx, W * 0.24, H * 0.72, W * 0.52, H * 0.14, 12);
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        rr(ctx, W * 0.24, H * 0.72, W * 0.52, H * 0.14, 12);
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.font = '900 22px ' + FONT;
        ctx.fillText('AF', W * 0.5, H * 0.79);

        // Bumper & plat depan
        ctx.fillStyle = liv.sec;
        ctx.fillRect(0, H * 0.88, W, H * 0.12);
        ctx.fillStyle = '#0a0c10';
        rr(ctx, W * 0.35, H * 0.90, W * 0.30, H * 0.08, 4);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '900 20px ' + FONT;
        ctx.fillText(plate || 'B 7788 AF', W * 0.5, H * 0.94);

        return cv;
    }

    /* ---------- 4. Tekstur Truk Pantura, Papan Tol, Garasi & Partikel ---------- */
    /* ---------- 5. Tekstur Ambulance Racing 120 km/j ---------- */
    function createAmbulanceSideTexture() {
        const W = 1024, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, W, H);
        // Strip merah & biru emergensi
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(0, H * 0.56, W, H * 0.14);
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(0, H * 0.70, W, H * 0.06);
        // Kaca kabin depan samping
        ctx.fillStyle = '#0f172a';
        rr(ctx, W * 0.68, H * 0.14, W * 0.24, H * 0.36, 14);
        ctx.fill();
        // Palang Merah + Tulisan AMBULANCE
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(W * 0.16, H * 0.16, 40, 130);
        ctx.fillRect(W * 0.16 - 45, H * 0.16 + 45, 130, 40);
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 54px ' + FONT;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('AMBULANCE', W * 0.30, H * 0.28);
        ctx.fillStyle = '#dc2626';
        ctx.font = '900 28px ' + FONT;
        ctx.fillText('118 • RACING 120 KM/J', W * 0.30, H * 0.42);
        return cv;
    }

    function createAmbulanceRearTexture() {
        const W = 512, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, W, H);
        // Garis chevron peringatan kuning-merah di pintu belakang
        for (let i = -4; i < 10; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#facc15';
            ctx.beginPath();
            ctx.moveTo(i * 64, H);
            ctx.lineTo(i * 64 + 36, H);
            ctx.lineTo(i * 64 + 120, H * 0.55);
            ctx.lineTo(i * 64 + 84, H * 0.55);
            ctx.closePath();
            ctx.fill();
        }
        ctx.fillStyle = '#0f172a';
        rr(ctx, W * 0.12, H * 0.12, W * 0.34, H * 0.30, 10); ctx.fill();
        rr(ctx, W * 0.54, H * 0.12, W * 0.34, H * 0.30, 10); ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(0, H * 0.46, W, H * 0.12);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 42px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('AMBULANCE 118', W * 0.5, H * 0.52);
        // Celah pintu ganda
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(W * 0.5, H * 0.10); ctx.lineTo(W * 0.5, H * 0.90); ctx.stroke();
        return cv;
    }

    function createAmbulanceFrontTexture() {
        const W = 512, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#0f172a';
        rr(ctx, W * 0.08, H * 0.12, W * 0.84, H * 0.38, 16); ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(0, H * 0.56, W, H * 0.14);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 44px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('ECNALUBMA', W * 0.5, H * 0.63);
        ctx.fillStyle = '#1e293b';
        rr(ctx, W * 0.24, H * 0.74, W * 0.52, H * 0.14, 10); ctx.fill();
        return cv;
    }

    function createTruckBoxTexture(color, label) {
        const W = 512, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#d8dfe8';
        ctx.fillRect(0, 0, W, H);
        // Panel kontainer bergelombang
        for (let x = 0; x < W; x += 24) {
            ctx.fillStyle = 'rgba(0,0,0,0.08)';
            ctx.fillRect(x, 0, 8, H);
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            ctx.fillRect(x + 8, 0, 4, H);
        }
        // Strip warna truk
        ctx.fillStyle = color;
        ctx.fillRect(0, H * 0.28, W, H * 0.26);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 42px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label || 'PANTURA CARGO', W * 0.5, H * 0.41);
        // Reflektor bawah
        for (let i = 0; i < 12; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#111827';
            ctx.fillRect(i * (W / 12), H * 0.90, W / 12, H * 0.10);
        }
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, W - 10, H - 10);
        return cv;
    }

    function createTollSignTexture(lineA, lineB) {
        const W = 512, H = 256;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#066a39';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 12;
        rr(ctx, 14, 14, W - 28, H - 28, 16);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 46px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lineA, W * 0.5, H * 0.36);
        ctx.fillStyle = '#fde047';
        ctx.font = '900 38px ' + FONT;
        ctx.fillText(lineB, W * 0.5, H * 0.70);
        return cv;
    }

    function createGarageFloorTexture() {
        const W = 512, H = 512;
        const cv = makeCanvas(W, H);
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#141926';
        ctx.fillRect(0, 0, W, H);
        // Ubin beton epoxy halus
        ctx.strokeStyle = 'rgba(148,163,184,0.14)';
        ctx.lineWidth = 3;
        for (let i = 0; i <= 4; i++) {
            const p = i * (W / 4);
            ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, H); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(W, p); ctx.stroke();
        }
        // Subtle speckle gloss
        for (let i = 0; i < 2000; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
            ctx.fillRect(Math.random() * W, Math.random() * H, 4, 4);
        }
        return cv;
    }

    function createWheelTexture() {
        const S = 256;
        const cv = makeCanvas(S, S);
        const ctx = cv.getContext('2d');
        const c = S * 0.5;
        // Karet ban
        ctx.fillStyle = '#13161d';
        ctx.beginPath(); ctx.arc(c, c, c, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#242936';
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(c, c, c * 0.80, 0, Math.PI * 2); ctx.stroke();
        // Velg chrome/alloy 5-spoke realistis
        const rg = ctx.createRadialGradient(c, c, 8, c, c, c * 0.62);
        rg.addColorStop(0, '#f8fafc');
        rg.addColorStop(0.65, '#94a3b8');
        rg.addColorStop(1, '#334155');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(c, c, c * 0.62, 0, Math.PI * 2); ctx.fill();
        // Lubang jari-jari velg
        ctx.fillStyle = '#0f131c';
        for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            ctx.save();
            ctx.translate(c, c);
            ctx.rotate(a);
            ctx.beginPath();
            ctx.moveTo(16, -6);
            ctx.lineTo(c * 0.50, -18);
            ctx.lineTo(c * 0.50, 18);
            ctx.lineTo(16, 6);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
        // Hub tengah + baut
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath(); ctx.arc(c, c, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(c, c, 7, 0, Math.PI * 2); ctx.fill();
        return cv;
    }

    function createGlowSprite() {
        const S = 128;
        const cv = makeCanvas(S, S);
        const ctx = cv.getContext('2d');
        const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
        g.addColorStop(0.6, 'rgba(255,255,255,0.16)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
        return cv;
    }

    function createSmokeSprite() {
        const S = 128;
        const cv = makeCanvas(S, S);
        const ctx = cv.getContext('2d');
        const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
        g.addColorStop(0, 'rgba(235,240,248,0.75)');
        g.addColorStop(0.55, 'rgba(210,220,235,0.32)');
        g.addColorStop(1, 'rgba(200,210,225,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, S, S);
        return cv;
    }

    BR.textures3d = {
        LIVERIES, LIVERY_ORDER, VEHICLES, V_ORDER,
        createRoadTexture, createGrassTexture, createKerbTexture,
        createBusSideTexture, createBusRearTexture, createBusFrontTexture,
        createAmbulanceSideTexture, createAmbulanceRearTexture, createAmbulanceFrontTexture,
        createTruckBoxTexture, createTollSignTexture, createGarageFloorTexture,
        createWheelTexture, createGlowSprite, createSmokeSprite
    };
})();
