import * as THREE from 'three';
import type { Prompt3DObject, Prompt3DSceneSpec } from '../types/editor';

interface AnimatedItem {
  group: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  animate: NonNullable<Prompt3DObject['animate']>;
  phase: number;
}

function makeStandardMat(
  color: string,
  options: { emissive?: string; emissiveIntensity?: number; metalness?: number; roughness?: number } = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    emissive: options.emissive ? new THREE.Color(options.emissive) : new THREE.Color('#000000'),
    emissiveIntensity: options.emissive ? (options.emissiveIntensity ?? 0.6) : 0,
    metalness: options.metalness ?? 0.2,
    roughness: options.roughness ?? 0.6,
  });
}

function createSkyTexture(topHex: string, bottomHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPrefabMesh(obj: Prompt3DObject): THREE.Object3D {
  const group = new THREE.Group();
  const baseMat = makeStandardMat(obj.color, {
    emissive: obj.emissive,
    emissiveIntensity: obj.emissive ? 0.35 : 0,
    metalness: obj.metalness,
    roughness: obj.roughness,
  });

  switch (obj.type) {
    case 'building': {
      // Main skyscraper tower (unit 1x1x1 base scaled by obj.scale)
      const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), baseMat);
      body.position.y = 0.5;
      group.add(body);

      // Glowing neon window bands
      const glowMat = makeStandardMat(obj.emissive || '#38bdf8', {
        emissive: obj.emissive || '#38bdf8',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      });
      for (let i = 0; i < 4; i++) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(1.03, 0.055, 1.03), glowMat);
        band.position.y = 0.2 + i * 0.22;
        group.add(band);
      }
      // Roof antenna
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.6), baseMat);
      roof.position.y = 1.04;
      group.add(roof);
      break;
    }

    case 'pine-tree': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.18, 0.8, 8),
        makeStandardMat('#5c3a21', { roughness: 0.9 })
      );
      trunk.position.y = 0.4;
      group.add(trunk);

      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.85 - i * 0.2, 1.0 - i * 0.15, 7),
          baseMat
        );
        cone.position.y = 1.0 + i * 0.62;
        group.add(cone);
      }
      break;
    }

    case 'tree': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.2, 1.0, 8),
        makeStandardMat('#6b4226', { roughness: 0.9 })
      );
      trunk.position.y = 0.5;
      group.add(trunk);

      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), baseMat);
      crown.position.y = 1.45;
      group.add(crown);
      break;
    }

    case 'palm-tree': {
      const trunkMat = makeStandardMat('#854d0e', { roughness: 0.9 });
      for (let i = 0; i < 5; i++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.12 - i * 0.01, 0.14 - i * 0.01, 0.52, 7), trunkMat);
        seg.position.set(i * 0.08, 0.25 + i * 0.48, 0);
        seg.rotation.z = -0.14;
        group.add(seg);
      }
      const topX = 4 * 0.08 + 0.05;
      const topY = 2.55;
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.28), baseMat);
        leaf.position.set(topX + Math.cos(angle) * 0.55, topY, Math.sin(angle) * 0.55);
        leaf.rotation.y = -angle;
        leaf.rotation.z = -0.25;
        group.add(leaf);
      }
      break;
    }

    case 'mountain': {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 6), baseMat);
      peak.position.y = 0.5;
      group.add(peak);

      const snowCap = new THREE.Mesh(
        new THREE.ConeGeometry(0.38, 0.36, 6),
        makeStandardMat('#f8fafc', { roughness: 0.5 })
      );
      snowCap.position.y = 0.84;
      group.add(snowCap);
      break;
    }

    case 'pyramid': {
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), baseMat);
      pyr.position.y = 0.5;
      pyr.rotation.y = Math.PI / 4;
      group.add(pyr);
      break;
    }

    case 'planet': {
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 24), baseMat);
      group.add(sphere);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.65, 0.16, 10, 48),
        makeStandardMat('#fde68a', { emissive: '#d97706', emissiveIntensity: 0.3, roughness: 0.4 })
      );
      ring.rotation.x = Math.PI / 2.3;
      ring.scale.z = 0.18;
      group.add(ring);
      break;
    }

    case 'rocket': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.5, 16), baseMat);
      group.add(body);

      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.65, 16),
        makeStandardMat(obj.emissive || '#ef4444', { roughness: 0.3 })
      );
      nose.position.y = 1.07;
      group.add(nose);

      const win = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 12),
        makeStandardMat('#38bdf8', { emissive: '#38bdf8', emissiveIntensity: 0.9 })
      );
      win.position.set(0, 0.25, 0.26);
      group.add(win);

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.45, 0.36),
          makeStandardMat(obj.emissive || '#ef4444')
        );
        fin.position.set(Math.sin(a) * 0.38, -0.55, Math.cos(a) * 0.38);
        fin.rotation.y = a;
        group.add(fin);
      }

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.65, 10),
        makeStandardMat('#fb923c', { emissive: '#f97316', emissiveIntensity: 2.0 })
      );
      flame.position.y = -1.05;
      flame.rotation.x = Math.PI;
      group.add(flame);
      break;
    }

    case 'car': {
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 2.2), baseMat);
      chassis.position.y = 0.28;
      group.add(chassis);

      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.32, 1.1),
        makeStandardMat('#0f172a', { metalness: 0.8, roughness: 0.15 })
      );
      cabin.position.set(0, 0.58, -0.1);
      group.add(cabin);

      const wheelMat = makeStandardMat('#1e293b', { roughness: 0.8 });
      const wheelOffsets: [number, number][] = [
        [-0.56, 0.68],
        [0.56, 0.68],
        [-0.56, -0.68],
        [0.56, -0.68],
      ];
      for (const [wx, wz] of wheelOffsets) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 12), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.2, wz);
        group.add(wheel);
      }

      const lightMat = makeStandardMat('#fef08a', { emissive: '#fef08a', emissiveIntensity: 2.0 });
      for (const lx of [-0.34, 0.34]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.08), lightMat);
        hl.position.set(lx, 0.3, 1.12);
        group.add(hl);
      }
      break;
    }

    case 'house': {
      const walls = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.2), baseMat);
      walls.position.y = 0.5;
      group.add(walls);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 0.75, 4),
        makeStandardMat('#7f1d1d', { roughness: 0.7 })
      );
      roof.position.y = 1.37;
      roof.rotation.y = Math.PI / 4;
      group.add(roof);

      const glowWin = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.32, 0.06),
        makeStandardMat('#fef08a', { emissive: obj.emissive || '#fbbf24', emissiveIntensity: 1.5 })
      );
      glowWin.position.set(0, 0.55, 0.61);
      group.add(glowWin);
      break;
    }

    case 'robot': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.9, 0.45), baseMat);
      body.position.y = 1.15;
      group.add(body);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.46), baseMat);
      head.position.y = 1.92;
      group.add(head);

      const eyeMat = makeStandardMat(obj.emissive || '#38bdf8', {
        emissive: obj.emissive || '#38bdf8',
        emissiveIntensity: 1.8,
      });
      for (const ex of [-0.14, 0.14]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), eyeMat);
        eye.position.set(ex, 1.94, 0.24);
        group.add(eye);
      }
      for (const lx of [-0.22, 0.22]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.65, 8), baseMat);
        leg.position.set(lx, 0.35, 0);
        group.add(leg);
      }
      for (const ax of [-0.52, 0.52]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8), baseMat);
        arm.position.set(ax, 1.18, 0);
        arm.rotation.z = ax < 0 ? 0.2 : -0.2;
        group.add(arm);
      }
      break;
    }

    case 'table': {
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 1.0), baseMat);
      top.position.y = 0.85;
      group.add(top);
      for (const [lx, lz] of [[-0.8, -0.4], [0.8, -0.4], [-0.8, 0.4], [0.8, 0.4]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 8), baseMat);
        leg.position.set(lx, 0.425, lz);
        group.add(leg);
      }
      break;
    }

    case 'chair': {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.7), baseMat);
      seat.position.y = 0.5;
      group.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.1), baseMat);
      back.position.set(0, 0.85, -0.3);
      group.add(back);
      for (const [lx, lz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), baseMat);
        leg.position.set(lx, 0.25, lz);
        group.add(leg);
      }
      break;
    }

    case 'lamp': {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.06, 2.0, 8),
        makeStandardMat('#334155', { metalness: 0.7 })
      );
      pole.position.y = 1.0;
      group.add(pole);

      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.42, 14, 1, true),
        makeStandardMat(obj.emissive || '#fde047', {
          emissive: obj.emissive || '#fde047',
          emissiveIntensity: 1.5,
        })
      );
      shade.position.y = 2.05;
      group.add(shade);
      break;
    }

    case 'crystal': {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.8, 0),
        makeStandardMat(obj.color, {
          emissive: obj.emissive || obj.color,
          emissiveIntensity: 0.8,
          metalness: 0.6,
          roughness: 0.15,
        })
      );
      group.add(gem);
      break;
    }

    case 'cloud': {
      const cloudMat = makeStandardMat(obj.color || '#ffffff', { roughness: 0.95, metalness: 0 });
      for (const [cx, cy, cz, r] of [
        [0, 0, 0, 0.7],
        [-0.65, -0.1, 0.1, 0.52],
        [0.65, -0.08, -0.05, 0.55],
      ]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
        puff.position.set(cx, cy, cz);
        group.add(puff);
      }
      break;
    }

    case 'island': {
      const sand = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 0.65, 24), baseMat);
      sand.position.y = 0.25;
      group.add(sand);
      break;
    }

    case 'sphere':
      group.add(new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 16), baseMat));
      break;
    case 'cylinder':
      group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 16), baseMat));
      break;
    case 'cone':
      group.add(new THREE.Mesh(new THREE.ConeGeometry(0.6, 1, 16), baseMat));
      break;
    case 'torus':
      group.add(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 12, 36), baseMat));
      break;
    case 'box':
    default:
      group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), baseMat));
      break;
  }

  return group;
}

