import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  X,
  Sparkles,
  RefreshCw,
  Loader2,
  Plus,
  Camera,
  Clock,
} from 'lucide-react';
import type {
  Prompt3DActorAction,
  Prompt3DCameraMode,
  Prompt3DSceneSpec,
  Scene3DConfig,
  VideoClip,
} from '../types/editor';
import { generatePrompt3DScene, generatePrompt3DSceneLocal } from '../utils/prompt3dGenerator';
import { Scene3DRenderer, create3DClipThumbnail } from '../utils/scene3d';

interface Prompt3DModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd3DClip: (clip: VideoClip) => void;
}

const PROMPT_INSPIRATIONS = [
  'Stickman blangkon berjalan belanja di pasar tradisional dengan penjual',
  'Stickman menjelaskan materi di depan papan tulis studio modern',
  'Dua stickman ngobrol santai minum kopi di kafe',
  'Stickman berjalan di kota cyberpunk malam hari dengan mobil neon',
  'Stickman melompat senang di pantai pulau tropis',
  'Planet saturnus luar angkasa dengan roket dan robot',
];

const Prompt3DModalComponent: React.FC<Prompt3DModalProps> = ({
  isOpen,
  onClose,
  onAdd3DClip,
}) => {
  const [prompt, setPrompt] = useState(PROMPT_INSPIRATIONS[0]);
  const [cameraMode, setCameraMode] = useState<Prompt3DCameraMode>('pan');
  const [actorAction, setActorAction] = useState<'auto' | Prompt3DActorAction>('auto');
  const [duration, setDuration] = useState<number>(6);
  const [seed, setSeed] = useState<number>(1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [sourceLabel, setSourceLabel] = useState<'local' | 'gemini'>('local');
  const [spec, setSpec] = useState<Prompt3DSceneSpec>(() =>
    generatePrompt3DSceneLocal(PROMPT_INSPIRATIONS[0], 1, 'pan')
  );

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Scene3DRenderer | null>(null);

  // Live 3D WebGL preview loop inside the modal
  useEffect(() => {
    if (!isOpen) return;
    const targetCanvas = previewCanvasRef.current;
    if (!targetCanvas) return;

    const width = 560;
    const height = 315;
    targetCanvas.width = width;
    targetCanvas.height = height;

    if (!rendererRef.current) {
      rendererRef.current = new Scene3DRenderer(width, height);
    }

    let rafId = 0;
    const startTs = performance.now();
    const previewConfig: Scene3DConfig = {
      mode: 'prompt3d',
      pose: 'explain',
      characterColor: '#ffffff',
      stageTheme: 'dark-studio',
      cameraPreset: 'orbit',
      animationSpeed: 1,
      prompt3dSpec: spec,
    };

    const tick = () => {
      const elapsed = ((performance.now() - startTs) / 1000) % Math.max(2, duration);
      if (rendererRef.current && previewCanvasRef.current) {
        rendererRef.current.renderAt(elapsed, duration, previewConfig);
        const ctx = previewCanvasRef.current.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(rendererRef.current.getCanvas(), 0, 0, width, height);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, spec, duration]);

  useEffect(() => {
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  const runGenerate = async (
    nextPrompt: string,
    nextSeed: number,
    nextCam: Prompt3DCameraMode,
    nextAction: 'auto' | Prompt3DActorAction = actorAction
  ) => {
    if (!nextPrompt.trim()) return;
    setIsGenerating(true);
    try {
      let apiKey = '';
      try {
        apiKey = localStorage.getItem('openedit_gemini_api_key') || '';
      } catch {
        apiKey = '';
      }
      const res = await generatePrompt3DScene(nextPrompt, {
        geminiApiKey: apiKey,
        seedOffset: nextSeed,
        cameraOverride: nextCam,
        actionOverride: nextAction === 'auto' ? undefined : nextAction,
      });
      setSpec(res.spec);
      setSourceLabel(res.source);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddToTimeline = () => {
    const scene3d: Scene3DConfig = {
      mode: 'prompt3d',
      pose: 'explain',
      characterColor: '#ffffff',
      stageTheme: 'dark-studio',
      cameraPreset: 'orbit',
      animationSpeed: 1,
      prompt3dSpec: { ...spec, cameraMode },
    };

    const newClip: VideoClip = {
      id: `prompt3d-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: `3D: ${spec.title}`,
      url: '',
      duration,
      trimStart: 0,
      trimEnd: duration,
      thumbnailUrl: create3DClipThumbnail(scene3d),
      volume: 0,
      speed: 1,
      clipType: '3d',
      scene3d,
      transition: { type: 'fade', duration: 0.5 },
    };

    onAdd3DClip(newClip);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 select-none">
      <div className="bg-[#151621] border border-[#2d3047] rounded-2xl w-full max-w-2xl p-5 shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#25283a] mb-3.5">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500/25 to-cyan-500/25 text-violet-300 flex items-center justify-center border border-violet-500/40">
              <Box className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-100 flex items-center space-x-2">
                <span>Prompt → 3D Scene Generator</span>
                <span className="text-[10px] bg-violet-500/20 text-violet-300 px-2 py-0.5 rounded-full font-mono">
                  Three.js Real-Time 3D
                </span>
              </h3>
              <p className="text-[11px] text-gray-400">
                Ketik prompt untuk membuat 1 adegan dunia 3D nyata (ringan, per adegan) lalu masukkan ke timeline
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-200 p-1 rounded-lg hover:bg-[#252838] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
          {/* Live 3D Preview Viewport */}
          <div className="relative rounded-xl overflow-hidden border border-[#2d3047] bg-black aspect-video flex items-center justify-center">
            <canvas ref={previewCanvasRef} className="w-full h-full object-contain" />
            <div className="absolute top-2.5 left-2.5 flex items-center space-x-1.5">
              <span className="text-[10px] bg-black/70 text-cyan-300 border border-cyan-500/30 px-2 py-0.5 rounded-full font-mono backdrop-blur-sm">
                Live 3D · {(spec.actors || []).length} Karakter · {spec.objects.length} Objek · {sourceLabel === 'gemini' ? 'Gemini AI' : 'Engine Lokal Gratis'}
              </span>
            </div>
            {isGenerating && (
              <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center space-x-2 text-xs text-violet-200 font-semibold">
                <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
                <span>Merakit dunia 3D...</span>
              </div>
            )}
          </div>

          {/* Prompt Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-gray-200">
                Prompt Adegan 3D (Bahasa Indonesia / Inggris)
              </label>
              <button
                type="button"
                onClick={() => {
                  const nextSeed = seed + 1;
                  setSeed(nextSeed);
                  void runGenerate(prompt, nextSeed, cameraMode);
                }}
                className="text-[11px] text-violet-300 hover:text-violet-200 flex items-center space-x-1"
                title="Acak ulang tata letak objek 3D"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Variasi Layout</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    void runGenerate(prompt, seed, cameraMode);
                  }
                }}
                placeholder="Contoh: Kota cyberpunk malam hari dengan mobil neon dan hujan..."
                className="flex-1 bg-[#101119] border border-[#2d3047] focus:border-violet-400 rounded-xl px-3 py-2 text-xs text-gray-100 placeholder-gray-500 outline-none"
              />
              <button
                type="button"
                disabled={isGenerating || !prompt.trim()}
                onClick={() => void runGenerate(prompt, seed, cameraMode)}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 hover:from-violet-400 hover:to-cyan-400 text-white text-xs font-bold flex items-center space-x-1.5 shadow-md active:scale-95 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate 3D</span>
              </button>
            </div>

            {/* Quick Prompt Inspiration Chips */}
            <div className="flex flex-wrap gap-1.5">
              {PROMPT_INSPIRATIONS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => {
                    setPrompt(idea);
                    void runGenerate(idea, seed, cameraMode);
                  }}
                  className="text-[10px] px-2 py-1 rounded-lg bg-[#1b1d2b] hover:bg-[#25283c] text-gray-300 border border-[#2c3048] transition-colors truncate max-w-[230px]"
                  title={idea}
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>

          {/* Camera, Actor Action & Duration Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#101119] border border-[#25283a] rounded-xl p-3">
            <div>
              <label className="text-[11px] text-gray-400 flex items-center space-x-1 mb-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Aksi Karakter 3D</span>
              </label>
              <select
                value={actorAction}
                onChange={(e) => {
                  const nextAct = e.target.value as 'auto' | Prompt3DActorAction;
                  setActorAction(nextAct);
                  void runGenerate(prompt, seed, cameraMode, nextAct);
                }}
                className="w-full bg-[#181a26] border border-[#2d3047] text-gray-200 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-amber-400"
              >
                <option value="auto">✨ Otomatis dari Prompt</option>
                <option value="shop">🛒 Belanja &amp; Interaksi</option>
                <option value="explain">📊 Menjelaskan</option>
                <option value="walk">🚶 Berjalan</option>
                <option value="talk">💬 Ngobrol</option>
                <option value="wave">👋 Melambai</option>
                <option value="celebrate">🎉 Rayakan / Lompat</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] text-gray-400 flex items-center space-x-1 mb-1">
                <Camera className="w-3.5 h-3.5 text-violet-400" />
                <span>Gerak Kamera 3D</span>
              </label>
              <select
                value={cameraMode}
                onChange={(e) => {
                  const nextCam = e.target.value as Prompt3DCameraMode;
                  setCameraMode(nextCam);
                  setSpec((prev) => ({ ...prev, cameraMode: nextCam }));
                }}
                className="w-full bg-[#181a26] border border-[#2d3047] text-gray-200 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-violet-400"
              >
                <option value="pan">↔️ Pan Horizontal</option>
                <option value="orbit">🔄 Orbit 360°</option>
                <option value="flythrough">✈️ Flythrough</option>
                <option value="dolly-in">🔍 Dolly Zoom-In</option>
                <option value="low-angle">⬆️ Low Angle</option>
              </select>
            </div>

            <div>
              <label className="text-[11px] text-gray-400 flex items-center justify-between mb-1">
                <span className="flex items-center space-x-1">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Durasi</span>
                </span>
                <span className="font-mono text-cyan-300">{duration} dtk</span>
              </label>
              <input
                type="range"
                min={3}
                max={15}
                step={1}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full accent-violet-400 mt-1.5"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end space-x-2 pt-3 mt-3 border-t border-[#25283a]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs text-gray-400 hover:text-gray-200 rounded-lg hover:bg-[#202230] transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleAddToTimeline}
            disabled={isGenerating}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-violet-500 to-teal-400 hover:from-violet-400 hover:to-teal-300 text-black text-xs font-bold flex items-center space-x-1.5 shadow-md active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Tambahkan Adegan 3D ke Timeline ({duration} dtk)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const Prompt3DModal = React.memo(Prompt3DModalComponent);
