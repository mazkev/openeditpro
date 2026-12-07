import React, { useRef, useState } from 'react';
import { Upload, Trash2, Image as ImageIcon, Sparkles, Box } from 'lucide-react';
import type { KenBurnsMotion, VideoClip } from '../../types/editor';
import { formatTime } from '../../utils/time';
import { processVideoFile } from '../../utils/media';

const AUTO_KEN_BURNS_CYCLE: KenBurnsMotion[] = ['zoom-in', 'pan-right', 'zoom-out', 'pan-left'];

interface MediaTabProps {
  clips: VideoClip[];
  setClips: React.Dispatch<React.SetStateAction<VideoClip[]>>;
  selectedClipId: string | null;
  setSelectedClipId: (id: string | null) => void;
  onOpenSceneGenerator?: () => void;
  onOpenPrompt3D?: () => void;
}

export const MediaTab: React.FC<MediaTabProps> = ({
  clips,
  setClips,
  selectedClipId,
  setSelectedClipId,
  onOpenSceneGenerator,
  onOpenPrompt3D,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [slideDuration, setSlideDuration] = useState<number>(4);
  const [autoSlideTransition, setAutoSlideTransition] = useState<boolean>(true);
  const [slideMotion, setSlideMotion] = useState<'auto' | KenBurnsMotion>('auto');

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const { url, duration, thumbnailUrl } = await processVideoFile(file);
        const newClip: VideoClip = {
          id: `clip-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          name: file.name,
          url,
          duration,
          trimStart: 0,
          trimEnd: duration,
          thumbnailUrl,
          volume: 1,
          speed: 1,
        };
        setClips((prev) => [...prev, newClip]);
        if (!selectedClipId) setSelectedClipId(newClip.id);
      } catch {
        alert(`Gagal memuat file ${file.name}`);
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newImageClips: VideoClip[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith('image/')) continue;
      const url = URL.createObjectURL(file);
      const kenBurns: KenBurnsMotion =
        slideMotion === 'auto'
          ? AUTO_KEN_BURNS_CYCLE[(clips.length + i) % AUTO_KEN_BURNS_CYCLE.length]
          : slideMotion;
      newImageClips.push({
        id: `img-clip-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 7)}`,
        name: file.name,
        url,
        duration: slideDuration,
        trimStart: 0,
        trimEnd: slideDuration,
        thumbnailUrl: url,
        volume: 0,
        speed: 1,
        clipType: 'image',
        kenBurns,
        ...(autoSlideTransition ? { transition: { type: 'fade', duration: 0.5 } } : {}),
      });
    }

    if (newImageClips.length > 0) {
      setClips((prev) => [...prev, ...newImageClips]);
      if (!selectedClipId) setSelectedClipId(newImageClips[0].id);
    }

    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  return (
    <div className="flex flex-col h-full">
      <h2 className="text-sm font-bold text-gray-200 mb-3 flex items-center justify-between">
        <span>Ambil &amp; Kelola Video</span>
        <span className="text-xs text-gray-400 font-normal">{clips.length} klip</span>
      </h2>

      {onOpenPrompt3D && (
        <button
          type="button"
          onClick={onOpenPrompt3D}
          className="w-full mb-2 py-2 px-3 rounded-xl bg-gradient-to-r from-violet-500/20 to-cyan-500/20 hover:from-violet-500/30 hover:to-cyan-500/30 border border-violet-400/50 text-violet-100 text-[11px] font-bold flex items-center justify-center space-x-1.5 transition-all"
        >
          <Box className="w-3.5 h-3.5 text-violet-300" />
          <span>Prompt → 3D Scene (Per Adegan)</span>
        </button>
      )}

      {onOpenSceneGenerator && (
        <button
          type="button"
          onClick={onOpenSceneGenerator}
          className="w-full mb-3 py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-500/15 to-teal-500/15 hover:from-cyan-500/25 hover:to-teal-500/25 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold flex items-center justify-center space-x-1.5 transition-all"
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
          <span>Scene Generator (Naskah → Animasi &amp; Slide)</span>
        </button>
      )}

      {/* Upload Area: Video & Gambar Slideshow */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-[#2f3242] hover:border-teal-500/70 bg-[#191b22] hover:bg-[#1f222c] rounded-xl p-3.5 flex flex-col items-center justify-center cursor-pointer transition-all text-center group"
        >
          <div className="w-9 h-9 rounded-full bg-teal-500/10 group-hover:bg-teal-500/20 flex items-center justify-center text-teal-400 mb-1.5 transition-transform group-hover:scale-110">
            <Upload className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-semibold text-gray-200">Unggah Video</p>
          <p className="text-[10px] text-gray-400 mt-0.5">MP4, WebM, MOV</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*"
            multiple
            onChange={handleVideoUpload}
            className="hidden"
          />
        </div>

        <div
          onClick={() => imageInputRef.current?.click()}
          className="border-2 border-dashed border-[#2f3242] hover:border-amber-400/70 bg-[#191b22] hover:bg-[#1f222c] rounded-xl p-3.5 flex flex-col items-center justify-center cursor-pointer transition-all text-center group"
        >
          <div className="w-9 h-9 rounded-full bg-amber-500/10 group-hover:bg-amber-500/20 flex items-center justify-center text-amber-400 mb-1.5 transition-transform group-hover:scale-110">
            <ImageIcon className="w-4 h-4" />
          </div>
          <p className="text-[11px] font-semibold text-gray-200">Tambah Gambar</p>
          <p className="text-[10px] text-gray-400 mt-0.5">JPG, PNG, WebP (Slideshow)</p>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleImageUpload}
            className="hidden"
          />
        </div>
      </div>

      {/* Slideshow Settings Bar */}
      <div className="bg-[#171820] border border-[#252834] rounded-lg px-2.5 py-2 mb-3 space-y-2 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-1.5">
            <span className="text-gray-400">Durasi:</span>
            <select
              value={slideDuration}
              onChange={(e) => setSlideDuration(Number(e.target.value))}
              className="bg-[#12131a] border border-[#2e3146] text-gray-200 rounded px-1.5 py-0.5 text-[11px] outline-none focus:border-amber-400"
            >
              <option value={2}>2 dtk</option>
              <option value={3}>3 dtk</option>
              <option value={4}>4 dtk</option>
              <option value={5}>5 dtk</option>
              <option value={8}>8 dtk</option>
            </select>
          </div>
          <label className="flex items-center space-x-1.5 text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSlideTransition}
              onChange={(e) => setAutoSlideTransition(e.target.checked)}
              className="accent-amber-400 rounded"
            />
            <span>Fade Otomatis</span>
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#232535]">
          <span className="text-gray-400">Gerak Slide:</span>
          <select
            value={slideMotion}
            onChange={(e) => setSlideMotion(e.target.value as 'auto' | KenBurnsMotion)}
            className="bg-[#12131a] border border-[#2e3146] text-gray-200 rounded px-2 py-0.5 text-[11px] outline-none focus:border-amber-400"
          >
            <option value="auto">✨ Auto Variasi (Ken Burns)</option>
            <option value="zoom-in">🔍 Zoom In Halus</option>
            <option value="zoom-out">🔎 Zoom Out Halus</option>
            <option value="pan-left">⬅️ Pan Kiri</option>
            <option value="pan-right">➡️ Pan Kanan</option>
            <option value="none">⏹️ Diam (Statis)</option>
          </select>
        </div>
      </div>

      {/* Video List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {clips.length === 0 ? (
          <div className="text-center py-8 text-gray-500 text-xs">
            Belum ada video. Silakan upload video atau gunakan tombol "Muat Sampel Demo" di atas.
          </div>
        ) : (
          clips.map((clip, index) => {
            const effectiveDur = Math.max(0, clip.trimEnd - clip.trimStart);
            const isSelected = clip.id === selectedClipId;
            return (
              <div
                key={clip.id}
                onClick={() => setSelectedClipId(clip.id)}
                className={`flex items-center space-x-3 p-2 rounded-lg cursor-pointer border transition-all ${
                  isSelected
                    ? 'bg-[#1f222c] border-teal-500/60 shadow-sm'
                    : 'bg-[#171820] border-[#252834] hover:border-gray-600'
                }`}
              >
                <div className="w-16 h-10 bg-black rounded overflow-hidden flex-shrink-0 relative">
                  {clip.thumbnailUrl ? (
                    <img
                      src={clip.thumbnailUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-500 text-[10px]">
                      Video
                    </div>
                  )}
                  <span className="absolute bottom-0.5 right-0.5 bg-black/80 text-[9px] px-1 rounded text-gray-300">
                    {formatTime(effectiveDur)}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-gray-200 truncate">{clip.name}</p>
                  <p className="text-[10px] text-gray-400">
                    Urutan #{index + 1} • {formatTime(clip.duration)}
                  </p>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setClips((prev) => prev.filter((c) => c.id !== clip.id));
                    if (selectedClipId === clip.id) setSelectedClipId(null);
                  }}
                  className="p-1 hover:text-red-400 text-gray-500 transition-colors"
                  title="Hapus Klip"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