export class Prompt3DSceneController {
  private scene = new THREE.Scene();
  private currentSpecKey = '';
  private animatedItems: AnimatedItem[] = [];
  private particlePoints: THREE.Points | null = null;
  private particleMode: Prompt3DSceneSpec['particles'] = 'none';
  private skyTex: THREE.CanvasTexture | null = null;

  private clearScene(): void {
    this.scene.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.skyTex?.dispose();
    this.skyTex = null;
    this.animatedItems = [];
    this.particlePoints = null;
  }

  private buildScene(spec: Prompt3DSceneSpec): void {
    this.clearScene();
    this.particleMode = spec.particles;

    // Sky background & fog
    this.skyTex = createSkyTexture(spec.skyTop, spec.skyBottom);
    this.scene.background = this.skyTex;
    this.scene.fog = new THREE.FogExp2(spec.fogColor, spec.fogDensity);

    // Lighting
    const ambient = new THREE.HemisphereLight(spec.ambientColor, spec.groundColor, spec.ambientIntensity);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(spec.sunColor, spec.sunIntensity);
    sun.position.set(...spec.sunPosition);
    this.scene.add(sun);

    if (spec.accentColor) {
      const accent = new THREE.PointLight(spec.accentColor, 2.4, 24);
      accent.position.set(-4, 4.5, 4);
      this.scene.add(accent);
    }

    // Ground
    if (spec.groundType !== 'none') {
      const groundGeo = new THREE.PlaneGeometry(80, 80, 24, 24);
      groundGeo.rotateX(-Math.PI / 2);
      if (spec.groundType === 'hills') {
        const pos = groundGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const gx = pos.getX(i);
          const gz = pos.getZ(i);
          const dist = Math.hypot(gx, gz);
          if (dist > 4.5) {
            pos.setY(i, Math.sin(gx * 0.25) * Math.cos(gz * 0.25) * 0.65);
          }
        }
        groundGeo.computeVertexNormals();
      }
      const groundMat = makeStandardMat(spec.groundColor, {
        metalness: spec.groundType === 'water' ? 0.65 : spec.groundType === 'grid' ? 0.4 : 0.05,
        roughness: spec.groundType === 'water' ? 0.18 : 0.85,
      });
      const ground = new THREE.Mesh(groundGeo, groundMat);
      this.scene.add(ground);

      if (spec.groundType === 'grid') {
        const grid = new THREE.GridHelper(60, 40, spec.accentColor || '#38bdf8', '#1e293b');
        grid.position.y = 0.02;
        this.scene.add(grid);
      }
    }

