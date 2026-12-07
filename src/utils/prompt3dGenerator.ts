import type {
  Prompt3DActor,
  Prompt3DActorAction,
  Prompt3DCameraMode,
  Prompt3DObject,
  Prompt3DObjectType,
  Prompt3DParticleMode,
  Prompt3DSceneSpec,
} from '../types/editor';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashPrompt(prompt: string, extraSeed = 1): number {
  let h = extraSeed * 2654435761;
  for (let i = 0; i < prompt.length; i++) {
    h = (h * 31 + prompt.charCodeAt(i)) | 0;
  }
  return Math.abs(h) || 1337;
}

type WorldTheme =
  | 'market'
  | 'cyberpunk'
  | 'space'
  | 'forest'
  | 'beach'
  | 'studio'
  | 'desert'
  | 'snow'
  | 'futuristic';

function detectWorldTheme(lower: string): WorldTheme {
  if (/(pasar|belanja|warung|penjual|pedagang|toko|market|shop|buah|sayur)/.test(lower)) {
    return 'market';
  }
  if (/(cyberpunk|neon|kota malam|futuris|gedung|metropolis|city|skyscraper)/.test(lower)) {
    return 'cyberpunk';
  }
  if (/(angkasa|planet|roket|galaksi|bintang|saturnus|bulan|mars|space|astronot|orbit)/.test(lower)) {
    return 'space';
  }
  if (/(pantai|pulau|laut|ombak|kelapa|tropis|beach|ocean|island|mercusuar)/.test(lower)) {
    return 'beach';
  }
  if (/(salju|winter|kutub|es|beku|snow|christmas|natal)/.test(lower)) {
    return 'snow';
  }
  if (/(gurun|piramida|mesir|pasir|desert|pyramid|sphinx)/.test(lower)) {
    return 'desert';
  }
  if (/(studio|kamar|ruang tamu|kantor|kafe|meja|kursi|podcast|interior|room|papan tulis|kelas|menjelaskan|presentasi)/.test(lower)) {
    return 'studio';
  }
  if (/(hutan|gunung|alam|desa|pinus|pohon|forest|mountain|nature|lembah|taman)/.test(lower)) {
    return 'forest';
  }
  return 'futuristic';
}

function detectActorAction(lower: string, theme: WorldTheme): Prompt3DActorAction {
  if (/(belanja|beli|pasar|tawar|shop|penjual)/.test(lower) || theme === 'market') return 'shop';
  if (/(menjelaskan|jelaskan|presentasi|ngajar|materi|fakta|papan|explain)/.test(lower)) return 'explain';
  if (/(berjalan|jalan|lari|melangkah|walk|stroll)/.test(lower)) return 'walk';
  if (/(ngobrol|bicara|diskusi|teman|dua|berdua|kopi|talk|chat)/.test(lower)) return 'talk';
  if (/(lompat|senang|gembira|rayakan|juara|menang|celebrate|jump)/.test(lower)) return 'celebrate';
  if (/(halo|hai|sapa|melambai|wave)/.test(lower)) return 'wave';
  return theme === 'studio' ? 'explain' : 'walk';
}

function makeTitleFromPrompt(prompt: string): string {
  const words = prompt.trim().split(/\s+/).filter(Boolean).slice(0, 5);
  return words.length > 0 ? words.join(' ') : 'Adegan 3D';
}

/**
 * Generates a rich, deterministic Three.js 3D Scene Blueprint from any Indonesian/English prompt.
 * Works 100% locally in the browser with zero API keys.
 */
