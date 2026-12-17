/* =========================================================
   BUS RUSH - WebGL 3D PBR-Style Rendering Engine
   Hardware Z-buffer, Curved-World Vertex Shader, Fresnel
   Clearcoat/Glass/Chrome Reflections, Wet Asphalt & Lights.
   ========================================================= */
(() => {
    'use strict';
    const BR = window.BR = window.BR || {};

    /* ---------- Mat4 & Vec3 Helper (Column-Major Left-Handed +Z Forward) ---------- */
    const M4 = {
        identity() {
            const m = new Float32Array(16);
            m[0] = m[5] = m[10] = m[15] = 1;
            return m;
        },
        perspective(fovRad, aspect, near, far) {
            const m = new Float32Array(16);
            const f = 1.0 / Math.tan(fovRad * 0.5);
            const nf = 1.0 / (far - near);
            m[0] = f / aspect;
            m[5] = f;
            m[10] = (far + near) * nf;
            m[11] = 1.0;
            m[14] = -(2.0 * far * near) * nf;
            return m;
        },
        lookAt(eye, target, up) {
            let zx = target[0] - eye[0], zy = target[1] - eye[1], zz = target[2] - eye[2];
            let zl = Math.hypot(zx, zy, zz) || 1;
            zx /= zl; zy /= zl; zz /= zl;

            // x = normalize(cross(up, z)) -> +X adalah KANAN saat melihat ke +Z
            let xx = up[1] * zz - up[2] * zy;
            let xy = up[2] * zx - up[0] * zz;
            let xz = up[0] * zy - up[1] * zx;
            let xl = Math.hypot(xx, xy, xz) || 1;
            xx /= xl; xy /= xl; xz /= xl;

            // y = cross(z, x)
            const yx = zy * xz - zz * xy;
            const yy = zz * xx - zx * xz;
            const yz = zx * xy - zy * xx;

            const m = new Float32Array(16);
            m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
            m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
            m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
            m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
            m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
            m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
            m[15] = 1;
            return { mat: m, right: [xx, xy, xz], up: [yx, yy, yz], fwd: [zx, zy, zz] };
        },
        compose(pos, yaw, pitch, roll, scale) {
            const cy = Math.cos(yaw || 0), sy = Math.sin(yaw || 0);
            const cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0);
            const cr = Math.cos(roll || 0), sr = Math.sin(roll || 0);
            const sx = scale ? scale[0] : 1;
            const syS = scale ? scale[1] : 1;
            const sz = scale ? scale[2] : 1;

            // Urutan: Scale -> Roll(Z) -> Pitch(X) -> Yaw(Y) -> Translate
            // R = Ry * Rx * Rz (di koordinat LH: yaw+ belok ke kanan/+X)
            const m00 = cy * cr + sy * sp * sr;
            const m01 = cp * sr;
            const m02 = -sy * cr + cy * sp * sr;

            const m10 = -cy * sr + sy * sp * cr;
            const m11 = cp * cr;
            const m12 = sy * sr + cy * sp * cr;

            const m20 = sy * cp;
            const m21 = -sp;
            const m22 = cy * cp;

            const m = new Float32Array(16);
            m[0] = m00 * sx; m[1] = m01 * sx; m[2] = m02 * sx; m[3] = 0;
            m[4] = m10 * syS; m[5] = m11 * syS; m[6] = m12 * syS; m[7] = 0;
            m[8] = m20 * sz; m[9] = m21 * sz; m[10] = m22 * sz; m[11] = 0;
            m[12] = pos[0]; m[13] = pos[1]; m[14] = pos[2]; m[15] = 1;
            return m;
        },
        mul(a, b) {
            const out = new Float32Array(16);
            for (let c = 0; c < 4; c++) {
                const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
                out[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
                out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
                out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
                out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
            }
            return out;
        },
        normalMat3(m) {
            // Untuk rotasi + scale seragam/positif (termasuk refleksi scaleY=-1)
            const n = new Float32Array(9);
            const sx = Math.hypot(m[0], m[1], m[2]) || 1;
            const sy = Math.hypot(m[4], m[5], m[6]) || 1;
            const sz = Math.hypot(m[8], m[9], m[10]) || 1;
            n[0] = m[0] / sx; n[1] = m[1] / sx; n[2] = m[2] / sx;
            n[3] = m[4] / sy; n[4] = m[5] / sy; n[5] = m[6] / sy;
            n[6] = m[8] / sz; n[7] = m[9] / sz; n[8] = m[10] / sz;
            return n;
        },
        projectPoint(wx, wy, wz, vp, W, H, bend) {
            if (bend) {
                const d = wz;
                wx += bend[0] * d * d + bend[1] * d * d * d;
                wy += bend[2] * d * d;
            }
            const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12];
            const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13];
            const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
            if (cw <= 0.2) return null;
            return {
                x: (cx / cw * 0.5 + 0.5) * W,
                y: (0.5 - cy / cw * 0.5) * H,
                w: cw
            };
        }
    };

    /* ---------- GLSL Shaders ---------- */
    const SKY_VS = `
        attribute vec2 aPos;
        varying vec2 vNDC;
        void main() {
            vNDC = aPos;
            gl_Position = vec4(aPos, 0.999, 1.0);
        }
    `;

    const SKY_FS = `
        precision highp float;
        varying vec2 vNDC;
        uniform vec3 uCamRight, uCamUp, uCamFwd;
        uniform float uTanHalfFov, uAspect, uTime, uNight, uRain, uSunset;
        uniform vec3 uSkyTop, uSkyMid, uSkyHor;
        uniform vec3 uSunDir, uSunCol;

        float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
        }
        float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash21(i);
            float b = hash21(i + vec2(1.0, 0.0));
            float c = hash21(i + vec2(0.0, 1.0));
            float d = hash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        float fbm(vec2 p) {
            float v = 0.0, a = 0.5;
            for (int i = 0; i < 4; i++) {
                v += a * noise(p);
                p *= 2.04;
                a *= 0.5;
            }
            return v;
        }

        void main() {
            vec3 rd = normalize(
                uCamFwd +
                uCamRight * (vNDC.x * uAspect * uTanHalfFov) +
                uCamUp * (vNDC.y * uTanHalfFov)
            );
            float h = clamp(rd.y, 0.0, 1.0);
            vec3 col = mix(uSkyHor, uSkyMid, smoothstep(0.0, 0.24, h));
            col = mix(col, uSkyTop, smoothstep(0.18, 0.78, h));

            // Glow matahari & bulan
            vec3 sunD = normalize(uSunDir);
            float sDot = max(dot(rd, sunD), 0.0);
            float dayVis = (1.0 - uRain * 0.72);
            if (uNight < 0.75) {
                float sFade = smoothstep(0.75, 0.25, uNight) * dayVis;
                col += uSunCol * pow(max(sDot, 0.0001), 8.0) * (0.28 + uSunset * 0.35) * sFade;
                col += vec3(1.0, 0.96, 0.85) * smoothstep(0.9965, 0.9992, sDot) * 2.2 * sFade;
            }
            if (uNight > 0.25) {
                float mFade = smoothstep(0.25, 0.65, uNight) * (1.0 - uRain * 0.75);
                vec3 moonD = normalize(vec3(0.42, 0.36, 0.83));
                float mDot = max(dot(rd, moonD), 0.0);
                col += vec3(0.45, 0.62, 0.95) * pow(max(mDot, 0.0001), 18.0) * 0.22 * mFade;
                col += vec3(0.92, 0.96, 1.0) * smoothstep(0.9980, 0.9994, mDot) * 1.4 * mFade;

                // Bintang berkelip di langit malam
                if (rd.y > 0.06) {
                    vec2 suv = floor(vec2(atan(rd.x, rd.z) * 140.0, rd.y * 220.0));
                    float st = hash21(suv);
                    if (st > 0.991) {
                        float tw = 0.55 + 0.45 * sin(uTime * 3.5 + st * 90.0);
                        col += vec3(0.85, 0.92, 1.0) * tw * mFade * smoothstep(0.06, 0.22, rd.y);
                    }
                }
            }

            // Awan volumetrik berlapis di atas horizon
            if (rd.y > 0.02) {
                vec2 cuv = rd.xz / (rd.y + 0.16) * 0.75 + vec2(uTime * 0.018, uTime * 0.008);
                float c1 = fbm(cuv);
                float c2 = fbm(cuv * 2.2 + 3.1);
                float cloud = smoothstep(0.44 - uRain * 0.16, 0.76, c1 * 0.7 + c2 * 0.3);
                vec3 cloudLit = mix(vec3(0.96, 0.97, 1.0), vec3(1.0, 0.68, 0.44), uSunset);
                cloudLit = mix(cloudLit, vec3(0.10, 0.14, 0.24), uNight);
                cloudLit = mix(cloudLit, vec3(0.24, 0.28, 0.36), uRain * 0.65);
                float cFade = smoothstep(0.02, 0.16, rd.y);
                col = mix(col, cloudLit, cloud * (0.58 + uRain * 0.32) * cFade);
            }

            // Garis pendar kota jauh di cakrawala saat malam
            float horBand = exp(-abs(rd.y) * 28.0);
            col += vec3(0.32, 0.20, 0.10) * horBand * uNight * 0.45;

            // ACES tone mapping ringan
            col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
            gl_FragColor = vec4(col, 1.0);
        }
    `;

    const MAIN_VS = `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        attribute vec2 aUV;
        attribute vec4 aCol;

        uniform mat4 uProj;
        uniform mat4 uView;
        uniform mat4 uModel;
        uniform mat3 uNormMat;
        uniform vec3 uBend;
        uniform vec2 uUvOff;

        varying vec3 vWorldPos;
        varying vec3 vRawPos;
        varying vec3 vNorm;
        varying vec2 vUV;
        varying vec4 vCol;

        void main() {
            vec4 wp = uModel * vec4(aPos, 1.0);
            vRawPos = wp.xyz;
            float d = wp.z;
            wp.x += uBend.x * d * d + uBend.y * d * d * d;
            wp.y += uBend.z * d * d;
            vWorldPos = wp.xyz;
            vNorm = normalize(uNormMat * aNorm);
            vUV = aUV + uUvOff;
            vCol = aCol;
            gl_Position = uProj * uView * wp;
        }
    `;

    const MAIN_FS = `
        precision highp float;
        varying vec3 vWorldPos;
        varying vec3 vRawPos;
        varying vec3 vNorm;
        varying vec2 vUV;
        varying vec4 vCol;

        uniform sampler2D uTex;
        uniform vec4 uTint;
        // uMat: x=metallic, y=roughness, z=emissive, w=surfaceType (0=obj, 1=road, 2=garageFloor)
        uniform vec4 uMat;
        uniform vec3 uCamPos;
        uniform vec3 uSunDir, uSunCol;
        uniform vec3 uSkyTop, uSkyHor, uFogCol;
        uniform float uFogDensity, uNight, uRain, uMeters, uTime, uHighBeam;
        uniform vec3 uPlayerPos; // x, brakeAmt, headLightZ
        uniform vec3 uStroboCol; // rgb (0 jika off)

        float hash2(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float vnoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
                mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
                mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
                f.y
            );
        }

        vec3 sampleEnv(vec3 r) {
            float ry = clamp(r.y, -1.0, 1.0);
            vec3 sky = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.65, max(ry, 0.0)));
            vec3 gnd = mix(uSkyHor * 0.24, vec3(0.04, 0.05, 0.07), smoothstep(0.0, 0.5, max(-ry, 0.0)));
            vec3 env = mix(gnd, sky, smoothstep(-0.08, 0.08, ry));
            float sunRef = pow(max(dot(r, normalize(uSunDir)), 0.0001), 48.0) * (1.0 - uNight * 0.8);
            env += uSunCol * sunRef * 1.3;
            return env;
        }

        void main() {
            vec4 tex = texture2D(uTex, vUV);
            vec3 base = tex.rgb * uTint.rgb * vCol.rgb;
            float alpha = tex.a * uTint.a * vCol.a;
            if (alpha < 0.02) discard;

            vec3 N = normalize(vNorm);
            vec3 V = normalize(uCamPos - vWorldPos);
            vec3 L = normalize(uSunDir);

            float metallic = uMat.x;
            float rough = uMat.y;
            float emissive = uMat.z;
            float surfType = uMat.w;

            // Genangan air & refleksi basah pada aspal saat hujan
            float puddle = 0.0;
            if (surfType > 0.5 && surfType < 1.5 && uRain > 0.02) {
                float pNoise = vnoise(vec2(vRawPos.x * 0.28, (vRawPos.z + uMeters) * 0.07));
                puddle = smoothstep(0.32, 0.72, pNoise) * uRain;
                rough = mix(rough, 0.11, puddle * 0.85);
                base *= (1.0 - 0.24 * uRain);
            }

            // Cahaya hemisphere ambient + ground contact AO
            float hemi = N.y * 0.5 + 0.5;
            vec3 ambTop = mix(uSkyHor, uSkyTop, 0.35) * (0.42 - uNight * 0.24);
            vec3 ambBot = vec3(0.06, 0.07, 0.09) * (1.0 - uNight * 0.5);
            float ao = (surfType < 0.5) ? mix(0.62, 1.0, smoothstep(0.0, 0.65, vRawPos.y)) : 1.0;
            vec3 ambient = base * mix(ambBot, ambTop, hemi) * ao;

            // Cahaya matahari / bulan directional + Blinn-Phong specular
            float ndl = max(dot(N, L), 0.0);
            vec3 H = normalize(L + V);
            float shininess = mix(140.0, 12.0, clamp(rough, 0.05, 1.0));
            float specPow = pow(max(dot(N, H), 0.0001), shininess);
            vec3 directCol = uSunCol * (1.0 - uRain * 0.45);
            vec3 diffuse = base * (1.0 - metallic * 0.65) * directCol * ndl * (0.95 - uNight * 0.65);
            vec3 specCol = mix(vec3(1.0), base, metallic);
            vec3 spec = specCol * directCol * specPow * mix(0.95, 0.14, rough) * (1.0 - uNight * 0.55);

            // Refleksi lingkungan Fresnel (kunci visual cat metalik, kaca, krom & aspal basah!)
            float ndv = max(dot(N, V), 0.0);
            float fresnel = pow(max(1.0 - ndv, 0.0001), 4.0);
            vec3 R = reflect(-V, N);
            vec3 env = sampleEnv(R);
            float refStr = mix(0.05 + 0.55 * fresnel, 0.78, metallic) * (1.0 - rough * 0.85);
            if (surfType > 0.5 && surfType < 1.5) refStr = (0.04 + 0.55 * fresnel) * puddle;
            if (surfType > 1.5) refStr = 0.22 + 0.38 * fresnel; // lantai garasi mengkilap

            vec3 color = ambient + diffuse + spec + env * refStr;

            // Cahaya dinamis Jalan Tol (Headlight, Lampu Jalan, Lampu Rem, Strobo)
            if (surfType < 1.5) {
                float px = uPlayerPos.x;
                float brakeAmt = uPlayerPos.y;
                float headZ = uPlayerPos.z;
                float relZ = vRawPos.z - headZ;
                float nightBoost = mix(0.18, 1.25, clamp(uNight + uRain * 0.35, 0.0, 1.0));

                // 1. Sorot Dual Headlight + LAMPU TEMBAK (R) ke depan (HANYA relZ > 0.2!)
                float hb = clamp(uHighBeam, 0.0, 1.0);
                float maxRange = mix(95.0, 165.0, hb);
                if (relZ > 0.2 && relZ < maxRange) {
                    float attRate = mix(0.032, 0.015, hb);
                    float att = exp(-relZ * attRate) * smoothstep(0.2, 2.0, relZ);
                    float spread = mix(1.15, 1.85, hb) + relZ * mix(0.135, 0.18, hb);
                    float dxL = (vRawPos.x - (px - 0.85)) / spread;
                    float dxR = (vRawPos.x - (px + 0.85)) / spread;
                    float beamL = exp(-(dxL * dxL));
                    float beamR = exp(-(dxR * dxR));
                    float beamPow = mix(nightBoost, max(nightBoost * 2.1, 1.85), hb);
                    float beam = clamp(beamL + beamR, 0.0, 1.65) * att * beamPow;
                    vec3 beamCol = mix(vec3(1.0, 0.96, 0.84), vec3(0.88, 0.96, 1.0), hb * 0.75);
                    float faceH = (surfType > 0.5) ? 1.0 : max(0.32, -N.z);
                    color += base * beamCol * beam * mix(1.45, 2.35, hb) * faceH;
                    if (surfType > 0.5) {
                        color += beamCol * beam * (mix(0.20, 0.52, hb) + 0.45 * puddle);
                    }
                }

                // 2. Pendar lampu rem & strobo di aspal sekitar bus
                if (surfType > 0.5) {
                    float rearZ = headZ - 6.2;
                    float dzRear = vRawPos.z - rearZ;
                    if (dzRear < 3.2 && dzRear > -16.0) {
                        float dxR = vRawPos.x - px;
                        float rDist = dxR * dxR * 0.22 + max(0.0, -dzRear) * 0.25;
                        float rGlow = exp(-rDist) * (0.28 + brakeAmt * 0.85) * nightBoost;
                        color += vec3(1.0, 0.12, 0.14) * rGlow * (0.55 + 0.6 * puddle);
                    }
                    // Spill strobo di jalan
                    float stMag = length(uStroboCol);
                    if (stMag > 0.01) {
                        float dxS = vRawPos.x - px;
                        float dzS = vRawPos.z - (headZ - 4.5);
                        float sGlow = exp(-(dxS * dxS + dzS * dzS) * 0.032) * nightBoost * 0.48;
                        color += uStroboCol * sGlow * (0.6 + 0.6 * puddle);
                    }
                    // 3. Lampu jalan tol periodik tiap 36m di tepi kiri & kanan
                    if (uNight > 0.1) {
                        float worldS = vRawPos.z + uMeters;
                        float zMod = mod(worldS + 18.0, 36.0) - 18.0;
                        float dL = (vRawPos.x + 7.2) * (vRawPos.x + 7.2) + zMod * zMod * 0.45;
                        float zModR = mod(worldS, 36.0) - 18.0;
                        float dR = (vRawPos.x - 7.2) * (vRawPos.x - 7.2) + zModR * zModR * 0.45;
                        float lp = (exp(-dL * 0.022) + exp(-dR * 0.022)) * uNight;
                        color += vec3(1.0, 0.78, 0.44) * lp * (0.45 + 0.55 * puddle);
                    }
                }
            } else {
                // Studio Spotlight pada Lantai Garasi
                float dG = dot(vRawPos.xz, vRawPos.xz);
                color += vec3(0.28, 0.34, 0.48) * exp(-dG * 0.018);
            }

            // Emissive (lampu LED, strobo, running text, papan tol)
            color += base * emissive * 1.45;

            // Kabut atmosfer jarak jauh
            if (uFogDensity > 0.0001) {
                float dist = length(vWorldPos - uCamPos);
                float fog = 1.0 - exp(-pow(max(dist * uFogDensity, 0.0001), 1.75));
                color = mix(color, uFogCol, clamp(fog, 0.0, 0.98));
            }

            // ACES Filmic Tone Mapping
            color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
            gl_FragColor = vec4(color, alpha);
        }
    `;

    const SPRITE_VS = `
        attribute vec2 aCorner;
        uniform mat4 uProj;
        uniform mat4 uView;
        uniform vec3 uCamRight, uCamUp;
        uniform vec3 uWorldPos;
        uniform vec3 uBend;
        uniform vec2 uSize;
        varying vec2 vUV;
        void main() {
            vec3 wp = uWorldPos;
            float d = wp.z;
            wp.x += uBend.x * d * d + uBend.y * d * d * d;
            wp.y += uBend.z * d * d;
            vec3 p = wp + uCamRight * (aCorner.x * uSize.x) + uCamUp * (aCorner.y * uSize.y);
            vUV = aCorner * 0.5 + 0.5;
            gl_Position = uProj * uView * vec4(p, 1.0);
        }
    `;

    const SPRITE_FS = `
        precision mediump float;
        varying vec2 vUV;
        uniform sampler2D uTex;
        uniform vec4 uColor;
        void main() {
            vec4 t = texture2D(uTex, vUV) * uColor;
            if (t.a < 0.01) discard;
            gl_FragColor = t;
        }
    `;

    /* ---------- Shader & Program Compiler ---------- */
    function compileShader(gl, type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            console.error('Shader error:', gl.getShaderInfoLog(s));
            return null;
        }
        return s;
    }

    function createProgram(gl, vsSrc, fsSrc) {
        const p = gl.createProgram();
        const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
        if (!vs || !fs) return null;
        gl.attachShader(p, vs);
        gl.attachShader(p, fs);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
            console.error('Link error:', gl.getProgramInfoLog(p));
            return null;
        }
        return p;
    }

    function getUniforms(gl, prog, names) {
        const u = {};
        for (const n of names) u[n] = gl.getUniformLocation(prog, n);
        return u;
    }

    /* ---------- Inisialisasi Engine WebGL ---------- */
    function createEngine(canvas) {
        const gl = canvas.getContext('webgl', {
            antialias: true, alpha: false, depth: true,
            preserveDrawingBuffer: true, powerPreference: 'high-performance'
        }) || canvas.getContext('experimental-webgl', { antialias: true, preserveDrawingBuffer: true });

        if (!gl) return null;

        const aniso = gl.getExtension('EXT_texture_filter_anisotropic') ||
            gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
            gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
        const maxAniso = aniso ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 0;

        const skyProg = createProgram(gl, SKY_VS, SKY_FS);
        const mainProg = createProgram(gl, MAIN_VS, MAIN_FS);
        const spriteProg = createProgram(gl, SPRITE_VS, SPRITE_FS);

        const skyLoc = {
            aPos: gl.getAttribLocation(skyProg, 'aPos'),
            u: getUniforms(gl, skyProg, ['uCamRight', 'uCamUp', 'uCamFwd', 'uTanHalfFov', 'uAspect', 'uTime', 'uNight', 'uRain', 'uSunset', 'uSkyTop', 'uSkyMid', 'uSkyHor', 'uSunDir', 'uSunCol'])
        };
        const mainLoc = {
            aPos: gl.getAttribLocation(mainProg, 'aPos'),
            aNorm: gl.getAttribLocation(mainProg, 'aNorm'),
            aUV: gl.getAttribLocation(mainProg, 'aUV'),
            aCol: gl.getAttribLocation(mainProg, 'aCol'),
            u: getUniforms(gl, mainProg, ['uProj', 'uView', 'uModel', 'uNormMat', 'uBend', 'uUvOff', 'uTex', 'uTint', 'uMat', 'uCamPos', 'uSunDir', 'uSunCol', 'uSkyTop', 'uSkyHor', 'uFogCol', 'uFogDensity', 'uNight', 'uRain', 'uMeters', 'uTime', 'uHighBeam', 'uPlayerPos', 'uStroboCol'])
        };
        const spriteLoc = {
            aCorner: gl.getAttribLocation(spriteProg, 'aCorner'),
            u: getUniforms(gl, spriteProg, ['uProj', 'uView', 'uCamRight', 'uCamUp', 'uWorldPos', 'uBend', 'uSize', 'uTex', 'uColor'])
        };

        // Fullscreen triangle untuk langit
        const skyVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, skyVbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

        // Quad billboard untuk sprite bloom/partikel
        const sprVbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, sprVbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

        // Tekstur putih 1x1 default
        const whiteTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, whiteTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

        function uploadTexture(source, opts) {
            opts = opts || {};
            const tex = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, opts.flipY !== false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
            const wrap = opts.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
            if (opts.mipmap !== false) {
                gl.generateMipmap(gl.TEXTURE_2D);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            } else {
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            }
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            if (aniso && maxAniso > 1 && opts.aniso) {
                gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
            }
            return tex;
        }

        function createMesh(vertsFloat32) {
            const vbo = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
            gl.bufferData(gl.ARRAY_BUFFER, vertsFloat32, gl.STATIC_DRAW);
            return { vbo, count: vertsFloat32.length / 12 };
        }

        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        gl.frontFace(gl.CCW);

        const activeAttribs = new Set();
        function setAttribs(locs) {
            const want = new Set(locs.filter(l => l >= 0));
            for (const a of activeAttribs) {
                if (!want.has(a)) { gl.disableVertexAttribArray(a); activeAttribs.delete(a); }
            }
            for (const a of want) {
                if (!activeAttribs.has(a)) { gl.enableVertexAttribArray(a); activeAttribs.add(a); }
            }
        }

        let curProg = null;
        function useMain(scene) {
            if (curProg !== mainProg) {
                gl.useProgram(mainProg);
                curProg = mainProg;
                setAttribs([mainLoc.aPos, mainLoc.aNorm, mainLoc.aUV, mainLoc.aCol]);
            }
            const u = mainLoc.u;
            gl.uniformMatrix4fv(u.uProj, false, scene.proj);
            gl.uniformMatrix4fv(u.uView, false, scene.view.mat);
            gl.uniform3fv(u.uBend, scene.bend);
            gl.uniform3fv(u.uCamPos, scene.camPos);
            gl.uniform3fv(u.uSunDir, scene.sunDir);
            gl.uniform3fv(u.uSunCol, scene.sunCol);
            gl.uniform3fv(u.uSkyTop, scene.skyTop);
            gl.uniform3fv(u.uSkyHor, scene.skyHor);
            gl.uniform3fv(u.uFogCol, scene.fogCol);
            gl.uniform1f(u.uFogDensity, scene.fogDensity);
            gl.uniform1f(u.uNight, scene.night);
            gl.uniform1f(u.uRain, scene.rain);
            gl.uniform1f(u.uMeters, scene.meters);
            gl.uniform1f(u.uTime, scene.time);
            gl.uniform1f(u.uHighBeam, scene.highBeam || 0);
            gl.uniform3fv(u.uPlayerPos, scene.playerPos);
            gl.uniform3fv(u.uStroboCol, scene.stroboCol);
            gl.uniform1i(u.uTex, 0);
        }

        function drawSky(scene) {
            gl.disable(gl.DEPTH_TEST);
            gl.depthMask(false);
            gl.disable(gl.CULL_FACE);
            gl.useProgram(skyProg);
            curProg = skyProg;
            gl.bindBuffer(gl.ARRAY_BUFFER, skyVbo);
            setAttribs([skyLoc.aPos]);
            gl.vertexAttribPointer(skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
            const u = skyLoc.u;
            gl.uniform3fv(u.uCamRight, scene.view.right);
            gl.uniform3fv(u.uCamUp, scene.view.up);
            gl.uniform3fv(u.uCamFwd, scene.view.fwd);
            gl.uniform1f(u.uTanHalfFov, Math.tan(scene.fov * 0.5));
            gl.uniform1f(u.uAspect, scene.aspect);
            gl.uniform1f(u.uTime, scene.time);
            gl.uniform1f(u.uNight, scene.night);
            gl.uniform1f(u.uRain, scene.rain);
            gl.uniform1f(u.uSunset, scene.sunset);
            gl.uniform3fv(u.uSkyTop, scene.skyTop);
            gl.uniform3fv(u.uSkyMid, scene.skyMid);
            gl.uniform3fv(u.uSkyHor, scene.skyHor);
            gl.uniform3fv(u.uSunDir, scene.sunDir);
            gl.uniform3fv(u.uSunCol, scene.sunCol);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(true);
            gl.enable(gl.CULL_FACE);
        }

        function drawMesh(mesh, modelMat, opts) {
            opts = opts || {};
            const u = mainLoc.u;
            gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
            const stride = 48;
            gl.vertexAttribPointer(mainLoc.aPos, 3, gl.FLOAT, false, stride, 0);
            gl.vertexAttribPointer(mainLoc.aNorm, 3, gl.FLOAT, false, stride, 12);
            gl.vertexAttribPointer(mainLoc.aUV, 2, gl.FLOAT, false, stride, 24);
            gl.vertexAttribPointer(mainLoc.aCol, 4, gl.FLOAT, false, stride, 32);

            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, opts.tex || whiteTex);

            gl.uniformMatrix4fv(u.uModel, false, modelMat);
            gl.uniformMatrix3fv(u.uNormMat, false, M4.normalMat3(modelMat));
            const tint = opts.tint || [1, 1, 1, 1];
            gl.uniform4f(u.uTint, tint[0], tint[1], tint[2], tint[3] !== undefined ? tint[3] : 1);
            gl.uniform4f(u.uMat, opts.metallic || 0, opts.roughness !== undefined ? opts.roughness : 0.45, opts.emissive || 0, opts.surfType || 0);
            const uv = opts.uvOff || [0, 0];
            gl.uniform2f(u.uUvOff, uv[0], uv[1]);

            if (opts.noCull) gl.disable(gl.CULL_FACE);
            gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
            if (opts.noCull) gl.enable(gl.CULL_FACE);
        }

        function beginSprites(scene, additive) {
            gl.useProgram(spriteProg);
            curProg = spriteProg;
            gl.bindBuffer(gl.ARRAY_BUFFER, sprVbo);
            setAttribs([spriteLoc.aCorner]);
            gl.vertexAttribPointer(spriteLoc.aCorner, 2, gl.FLOAT, false, 0, 0);
            gl.disable(gl.CULL_FACE);
            gl.depthMask(false);
            gl.enable(gl.BLEND);
            if (additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
            else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            const u = spriteLoc.u;
            gl.uniformMatrix4fv(u.uProj, false, scene.proj);
            gl.uniformMatrix4fv(u.uView, false, scene.view.mat);
            gl.uniform3fv(u.uCamRight, scene.view.right);
            gl.uniform3fv(u.uCamUp, scene.view.up);
            gl.uniform3fv(u.uBend, scene.bend);
            gl.uniform1i(u.uTex, 0);
        }

        function drawSprite(pos, sizeX, sizeY, color, tex) {
            const u = spriteLoc.u;
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tex || whiteTex);
            gl.uniform3f(u.uWorldPos, pos[0], pos[1], pos[2]);
            gl.uniform2f(u.uSize, sizeX, sizeY);
            gl.uniform4f(u.uColor, color[0], color[1], color[2], color[3]);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        function endSprites() {
            gl.depthMask(true);
            gl.enable(gl.CULL_FACE);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        }

        return {
            gl, whiteTex, uploadTexture, createMesh,
            drawSky, useMain, drawMesh, beginSprites, drawSprite, endSprites
        };
    }

    BR.gl3d = { M4, createEngine };
})();