    // Objects
    spec.objects.forEach((obj, idx) => {
      const mesh = buildPrefabMesh(obj);
      mesh.position.set(...obj.position);
      if (obj.rotation) mesh.rotation.set(...obj.rotation);
      mesh.scale.set(...obj.scale);
      this.scene.add(mesh);

      const anim = obj.animate || 'none';
      if (anim !== 'none') {
        this.animatedItems.push({
          group: mesh,
          basePos: new THREE.Vector3(...obj.position),
          baseRot: new THREE.Euler(...(obj.rotation || [0, 0, 0])),
          baseScale: new THREE.Vector3(...obj.scale),
          animate: anim,
          phase: idx * 1.17,
        });
      }
    });

    // Particles
    if (spec.particles !== 'none') {
      const count = spec.particles === 'stars' ? 420 : 220;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 32;
        positions[i * 3 + 1] = (((i * 37) % 100) / 100) * 14 + 0.5;
        positions[i * 3 + 2] = (((i * 91) % 100) / 100 - 0.5) * 32;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pColor =
        spec.particles === 'fireflies'
          ? '#fde047'
          : spec.particles === 'neon-dust'
            ? spec.accentColor || '#22d3ee'
            : spec.particles === 'rain'
              ? '#93c5fd'
              : '#ffffff';
      const mat = new THREE.PointsMaterial({
        color: pColor,
        size: spec.particles === 'stars' ? 0.14 : 0.11,
        transparent: true,
        opacity: 0.85,
      });
      this.particlePoints = new THREE.Points(geo, mat);
      this.scene.add(this.particlePoints);
    }
  }

  render(
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    spec: Prompt3DSceneSpec,
    timeSec: number,
    durationSec: number,
    speed = 1
  ): void {
    const key = `${spec.prompt}|${spec.cameraMode}|${spec.objects.length}|${spec.skyTop}|${spec.particles}`;
    if (key !== this.currentSpecKey) {
      this.currentSpecKey = key;
      this.buildScene(spec);
    }

    const t = timeSec * speed;
    const progress = Math.max(0, Math.min(1, timeSec / Math.max(0.1, durationSec)));

    // Animate dynamic objects
    for (const item of this.animatedItems) {
      switch (item.animate) {
        case 'float':
          item.group.position.y = item.basePos.y + Math.sin(t * 2.0 + item.phase) * 0.32;
          item.group.rotation.y = item.baseRot.y + t * 0.45;
          break;
        case 'spin':
          item.group.rotation.y = item.baseRot.y + t * 0.7;
          break;
        case 'drive': {
          const dir = Math.cos(item.baseRot.y) >= 0 ? 1 : -1;
          const span = 18;
          const offset = ((t * 4.2 * dir + item.basePos.z + span / 2) % span + span) % span - span / 2;
          item.group.position.z = offset;
          break;
        }
        case 'pulse': {
          const s = 1 + Math.sin(t * 3.0 + item.phase) * 0.1;
          item.group.scale.set(item.baseScale.x * s, item.baseScale.y * s, item.baseScale.z * s);
          break;
        }
        case 'orbit': {
          const r = Math.hypot(item.basePos.x, item.basePos.z) || 4;
          const baseA = Math.atan2(item.basePos.z, item.basePos.x);
          const a = baseA + t * 0.45;
          item.group.position.set(Math.cos(a) * r, item.basePos.y + Math.sin(t + item.phase) * 0.25, Math.sin(a) * r);
          item.group.rotation.y = -a;
          break;
        }
      }
    }

    // Animate particles
    if (this.particlePoints) {
      if (this.particleMode === 'snow' || this.particleMode === 'rain') {
        const fallSpeed = this.particleMode === 'rain' ? 9.0 : 1.4;
        this.particlePoints.position.y = -((t * fallSpeed) % 8);
      } else {
        this.particlePoints.rotation.y = t * 0.06;
      }
    }

    // Camera animation
    const aspect = camera.aspect || 16 / 9;
    const distScale = aspect < 0.85 ? 1.38 : aspect < 1.2 ? 1.15 : 1.0;
    const dist = (spec.cameraDistance || 11) * distScale;
    const h = spec.cameraHeight || 3.5;
    const lookY = spec.lookAtY ?? 1.5;

    switch (spec.cameraMode) {
      case 'flythrough':
        camera.position.set(Math.sin(progress * Math.PI * 1.2) * 1.4, h, dist - progress * dist * 1.15);
        camera.lookAt(0, lookY, -6);
        break;
      case 'dolly-in':
        camera.position.set(Math.sin(progress * 0.6) * 1.2, h, dist * (1.15 - progress * 0.45));
        camera.lookAt(0, lookY, 0);
        break;
      case 'pan':
        camera.position.set(-4.5 + progress * 9.0, h, dist);
        camera.lookAt(-1.5 + progress * 3.0, lookY, 0);
        break;
      case 'low-angle': {
        const angle = -0.5 + progress * 1.0;
        camera.position.set(Math.sin(angle) * dist * 0.85, Math.max(1.1, h * 0.42), Math.cos(angle) * dist * 0.85);
        camera.lookAt(0, lookY + 1.1, 0);
        break;
      }
      case 'orbit':
      default: {
        const angle = -0.65 + progress * Math.PI * 1.15;
        camera.position.set(Math.sin(angle) * dist, h + Math.sin(progress * Math.PI) * 0.4, Math.cos(angle) * dist);
        camera.lookAt(0, lookY, 0);
        break;
      }
    }

    renderer.render(this.scene, camera);
  }

  dispose(): void {
    this.clearScene();
  }
}
