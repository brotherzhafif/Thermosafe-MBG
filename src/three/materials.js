import * as THREE from 'three';
import { random } from '../math.js';

// Uniform bersama untuk semua material.
export const heat = {
  uHeatOrigin: { value: new THREE.Vector3() },
  uHeatRadius: { value: 0 },
  uHeatMix: { value: 0 },
};

let beads;

/** Peta tinggi butiran busa EPP: sel Voronoi yang bisa diulang. */
function beadTexture(size = 256, cells = 14) {
  const rnd = random(11);
  const pts = Array.from({ length: cells * cells }, (_, i) => [
    ((i % cells) + 0.15 + rnd() * 0.7) / cells,
    (Math.floor(i / cells) + 0.15 + rnd() * 0.7) / cells,
  ]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const cx = Math.floor(u * cells);
      const cy = Math.floor(v * cells);
      let a = 9;
      let b = 9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const p = pts[((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)];
          let dx = Math.abs(p[0] - u);
          let dy = Math.abs(p[1] - v);
          dx = Math.min(dx, 1 - dx);
          dy = Math.min(dy, 1 - dy);
          const d = Math.hypot(dx, dy) * cells;
          if (d < a) {
            b = a;
            a = d;
          } else if (d < b) b = d;
        }
      }
      const h = Math.min(1, (b - a) * 2.4) ** 0.5;
      const k = (y * size + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = h * 255;
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/**
 * Tambahkan tampilan kamera panas, dan butiran busa bila perlu, ke material standar.
 * warm: 0 dingin sampai 1 panas. epp: panjang satu ubin tekstur dalam satuan geometri.
 */
export function dress(mat, { warm = 0.12, epp = 0 } = {}) {
  if (epp) beads ??= beadTexture();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, heat, { uWarm: { value: warm } });
    if (epp) Object.assign(sh.uniforms, { uBeads: { value: beads }, uBeadScale: { value: 1 / epp } });
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vHeatPos;\nvarying vec3 vRawPos;\nvarying vec3 vRawNormal;',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 heatPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          heatPos = instanceMatrix * heatPos;
        #endif
        vHeatPos = (modelMatrix * heatPos).xyz;
        vRawPos = transformed;
        vRawNormal = normal;`,
      );
    let f = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
      varying vec3 vHeatPos; varying vec3 vRawPos; varying vec3 vRawNormal;
      uniform vec3 uHeatOrigin; uniform float uHeatRadius, uHeatMix, uWarm;
      vec3 heatRamp(float h) {
        vec3 c = mix(vec3(0.004, 0.012, 0.09), vec3(0.16, 0.01, 0.34), smoothstep(0.0, 0.28, h));
        c = mix(c, vec3(0.72, 0.03, 0.16), smoothstep(0.24, 0.5, h));
        c = mix(c, vec3(1.0, 0.24, 0.01), smoothstep(0.46, 0.68, h));
        c = mix(c, vec3(1.0, 0.72, 0.06), smoothstep(0.64, 0.86, h));
        return mix(c, vec3(1.0, 0.95, 0.72), smoothstep(0.84, 1.0, h));
      }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        if (uHeatMix > 0.001) {
          float d = distance(vHeatPos, uHeatOrigin);
          float inside = 1.0 - smoothstep(uHeatRadius - 0.25, uHeatRadius, d);
          float n = sin(vHeatPos.x * 7.1 + 1.3) * sin(vHeatPos.z * 6.3) * 0.5 + sin(vHeatPos.x * 17.0) * sin(vHeatPos.z * 15.0 + 2.0) * 0.25;
          float facing = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
          float h = clamp(uWarm * (0.78 + 0.22 * facing) + n * 0.1 * uWarm + 0.12 * uWarm * exp(-d * 1.4), 0.0, 1.0);
          float edge = exp(-pow((d - uHeatRadius + 0.12) * 9.0, 2.0));
          outgoingLight = mix(outgoingLight, heatRamp(h), inside * uHeatMix) + vec3(1.0, 0.55, 0.12) * edge * uHeatMix * 1.4;
        }
        #include <opaque_fragment>`,
      );
    if (epp) {
      f = f
        .replace(
          '#include <common>',
          `#include <common>
        uniform sampler2D uBeads; uniform float uBeadScale;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          vec3 bw = pow(abs(normalize(vRawNormal)), vec3(6.0)); bw /= bw.x + bw.y + bw.z;
          vec3 bp = vRawPos * uBeadScale;
          float bead = texture2D(uBeads, bp.yz).r * bw.x + texture2D(uBeads, bp.xz).r * bw.y + texture2D(uBeads, bp.xy).r * bw.z;
          vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          vec3 g = sign(det) * (dFdx(bead) * r1 + dFdy(bead) * r2);
          float soft = clamp(length(px) * 110.0, 0.0, 1.0);
          normal = normalize(mix(normal, normalize(abs(det) * normal + g * 0.004), 1.0 - soft * 0.85));
          diffuseColor.rgb *= 0.84 + 0.22 * bead;`,
        );
    }
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `ts-${epp ? 1 : 0}`;
  return mat;
}

export const std = (color, roughness = 0.5, metalness = 0, opt) =>
  dress(new THREE.MeshStandardMaterial({ color, roughness, metalness }), opt);