export function generatePrompt3DSceneLocal(
  prompt: string,
  seedOffset = 1,
  cameraOverride?: Prompt3DCameraMode,
  actionOverride?: Prompt3DActorAction
): Prompt3DSceneSpec {
  const clean = prompt.trim() || 'Stickman blangkon berjalan belanja di pasar tradisional dengan penjual';
  const lower = clean.toLowerCase();
  const rand = seededRandom(hashPrompt(lower, seedOffset));
  const theme = detectWorldTheme(lower);

  const isNight = /(malam|gelap|night|dark|neon|cyberpunk|angkasa|space|bintang)/.test(lower);
  const isSunset = /(senja|sunset|sore|jingga|orange|matahari terbenam)/.test(lower);
  const wantsRain = /(hujan|rain|badai|storm)/.test(lower);
  const wantsSnow = /(salju|snow|winter)/.test(lower);

  const objects: Prompt3DObject[] = [];
  const actors: Prompt3DActor[] = [];
  let skyTop = '#1e3a8a';
  let skyBottom = '#93c5fd';
  let fogColor = '#bfdbfe';
  let fogDensity = 0.022;
  let groundColor = '#3f7d44';
  let groundType: Prompt3DSceneSpec['groundType'] = 'flat';
  let ambientColor = '#ffffff';
  let ambientIntensity = 0.7;
  let sunColor = '#fff7ed';
  let sunIntensity = 1.4;
  let sunPosition: [number, number, number] = [10, 16, 8];
  let accentColor: string | undefined;
  let cameraMode: Prompt3DCameraMode = 'orbit';
  let cameraHeight = 4.2;
  let cameraDistance = 12;
  let lookAtY = 1.8;
  let particles: Prompt3DParticleMode = 'none';

  switch (theme) {
    case 'market': {
      skyTop = isSunset ? '#9a3412' : '#0284c7';
      skyBottom = isSunset ? '#fed7aa' : '#e0f2fe';
      fogColor = isSunset ? '#ffedd5' : '#f0f9ff';
      fogDensity = 0.018;
      groundColor = '#78716c';
      groundType = 'flat';
      ambientColor = '#fef3c7';
      ambientIntensity = 0.85;
      sunColor = '#fde68a';
      sunIntensity = 1.55;
      cameraMode = 'pan';
      cameraHeight = 2.9;
      cameraDistance = 8.4;
      lookAtY = 1.35;
      particles = 'none';

      // Traditional market stalls lining the street
      const stallColors = ['#dc2626', '#0d9488', '#ea580c', '#2563eb'];
      objects.push(
        { type: 'market-stall', position: [0, 0, -1.2], scale: [1.15, 1.15, 1.15], color: stallColors[0] },
        { type: 'market-stall', position: [-3.8, 0, -1.5], rotation: [0, 0.18, 0], scale: [1.05, 1.05, 1.05], color: stallColors[1] },
        { type: 'market-stall', position: [3.8, 0, -1.5], rotation: [0, -0.18, 0], scale: [1.05, 1.05, 1.05], color: stallColors[2] },
        { type: 'market-stall', position: [-6.6, 0, 1.6], rotation: [0, 0.9, 0], scale: [1.0, 1.0, 1.0], color: stallColors[3] },
        { type: 'tree', position: [-5.8, 0, -4.2], scale: [1.1, 1.2, 1.1], color: '#16a34a' },
        { type: 'tree', position: [6.0, 0, -4.0], scale: [1.2, 1.3, 1.2], color: '#15803d' },
        { type: 'house', position: [0.5, 0, -6.5], scale: [1.5, 1.4, 1.3], color: '#fef3c7', emissive: '#fbbf24' },
        { type: 'cloud', position: [-3.5, 6.2, -5], scale: [1.2, 0.8, 1.0], color: '#ffffff', animate: 'float' },
        { type: 'cloud', position: [4.2, 6.6, -6], scale: [1.3, 0.85, 1.0], color: '#ffffff', animate: 'float' }
      );

      // Interacting 3D Stickmen: Shopper walks up to stall & buys from Vendor!
      actors.push(
        {
          id: 'main-shopper',
          role: 'main',
          hasBlangkon: true,
          shirtColor: '#f8fafc',
          sarungColor: '#9f1239',
          startPosition: [-3.6, 0, 1.8],
          endPosition: [-0.25, 0, 0.65],
          facingYaw: Math.PI,
          action: actionOverride || 'shop',
          heldItem: 'shopping-bag',
          speechBubble: 'Beli buahnya pak!',
        },
        {
          id: 'market-vendor',
          role: 'vendor',
          hasBlangkon: false,
          shirtColor: '#0f766e',
          sarungColor: '#1e293b',
          startPosition: [0.1, 0, -1.75],
          facingYaw: 0,
          action: 'talk',
          heldItem: 'none',
          speechBubble: 'Silakan, segar-segar!',
        }
      );
      break;
    }

    case 'cyberpunk': {
      skyTop = '#050816';
      skyBottom = '#2e1065';
      fogColor = '#1e1b4b';
      fogDensity = 0.032;
      groundColor = '#0f172a';
      groundType = 'grid';
      ambientColor = '#a855f7';
      ambientIntensity = 0.55;
      sunColor = '#38bdf8';
      sunIntensity = 1.1;
      accentColor = '#ec4899';
      cameraMode = 'flythrough';
      cameraHeight = 3.6;
      cameraDistance = 13;
      lookAtY = 2.6;
      particles = wantsRain ? 'rain' : 'neon-dust';

      const neonPalette = ['#06b6d4', '#ec4899', '#a855f7', '#3b82f6', '#22d3ee'];
      for (let i = 0; i < 16; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = side * (3.2 + rand() * 7.5);
        const z = -12 + i * 1.65 + (rand() - 0.5) * 1.2;
        const h = 3.2 + rand() * 6.5;
        const w = 1.3 + rand() * 1.4;
        objects.push({
          type: 'building',
          position: [x, 0, z],
          scale: [w, h, w],
          color: '#111827',
          emissive: neonPalette[Math.floor(rand() * neonPalette.length)],
          metalness: 0.7,
          roughness: 0.25,
        });
      }
      // Flying / driving neon cars
      objects.push(
        {
          type: 'car',
          position: [-1.1, 0.35, -3],
          scale: [1, 1, 1],
          color: '#06b6d4',
          emissive: '#22d3ee',
          animate: 'drive',
        },
        {
          type: 'car',
          position: [1.1, 1.8, 2.5],
          rotation: [0, Math.PI, 0],
          scale: [0.95, 0.95, 0.95],
          color: '#ec4899',
          emissive: '#f472b6',
          animate: 'drive',
        }
      );
      break;
    }

    case 'space': {
      skyTop = '#020617';
      skyBottom = '#0f172a';
      fogColor = '#020617';
      fogDensity = 0.012;
      groundColor = '#020617';
      groundType = 'none';
      ambientColor = '#6366f1';
      ambientIntensity = 0.45;
      sunColor = '#fde68a';
      sunIntensity = 1.8;
      sunPosition = [14, 10, 12];
      accentColor = '#38bdf8';
      cameraMode = 'orbit';
      cameraHeight = 2.8;
      cameraDistance = 12.5;
      lookAtY = 0.5;
      particles = 'stars';

      objects.push({
        type: 'planet',
        position: [0, 0.6, 0],
        scale: [2.2, 2.2, 2.2],
        color: '#f59e0b',
        emissive: '#78350f',
        roughness: 0.7,
        animate: 'spin',
      });
      objects.push({
        type: 'rocket',
        position: [-4.2, 1.4, 2.2],
        rotation: [0.25, 0.4, -0.35],
        scale: [1.15, 1.15, 1.15],
        color: '#f8fafc',
        emissive: '#ef4444',
        animate: 'float',
      });
      // Orbiting moons & crystals/asteroids
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const r = 4.6 + rand() * 2.5;
        objects.push({
          type: i % 2 === 0 ? 'sphere' : 'crystal',
          position: [Math.cos(angle) * r, (rand() - 0.5) * 3.0, Math.sin(angle) * r],
          scale: [0.45 + rand() * 0.4, 0.45 + rand() * 0.4, 0.45 + rand() * 0.4],
          color: i % 2 === 0 ? '#94a3b8' : '#38bdf8',
          emissive: i % 2 === 0 ? '#1e293b' : '#0284c7',
          animate: 'orbit',
        });
      }
      break;
    }

    case 'beach': {
      skyTop = isSunset ? '#7c2d12' : '#0284c7';
      skyBottom = isSunset ? '#fdba74' : '#bae6fd';
      fogColor = isSunset ? '#fed7aa' : '#e0f2fe';
      fogDensity = 0.018;
      groundColor = '#0ea5e9';
      groundType = 'water';
      ambientColor = '#fef3c7';
      ambientIntensity = 0.8;
      sunColor = isSunset ? '#fb923c' : '#fef08a';
      sunIntensity = 1.6;
      cameraMode = 'orbit';
      cameraHeight = 3.8;
      cameraDistance = 12;
      lookAtY = 1.4;
      particles = 'none';

      objects.push({
        type: 'island',
        position: [0, -0.2, 0],
        scale: [4.5, 1.0, 4.5],
        color: '#fde68a',
        roughness: 0.9,
      });
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2 + 0.3;
        const r = 1.8 + rand() * 1.4;
        objects.push({
          type: 'palm-tree',
          position: [Math.cos(angle) * r, 0.45, Math.sin(angle) * r],
          rotation: [0, rand() * Math.PI * 2, 0],
          scale: [1.0 + rand() * 0.4, 1.0 + rand() * 0.5, 1.0 + rand() * 0.4],
          color: '#16a34a',
        });
      }
      objects.push({
        type: 'house',
        position: [0.2, 0.5, -0.3],
        rotation: [0, 0.5, 0],
        scale: [1.1, 1.1, 1.1],
        color: '#fef3c7',
        emissive: '#f59e0b',
      });
      for (let i = 0; i < 4; i++) {
        objects.push({
          type: 'cloud',
          position: [-6 + i * 4, 6.2 + rand() * 1.5, -5 + (rand() - 0.5) * 4],
          scale: [1.3, 0.9, 1.1],
          color: '#ffffff',
          animate: 'float',
        });
      }
      break;
    }

    case 'snow': {
      skyTop = '#1e293b';
      skyBottom = '#cbd5e1';
      fogColor = '#e2e8f0';
      fogDensity = 0.025;
      groundColor = '#f1f5f9';
      groundType = 'hills';
      ambientColor = '#e0f2fe';
      ambientIntensity = 0.85;
      sunColor = '#ffffff';
      sunIntensity = 1.3;
      cameraMode = 'orbit';
      cameraHeight = 3.5;
      cameraDistance = 11.5;
      lookAtY = 1.5;
      particles = 'snow';

      for (let i = 0; i < 4; i++) {
        objects.push({
          type: 'mountain',
          position: [-8 + i * 5.2, 0, -8 - rand() * 3],
          scale: [3.4 + rand(), 4.5 + rand() * 2.5, 3.4 + rand()],
          color: '#64748b',
        });
      }
      for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * Math.PI * 2;
        const r = 3.2 + rand() * 3.5;
        objects.push({
          type: 'pine-tree',
          position: [Math.cos(angle) * r, 0, Math.sin(angle) * r],
          scale: [0.9 + rand() * 0.5, 1.0 + rand() * 0.6, 0.9 + rand() * 0.5],
          color: '#1e3a5f',
        });
      }
      objects.push({
        type: 'house',
        position: [0, 0, 0],
        scale: [1.3, 1.25, 1.3],
        color: '#7c2d12',
        emissive: '#fbbf24',
      });
      break;
    }

    case 'desert': {
      skyTop = '#9a3412';
      skyBottom = '#fde68a';
      fogColor = '#fed7aa';
      fogDensity = 0.02;
      groundColor = '#eab308';
      groundType = 'hills';
      ambientColor = '#fef3c7';
      ambientIntensity = 0.8;
      sunColor = '#fb923c';
      sunIntensity = 1.8;
      cameraMode = 'pan';
      cameraHeight = 3.4;
      cameraDistance = 12.5;
      lookAtY = 1.8;

      objects.push(
        { type: 'pyramid', position: [-3.5, 0, -2.5], scale: [3.8, 3.4, 3.8], color: '#d97706' },
        { type: 'pyramid', position: [1.5, 0, -0.8], scale: [4.8, 4.4, 4.8], color: '#f59e0b' },
        { type: 'pyramid', position: [5.5, 0, -3.5], scale: [2.8, 2.6, 2.8], color: '#b45309' },
        { type: 'palm-tree', position: [-2.2, 0, 3.2], scale: [1.1, 1.2, 1.1], color: '#15803d' }
      );
      break;
    }

    case 'studio': {
      skyTop = '#18181b';
      skyBottom = '#27272a';
      fogColor = '#18181b';
      fogDensity = 0.028;
      groundColor = '#27272a';
      groundType = 'grid';
      ambientColor = '#e4e4e7';
      ambientIntensity = 0.7;
      sunColor = '#fef3c7';
      sunIntensity = 1.3;
      accentColor = '#14b8a6';
      cameraMode = 'dolly-in';
      cameraHeight = 2.6;
      cameraDistance = 8.5;
      lookAtY = 1.3;
      particles = 'neon-dust';

      objects.push(
        { type: 'table', position: [0, 0, 0], scale: [1.6, 1.0, 1.1], color: '#78350f' },
        { type: 'chair', position: [0, 0, 1.3], rotation: [0, Math.PI, 0], scale: [1, 1, 1], color: '#0f172a' },
        { type: 'lamp', position: [-2.6, 0, -1.2], scale: [1.1, 1.1, 1.1], color: '#f8fafc', emissive: '#fde047' },
        { type: 'lamp', position: [2.6, 0, -1.2], scale: [1.1, 1.1, 1.1], color: '#f8fafc', emissive: '#22d3ee' },
        { type: 'tree', position: [3.2, 0, 0.8], scale: [0.65, 0.65, 0.65], color: '#22c55e' },
        { type: 'crystal', position: [0, 1.65, 0], scale: [0.45, 0.6, 0.45], color: '#14b8a6', emissive: '#2dd4bf', animate: 'float' }
      );
      break;
    }

    case 'forest': {
      skyTop = isNight ? '#0f172a' : isSunset ? '#7c2d12' : '#0284c7';
      skyBottom = isNight ? '#1e3a5f' : isSunset ? '#fdba74' : '#bae6fd';
      fogColor = isNight ? '#1e293b' : isSunset ? '#fed7aa' : '#dcfce7';
      fogDensity = 0.022;
      groundColor = isNight ? '#14532d' : '#22c55e';
      groundType = 'hills';
      ambientColor = isNight ? '#60a5fa' : '#fef9c3';
      ambientIntensity = isNight ? 0.5 : 0.8;
      sunColor = isSunset ? '#fb923c' : '#fef08a';
      sunIntensity = isNight ? 0.6 : 1.5;
      cameraMode = 'orbit';
      cameraHeight = 3.6;
      cameraDistance = 12;
      lookAtY = 1.6;
      particles = isNight ? 'fireflies' : wantsRain ? 'rain' : 'none';

      for (let i = 0; i < 4; i++) {
        objects.push({
          type: 'mountain',
          position: [-8 + i * 5.2, 0, -8.5 - rand() * 2],
          scale: [3.6 + rand(), 4.2 + rand() * 2.2, 3.6 + rand()],
          color: '#334155',
        });
      }
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const r = 2.8 + rand() * 4.5;
        objects.push({
          type: i % 2 === 0 ? 'pine-tree' : 'tree',
          position: [Math.cos(angle) * r, 0, Math.sin(angle) * r],
          scale: [0.9 + rand() * 0.5, 1.0 + rand() * 0.6, 0.9 + rand() * 0.5],
          color: i % 2 === 0 ? '#15803d' : '#16a34a',
        });
      }
      objects.push({
        type: 'house',
        position: [0, 0, 0],
        scale: [1.15, 1.15, 1.15],
        color: '#b45309',
        emissive: '#fbbf24',
      });
      for (let i = 0; i < 3; i++) {
        objects.push({
          type: 'cloud',
          position: [-5 + i * 5, 6.2 + rand(), -4],
          scale: [1.3, 0.85, 1.1],
          color: '#ffffff',
          animate: 'float',
        });
      }
      break;
    }

    case 'futuristic':
    default: {
      skyTop = '#0f172a';
      skyBottom = '#312e81';
      fogColor = '#1e1b4b';
      fogDensity = 0.025;
      groundColor = '#1e293b';
      groundType = 'grid';
      ambientColor = '#818cf8';
      ambientIntensity = 0.65;
      sunColor = '#38bdf8';
      sunIntensity = 1.4;
      accentColor = '#2dd4bf';
      cameraMode = 'orbit';
      cameraHeight = 3.2;
      cameraDistance = 10.5;
      lookAtY = 1.6;
      particles = 'neon-dust';

      objects.push(
        {
          type: 'crystal',
          position: [0, 2.2, 0],
          scale: [1.2, 1.8, 1.2],
          color: '#2dd4bf',
          emissive: '#14b8a6',
          metalness: 0.8,
          roughness: 0.15,
          animate: 'float',
        },
        {
          type: 'torus',
          position: [0, 2.2, 0],
          rotation: [Math.PI / 3, 0, 0],
          scale: [2.2, 2.2, 2.2],
          color: '#818cf8',
          emissive: '#4f46e5',
          metalness: 0.85,
          roughness: 0.2,
          animate: 'spin',
        }
      );
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        objects.push({
          type: 'cylinder',
          position: [Math.cos(angle) * 4.5, 1.1, Math.sin(angle) * 4.5],
          scale: [0.45, 2.2, 0.45],
          color: '#334155',
          emissive: i % 2 === 0 ? '#06b6d4' : '#a855f7',
          metalness: 0.7,
          roughness: 0.25,
        });
      }
      break;
    }
  }

  // Inject explicitly requested hero objects if not already present
  const hasType = (t: Prompt3DObjectType) => objects.some((o) => o.type === t);
  if (/(robot|android|cyborg|ai)/.test(lower) && !hasType('robot')) {
    objects.push({
      type: 'robot',
      position: [0, 0, 1.8],
      scale: [1.15, 1.15, 1.15],
      color: '#e2e8f0',
      emissive: '#38bdf8',
      animate: 'float',
    });
  }
  if (/(roket|rocket|pesawat)/.test(lower) && !hasType('rocket')) {
    objects.push({
      type: 'rocket',
      position: [2.5, 2.4, 0.5],
      scale: [1.1, 1.1, 1.1],
      color: '#f8fafc',
      emissive: '#f97316',
      animate: 'float',
    });
  }
  if (/(mobil|car|kendaraan)/.test(lower) && !hasType('car')) {
    objects.push({
      type: 'car',
      position: [0, 0.35, 2.6],
      scale: [1.1, 1.1, 1.1],
      color: '#ef4444',
      emissive: '#fbbf24',
      animate: 'drive',
    });
  }
  if (/(kristal|crystal|permata|berlian)/.test(lower) && !hasType('crystal')) {
    objects.push({
      type: 'crystal',
      position: [-2.2, 1.8, 1.5],
      scale: [0.85, 1.3, 0.85],
      color: '#38bdf8',
      emissive: '#0ea5e9',
      animate: 'float',
    });
  }
  if (wantsSnow) particles = 'snow';
  if (wantsRain) particles = 'rain';

  // Universal 3D Stickman actor & interaction injection
  const mentionsCharacter =
    /(stickman|stikman|orang|karakter|menjelaskan|jelaskan|presentasi|berjalan|jalan|belanja|ngobrol|bicara|teman|dua|berdua|kopi|lompat|senang|rayakan|melambai|halo)/.test(
      lower
    ) ||
    theme === 'studio' ||
    Boolean(actionOverride);

  if (actors.length === 0 && mentionsCharacter) {
    const resolvedAction = actionOverride || detectActorAction(lower, theme);
    const wantsWhiteboard =
      resolvedAction === 'explain' || /(papan|materi|presentasi|menjelaskan|kelas)/.test(lower);
    if (wantsWhiteboard && !hasType('whiteboard')) {
      objects.push({
        type: 'whiteboard',
        position: [1.65, 0, -0.4],
        rotation: [0, -0.22, 0],
        scale: [1.15, 1.15, 1.15],
        color: '#f8fafc',
        emissive: '#38bdf8',
      });
    }

    const startPos: [number, number, number] =
      resolvedAction === 'walk'
        ? [-3.8, 0, 2.0]
        : resolvedAction === 'shop'
          ? [-3.4, 0, 2.0]
          : resolvedAction === 'explain'
            ? [-0.55, 0, 0.7]
            : [-1.1, 0, 1.4];
    const endPos: [number, number, number] | undefined =
      resolvedAction === 'walk'
        ? [3.8, 0, 2.0]
        : resolvedAction === 'shop'
          ? [-0.2, 0, 0.8]
          : undefined;

    actors.push({
      id: 'main-stickman',
      role: 'main',
      hasBlangkon: true,
      shirtColor: '#f8fafc',
      sarungColor: '#9f1239',
      startPosition: startPos,
      endPosition: endPos,
      facingYaw: resolvedAction === 'talk' ? 0.8 : 0,
      action: resolvedAction,
      heldItem:
        resolvedAction === 'explain'
          ? 'pointer'
          : resolvedAction === 'shop'
            ? 'shopping-bag'
            : /(kopi|kafe|minum)/.test(lower)
              ? 'coffee'
              : 'none',
      speechBubble:
        resolvedAction === 'explain'
          ? 'Perhatikan poin ini!'
          : resolvedAction === 'shop'
            ? 'Saya mau beli ini!'
            : resolvedAction === 'talk'
              ? 'Wah, keren banget!'
              : resolvedAction === 'celebrate'
                ? 'Berhasil! Hore!'
                : resolvedAction === 'wave'
                  ? 'Halo semuanya!'
                  : undefined,
    });

    // Add partner stickman when talking / two characters mentioned
    if (resolvedAction === 'talk' || /(teman|dua|berdua|penjual|partner|dialog)/.test(lower)) {
      actors.push({
        id: 'friend-stickman',
        role: 'friend',
        hasBlangkon: false,
        shirtColor: '#38bdf8',
        sarungColor: '#065f46',
        startPosition: [1.2, 0, 1.4],
        facingYaw: -0.8,
        action: 'talk',
        heldItem: /(kopi|kafe|minum)/.test(lower) ? 'coffee' : 'none',
        speechBubble: 'Setuju banget!',
      });
    }
  } else if (actionOverride && actors.length > 0) {
    actors[0] = {
      ...actors[0],
      action: actionOverride,
      endPosition:
        actionOverride === 'walk'
          ? [3.6, 0, 1.8]
          : actionOverride === 'shop'
            ? [-0.25, 0, 0.65]
            : actors[0].endPosition,
    };
  }

  return {
    prompt: clean,
    title: makeTitleFromPrompt(clean),
    skyTop,
    skyBottom,
    fogColor,
    fogDensity,
    groundColor,
    groundType,
    ambientColor,
    ambientIntensity,
    sunColor,
    sunIntensity,
    sunPosition,
    accentColor,
    cameraMode: cameraOverride || cameraMode,
    cameraHeight,
    cameraDistance,
    lookAtY,
    particles,
    objects,
    actors,
  };
}

