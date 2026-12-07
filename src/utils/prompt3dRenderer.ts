import * as THREE from 'three';
import type { Prompt3DActor, Prompt3DObject, Prompt3DSceneSpec } from '../types/editor';

interface AnimatedItem {
  group: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  baseScale: THREE.Vector3;
  animate: NonNullable<Prompt3DObject['animate']>;
  phase: number;
}

interface ActorRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  heldBag?: THREE.Object3D;
  speechSprite?: THREE.Sprite;
  spec: Prompt3DActor;
  index: number;
}

function createSpeechBubbleTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  // Rounded pill bubble
  const x = 16;
  const y = 14;
  const w = 480;
  const h = 92;
  const r = 28;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + w / 2 + 18, y + h);
  ctx.lineTo(x + w / 2, y + h + 26);
  ctx.lineTo(x + w / 2 - 18, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 28), c.width / 2, y + h / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStickmanActorRig(actor: Prompt3DActor, index: number): ActorRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const inkMat = makeStandardMat('#111827', { roughness: 0.7 });
  const skinMat = makeStandardMat('#fef3c7', { roughness: 0.65 });
  const shirtMat = makeStandardMat(actor.shirtColor || '#f8fafc', { roughness: 0.5 });
  const sarungMat = makeStandardMat(actor.sarungColor || '#9f1239', { roughness: 0.7 });

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.65, 12), shirtMat);
  torso.position.y = 1.08;
  bodyGroup.add(torso);

  // Sarung lower wrap
  const sarung = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.34, 12), sarungMat);
  sarung.position.y = 0.68;
  bodyGroup.add(sarung);

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 14), skinMat);
  head.add(skull);

  // Eyes (facing +Z)
  for (const ex of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), inkMat);
    eye.position.set(ex, 0.03, 0.21);
    head.add(eye);
  }
  // Smile
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12, Math.PI), inkMat);
  smile.position.set(0, -0.04, 0.21);
  smile.rotation.z = Math.PI;
  head.add(smile);

  // Optional Nusantara Blangkon cap
  if (actor.hasBlangkon) {
    const blangkonMat = makeStandardMat('#78350f', { roughness: 0.75 });
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      blangkonMat
    );
    cap.position.y = 0.04;
    head.add(cap);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 8, 18), makeStandardMat('#d97706'));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    head.add(rim);

    // Mondolan (back bun of blangkon)
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), blangkonMat);
    bun.position.set(0, 0.03, -0.23);
    head.add(bun);
  }
  bodyGroup.add(head);

  // Arms (pivoted at shoulders)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.24, 1.32, 0);
  const leftArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.56, 8), inkMat);
  leftArmMesh.position.y = -0.26;
  leftArm.add(leftArmMesh);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.24, 1.32, 0);
  const rightArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.56, 8), inkMat);
  rightArmMesh.position.y = -0.26;
  rightArm.add(rightArmMesh);
  bodyGroup.add(rightArm);

  // Held items attached to right hand
  let heldBag: THREE.Object3D | undefined;
  if (actor.heldItem === 'shopping-bag') {
    const bagGroup = new THREE.Group();
    bagGroup.position.set(0, -0.58, 0.06);
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.16), makeStandardMat('#f59e0b'));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 12, Math.PI), inkMat);
    handle.position.y = 0.14;
    bagGroup.add(bag, handle);
    rightArm.add(bagGroup);
    heldBag = bagGroup;
  } else if (actor.heldItem === 'pointer') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.72, 6), makeStandardMat('#38bdf8', { emissive: '#0284c7' }));
    stick.position.set(0, -0.52, 0.25);
    stick.rotation.x = Math.PI / 2.4;
    rightArm.add(stick);
  } else if (actor.heldItem === 'coffee') {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.14, 10), makeStandardMat('#fef3c7'));
    cup.position.set(0, -0.52, 0.08);
    rightArm.add(cup);
  }

  // Legs (pivoted at hips)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.11, 0.56, 0);
  const leftLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.56, 8), inkMat);
  leftLegMesh.position.y = -0.28;
  leftLeg.add(leftLegMesh);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.11, 0.56, 0);
  const rightLegMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.56, 8), inkMat);
  rightLegMesh.position.y = -0.28;
  rightLeg.add(rightLegMesh);
  bodyGroup.add(rightLeg);

  // Optional 3D Speech Bubble sprite above head
  let speechSprite: THREE.Sprite | undefined;
  if (actor.speechBubble) {
    const tex = createSpeechBubbleTexture(actor.speechBubble);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    speechSprite = new THREE.Sprite(mat);
    speechSprite.scale.set(2.1, 0.6, 1);
    speechSprite.position.set(0, 2.38, 0);
    bodyGroup.add(speechSprite);
  }

  root.position.set(...actor.startPosition);
  if (actor.facingYaw !== undefined) {
    root.rotation.y = actor.facingYaw;
  }

  return {
    root,
    bodyGroup,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    heldBag,
    speechSprite,
    spec: actor,
    index,
  };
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

    case 'market-stall': {
      const woodMat = makeStandardMat('#78350f', { roughness: 0.85 });
      // Wooden counter
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.88, 1.05), woodMat);
      counter.position.y = 0.44;
      group.add(counter);

      // 4 support posts
      for (const [px, pz] of [[-1.12, -0.46], [1.12, -0.46], [-1.12, 0.46], [1.12, 0.46]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.35, 8), woodMat);
        post.position.set(px, 1.175, pz);
        group.add(post);
      }

      // Striped market awning roof
      const awning = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.14, 1.55), baseMat);
      awning.position.set(0, 2.35, 0.08);
      awning.rotation.x = 0.18;
      group.add(awning);

      const stripeMat = makeStandardMat('#fef3c7', { roughness: 0.7 });
      for (const sx of [-0.75, 0, 0.75]) {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 1.56), stripeMat);
        stripe.position.set(sx, 2.36, 0.08);
        stripe.rotation.x = 0.18;
        group.add(stripe);
      }

      // Fruit / produce crates on counter
      const fruitColors = ['#ef4444', '#facc15', '#22c55e', '#f97316'];
      for (let i = 0; i < 4; i++) {
        const cx = -0.78 + i * 0.52;
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.48), makeStandardMat('#92400e'));
        crate.position.set(cx, 0.96, 0.1);
        group.add(crate);
        for (let f = 0; f < 3; f++) {
          const fruit = new THREE.Mesh(
            new THREE.SphereGeometry(0.09, 10, 8),
            makeStandardMat(fruitColors[i], { roughness: 0.4 })
          );
          fruit.position.set(cx + (f - 1) * 0.11, 1.08, 0.1 + (f % 2) * 0.08);
          group.add(fruit);
        }
      }
      break;
    }

    case 'whiteboard': {
      const frameMat = makeStandardMat('#334155', { metalness: 0.5, roughness: 0.4 });
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 1.3, 0.08),
        makeStandardMat('#f8fafc', { emissive: '#e2e8f0', emissiveIntensity: 0.25, roughness: 0.3 })
      );
      board.position.y = 1.65;
      group.add(board);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.42, 0.05), frameMat);
      frame.position.set(0, 1.65, -0.02);
      group.add(frame);

      // Stand legs
      for (const lx of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 8), frameMat);
        leg.position.set(lx, 0.55, 0);
        group.add(leg);
      }

      // Bar chart bars on the board
      const barColors = ['#06b6d4', '#f59e0b', '#10b981', '#ec4899'];
      for (let i = 0; i < 4; i++) {
        const bh = 0.25 + i * 0.18;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, bh, 0.04),
          makeStandardMat(barColors[i], { emissive: barColors[i], emissiveIntensity: 0.4 })
        );
        bar.position.set(-0.6 + i * 0.4, 1.2 + bh / 2, 0.05);
        group.add(bar);
      }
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
  private actorRigs: ActorRig[] = [];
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
      } else if (child instanceof THREE.Sprite) {
        child.material.map?.dispose();
        child.material.dispose();
      }
    });
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.skyTex?.dispose();
    this.skyTex = null;
    this.animatedItems = [];
    this.actorRigs = [];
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

    // Articulated 3D Stickman Actors
    if (Array.isArray(spec.actors)) {
      spec.actors.forEach((actor, idx) => {
        const rig = buildStickmanActorRig(actor, idx);
        this.scene.add(rig.root);
        this.actorRigs.push(rig);
      });
    }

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
    const actorKey = (spec.actors || []).map((a) => `${a.id}:${a.action}:${a.speechBubble || ''}`).join(',');
    const key = `${spec.prompt}|${spec.cameraMode}|${spec.objects.length}|${spec.skyTop}|${spec.particles}|${actorKey}`;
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

    // Animate articulated 3D Stickman Actors & Interactions
    for (const rig of this.actorRigs) {
      const a = rig.spec;
      const sx = a.startPosition[0];
      const sy = a.startPosition[1];
      const sz = a.startPosition[2];
      const ex = a.endPosition ? a.endPosition[0] : sx;
      const ey = a.endPosition ? a.endPosition[1] : sy;
      const ez = a.endPosition ? a.endPosition[2] : sz;

      // Reset pose defaults
      rig.leftArm.rotation.set(0, 0, 0.12);
      rig.rightArm.rotation.set(0, 0, -0.12);
      rig.leftLeg.rotation.set(0, 0, 0);
      rig.rightLeg.rotation.set(0, 0, 0);
      rig.head.rotation.set(0, 0, 0);
      rig.bodyGroup.position.y = 0;

      switch (a.action) {
        case 'walk': {
          rig.root.position.set(
            sx + (ex - sx) * progress,
            sy + (ey - sy) * progress,
            sz + (ez - sz) * progress
          );
          const dx = ex - sx;
          const dz = ez - sz;
          if (Math.hypot(dx, dz) > 0.05) {
            rig.root.rotation.y = Math.atan2(dx, dz);
          }
          const stride = Math.sin(t * 7.5);
          rig.leftLeg.rotation.x = stride * 0.65;
          rig.rightLeg.rotation.x = -stride * 0.65;
          rig.leftArm.rotation.x = -stride * 0.55;
          rig.rightArm.rotation.x = stride * 0.55;
          rig.bodyGroup.position.y = Math.abs(Math.cos(t * 7.5)) * 0.08;
          break;
        }

        case 'shop': {
          // Phase 1 (0..0.45): Walk up to the market stall
          // Phase 2 (0.45..0.78): Stop, face stall/vendor, reach out hand to buy & nod
          // Phase 3 (0.78..1.0): Hold shopping bag happily & wave slightly
          if (progress < 0.45) {
            const pWalk = progress / 0.45;
            rig.root.position.set(
              sx + (ex - sx) * pWalk,
              sy + (ey - sy) * pWalk,
              sz + (ez - sz) * pWalk
            );
            rig.root.rotation.y = Math.atan2(ex - sx, ez - sz);
            const stride = Math.sin(t * 7.8);
            rig.leftLeg.rotation.x = stride * 0.62;
            rig.rightLeg.rotation.x = -stride * 0.62;
            rig.leftArm.rotation.x = -stride * 0.5;
            rig.rightArm.rotation.x = stride * 0.5;
            rig.bodyGroup.position.y = Math.abs(Math.cos(t * 7.8)) * 0.07;
            if (rig.heldBag) rig.heldBag.visible = false;
            if (rig.speechSprite) rig.speechSprite.visible = false;
          } else if (progress < 0.78) {
            rig.root.position.set(ex, ey, ez);
            rig.root.rotation.y = a.facingYaw ?? Math.PI;
            // Reach out arm to interact with vendor
            rig.rightArm.rotation.x = -1.15 + Math.sin(t * 5.0) * 0.18;
            rig.leftArm.rotation.x = -0.35 + Math.cos(t * 4.0) * 0.15;
            rig.head.rotation.x = Math.sin(t * 4.5) * 0.12;
            if (rig.heldBag) rig.heldBag.visible = false;
            if (rig.speechSprite) rig.speechSprite.visible = true;
          } else {
            rig.root.position.set(ex, ey, ez);
            rig.root.rotation.y = (a.facingYaw ?? Math.PI) * 0.35;
            rig.rightArm.rotation.x = -0.4;
            rig.leftArm.rotation.z = 2.4 + Math.sin(t * 8.0) * 0.25;
            rig.bodyGroup.position.y = Math.abs(Math.sin(t * 5.0)) * 0.08;
            if (rig.heldBag) rig.heldBag.visible = true;
            if (rig.speechSprite) rig.speechSprite.visible = false;
          }
          break;
        }

        case 'explain': {
          rig.root.position.set(sx, sy, sz);
          rig.root.rotation.y = (a.facingYaw ?? 0) + Math.sin(t * 1.4) * 0.22;
          rig.rightArm.rotation.x = -1.25 + Math.sin(t * 3.8) * 0.35;
          rig.rightArm.rotation.z = -0.45 + Math.cos(t * 2.5) * 0.2;
          rig.leftArm.rotation.x = -0.7 + Math.cos(t * 3.2) * 0.35;
          rig.leftArm.rotation.z = 0.35;
          rig.head.rotation.y = Math.sin(t * 2.0) * 0.22;
          rig.bodyGroup.position.y = Math.sin(t * 3.5) * 0.03;
          if (rig.speechSprite) rig.speechSprite.visible = true;
          break;
        }

        case 'talk': {
          rig.root.position.set(sx, sy, sz);
          if (a.facingYaw !== undefined) rig.root.rotation.y = a.facingYaw;
          const phase = rig.index * 1.8;
          rig.rightArm.rotation.x = -0.85 + Math.sin(t * 4.8 + phase) * 0.32;
          rig.leftArm.rotation.x = -0.65 + Math.cos(t * 4.2 + phase) * 0.28;
          rig.head.rotation.x = Math.sin(t * 4.0 + phase) * 0.12;
          // Alternate speech bubbles nicely for conversation
          if (rig.speechSprite) {
            rig.speechSprite.visible =
              a.role === 'vendor' ? progress >= 0.45 && progress < 0.85 : Math.sin(t * 1.4 + phase) > -0.25;
          }
          break;
        }

        case 'wave': {
          rig.root.position.set(sx, sy, sz);
          rig.rightArm.rotation.z = -2.55 + Math.sin(t * 9.0) * 0.32;
          rig.leftArm.rotation.z = 0.25;
          rig.bodyGroup.position.y = Math.abs(Math.sin(t * 4.5)) * 0.06;
          if (rig.speechSprite) rig.speechSprite.visible = true;
          break;
        }

        case 'celebrate': {
          rig.root.position.set(sx, sy, sz);
          rig.leftArm.rotation.z = 2.6 + Math.sin(t * 8.0) * 0.2;
          rig.rightArm.rotation.z = -2.6 - Math.sin(t * 8.0) * 0.2;
          rig.bodyGroup.position.y = Math.abs(Math.sin(t * 6.0)) * 0.38;
          if (rig.speechSprite) rig.speechSprite.visible = true;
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