const ALLOWED_TYPES = new Set<Prompt3DObjectType>([
  'building', 'tree', 'pine-tree', 'palm-tree', 'mountain', 'planet', 'rocket', 'car',
  'house', 'table', 'chair', 'lamp', 'robot', 'crystal', 'cloud', 'island', 'pyramid',
  'market-stall', 'whiteboard', 'box', 'sphere', 'cylinder', 'cone', 'torus',
]);

/**
 * Generates a 3D Scene Blueprint using Gemini API if an API key is provided,
 * falling back seamlessly to the local procedural 3D world builder.
 */
export async function generatePrompt3DScene(
  prompt: string,
  options: {
    geminiApiKey?: string;
    seedOffset?: number;
    cameraOverride?: Prompt3DCameraMode;
    actionOverride?: Prompt3DActorAction;
  } = {}
): Promise<{ spec: Prompt3DSceneSpec; source: 'gemini' | 'local' }> {
  const { geminiApiKey, seedOffset = 1, cameraOverride, actionOverride } = options;
  const fallback = generatePrompt3DSceneLocal(prompt, seedOffset, cameraOverride, actionOverride);

  const key = (geminiApiKey || '').trim();
  if (!key) {
    return { spec: fallback, source: 'local' };
  }

  try {
    const sysPrompt = `You are a 3D scene director. Convert the user's prompt into a JSON 3D scene blueprint.
Return ONLY valid JSON matching this schema (no markdown):
{
  "title": "short title",
  "skyTop": "#hex", "skyBottom": "#hex", "fogColor": "#hex", "fogDensity": 0.02,
  "groundColor": "#hex", "groundType": "flat|grid|water|hills|none",
  "ambientColor": "#hex", "ambientIntensity": 0.7,
  "sunColor": "#hex", "sunIntensity": 1.4, "sunPosition": [10,16,8],
  "accentColor": "#hex",
  "cameraMode": "orbit|flythrough|dolly-in|pan|low-angle",
  "cameraHeight": 3.5, "cameraDistance": 11, "lookAtY": 1.5,
  "particles": "none|stars|rain|snow|fireflies|neon-dust",
  "objects": [
    {
      "type": "building|tree|pine-tree|palm-tree|mountain|planet|rocket|car|house|table|chair|lamp|robot|crystal|cloud|island|pyramid|box|sphere|cylinder|cone|torus",
      "position": [x,y,z], "rotation": [0,0,0], "scale": [sx,sy,sz],
      "color": "#hex", "emissive": "#hex", "animate": "none|float|spin|drive|pulse|orbit"
    }
  ]
}
Include 8 to 20 well-composed objects around x:[-8..8], z:[-8..8]. Prompt: "${prompt.replace(/"/g, "'")}"`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: sysPrompt }] }],
          generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
        }),
      }
    );

    if (!res.ok) return { spec: fallback, source: 'local' };
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(rawText) as Partial<Prompt3DSceneSpec>;
    if (!Array.isArray(parsed.objects) || parsed.objects.length === 0) {
      return { spec: fallback, source: 'local' };
    }

    const validObjects: Prompt3DObject[] = parsed.objects
      .filter((o) => o && ALLOWED_TYPES.has(o.type))
      .slice(0, 28)
      .map((o) => ({
        type: o.type,
        position: Array.isArray(o.position) && o.position.length === 3 ? o.position : [0, 0, 0],
        rotation: Array.isArray(o.rotation) && o.rotation.length === 3 ? o.rotation : [0, 0, 0],
        scale: Array.isArray(o.scale) && o.scale.length === 3 ? o.scale : [1, 1, 1],
        color: typeof o.color === 'string' ? o.color : '#38bdf8',
        emissive: typeof o.emissive === 'string' ? o.emissive : undefined,
        animate: o.animate || 'none',
      }));

    if (validObjects.length === 0) return { spec: fallback, source: 'local' };

    return {
      spec: {
        ...fallback,
        ...parsed,
        prompt: prompt.trim(),
        cameraMode: cameraOverride || parsed.cameraMode || fallback.cameraMode,
        objects: validObjects,
      },
      source: 'gemini',
    };
  } catch {
    return { spec: fallback, source: 'local' };
  }
}
