import React, { useState } from 'react';
import {
  Sparkles,
  X,
  Wand2,
  Trash2,
  Plus,
  Image as ImageIcon,
  Loader2,
  Film,
  Volume2,
} from 'lucide-react';
import {
  STICKMAN_POSES,
  type KenBurnsMotion,
  type StickmanPose,
  type Subtitle,
  type VideoClip,
  type Voiceover,
} from '../types/editor';
import {
  buildTimelineFromSceneDrafts,
  parseScriptToScenes,
  type GeneratedSceneDraft,
  type SceneGeneratorPresetStyle,
  type SceneVisualStyle,
} from '../utils/sceneGenerator';
import { create3DClipThumbnail, ensureStoryImageLoaded } from '../utils/scene3d';
import { AVAILABLE_VOICES, generateTTSAudio } from '../utils/tts';
import { formatTime } from '../utils/time';

export interface SceneGeneratorResult {
  clips: VideoClip[];
  subtitles: Subtitle[];
  voiceovers: Voiceover[];
  replaceExisting: boolean;
}

interface SceneGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyScenes: (result: SceneGeneratorResult) => void;
}

const EXAMPLE_SCRIPTS = {
  fakta: `Tahukah kamu kenapa gurita punya tiga jantung dan darah berwarna biru?
Dua jantung gurita bertugas memompa darah khusus ke insangnya agar tetap bisa bernapas di laut dalam.
Sementara jantung ketiga memompa darah ke seluruh tubuh, dan uniknya jantung ini berhenti berdetak saat gurita berenang!
Fakta luar biasa ini membuat gurita lebih suka merayap santai di dasar laut daripada berenang cepat.
Jangan lupa like dan ikuti channel ini untuk fakta unik berikutnya!`,
  edukasi: `Halo semuanya, hari ini kita bahas 3 tips mudah membuat konten video edukasi yang menarik!
Pertama, mulai dengan kalimat pembuka yang memicu rasa penasaran di 3 detik pertama.
Kedua, bagi penjelasan menjadi beberapa adegan pendek agar penonton tidak bosan menonton.
Ketiga, tambahkan subtitle karaoke dan musik latar pelan supaya pesan lebih mudah diingat.
Yuk langsung praktikkan di proyek video pertamamu sekarang!`,
};

const SceneGeneratorModalComponent: React.FC<SceneGeneratorModalProps> = ({
  isOpen,
  onClose,
  onApplyScenes,
}) => {
  const [scriptText, setScriptText] = useState('');
  const [presetStyle, setPresetStyle] = useState<SceneGeneratorPresetStyle>('mixed');
  const [useAiImages, setUseAiImages] = useState(true);
  const [createSubtitles, setCreateSubtitles] = useState(true);
  const [generateTts, setGenerateTts] = useState(true);
  const [ttsVoice, setTtsVoice] = useState(AVAILABLE_VOICES[0]?.id || 'id-ID-ArdiNeural');
  const [replaceExisting, setReplaceExisting] = useState(true);

  const [drafts, setDrafts] = useState<GeneratedSceneDraft[]>([]);
  const [isApplying, setIsApplying] = useState(false);
  const [applyStatus, setApplyStatus] = useState('');

  const handleParseScript = () => {
    const parsed = parseScriptToScenes(scriptText, presetStyle, 15);
    setDrafts(parsed);
  };

  const handleUpdateDraft = (id: string, patch: Partial<GeneratedSceneDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleDeleteDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const handleAddEmptyDraft = () => {
    const idx = drafts.length;
    setDrafts((prev) => [
      ...prev,
      {
        id: `scene-draft-${Date.now()}-${idx}`,
        index: idx,
        narration: 'Tulis kalimat narasi adegan baru di sini...',
        headline: `ADEGAN ${idx + 1}`,
        duration: 4,
        visualStyle: presetStyle === 'mixed' ? 'diorama-25d' : presetStyle,
        pose: 'explain',
        prop: 'idea-bulb',
        stageTheme: 'paper-sketch',
        kenBurns: 'zoom-in',
        imagePrompt: 'clean editorial illustration, bright studio lighting, no text',
      },
    ]);
  };

  const handleUploadSceneImage = (draftId: string, file: File) => {
    const url = URL.createObjectURL(file);
    handleUpdateDraft(draftId, { customImageUrl: url });
  };

  const handleApplyToTimeline = async () => {
    if (drafts.length === 0) return;
    setIsApplying(true);
    setApplyStatus('Menyiapkan adegan...');

    try {
      const workingDrafts = drafts.map((d) => ({ ...d }));
      const voiceovers: Voiceover[] = [];

      // Optional TTS per scene — also syncs scene duration to match real voiceover duration
      if (generateTts) {
        let cursor = 0;
        for (let i = 0; i < workingDrafts.length; i++) {
          const d = workingDrafts[i];
          if (d.narration.trim()) {
            setApplyStatus(`Membuat suara narasi TTS adegan ${i + 1}/${workingDrafts.length}...`);
            try {
              const ttsRes = await generateTTSAudio(d.narration.trim(), ttsVoice);
              const syncedDur = parseFloat(Math.max(d.duration, ttsRes.duration + 0.35).toFixed(1));
              workingDrafts[i] = { ...d, duration: syncedDur };
              voiceovers.push({
                id: `gen-vo-${Date.now()}-${i}`,
                name: `Narasi Adegan ${i + 1}`,
                url: ttsRes.url,
                duration: ttsRes.duration,
                startTime: parseFloat(cursor.toFixed(2)),
                volume: 1,
              });
              cursor += syncedDur;
              continue;
            } catch {
              // Keep estimated duration if TTS endpoint unavailable
            }
          }
          cursor += d.duration;
        }
      }

      setApplyStatus('Menyusun klip animasi, gambar & subtitle...');
      const { clips, subtitles } = buildTimelineFromSceneDrafts(workingDrafts, {
        useAiBackdropImages: useAiImages,
        createSubtitles,
        create3DThumbnail: (cfg) => create3DClipThumbnail(cfg),
      });

      // Preload backdrop images for 2D/2.5D scenes in parallel (best-effort)
      const backdropUrls = clips
        .map((c) => c.scene3d?.customBackdropImageUrl)
        .filter((u): u is string => Boolean(u));
      if (backdropUrls.length > 0) {
        setApplyStatus('Memuat gambar latar adegan...');
        await Promise.allSettled(backdropUrls.map((u) => ensureStoryImageLoaded(u)));
      }

      onApplyScenes({
        clips,
        subtitles,
        voiceovers,
        replaceExisting,
      });
      onClose();
    } finally {
      setIsApplying(false);
      setApplyStatus('');
    }
  };

  if (!isOpen) return null;

  const totalDraftDuration = drafts.reduce((sum, d) => sum + (d.duration || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 select-none">
      <div className="bg-[#151621] border border-[#2d3047] rounded-2xl w-full max-w-3xl p-5 shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#25283a] mb-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/25 to-teal-500/20 text-cyan-300 flex items-center justify-center border border-cyan-500/40">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-100 flex items-center space-x-2">
                <span>Scene Generator (Naskah → Animasi &amp; Slideshow)</span>
                <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-2 py-0.5 rounded-full font-mono">
                  Multi-Scene
                </span>
              </h3>
              <p className="text-[11px] text-gray-400">
                Tempel naskah Anda, pecah otomatis jadi adegan 2D/2.5D &amp; Slideshow Ken Burns + Subtitle + TTS
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isApplying}
            onClick={onClose}
            className="text-gray-400 hover:text-gray-200 p-1 rounded-lg hover:bg-[#252838] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Step 1: Script Input & Global Options */}
          <div className="bg-[#101119] border border-[#25283a] rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-gray-200">1. Masukkan Naskah / Script</span>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => setScriptText(EXAMPLE_SCRIPTS.fakta)}
                  className="text-[10px] px-2 py-1 rounded-md bg-[#1d2030] hover:bg-[#262a40] text-cyan-300 border border-cyan-500/30 transition-colors"
                >
                  Isi Contoh Fakta Unik
                </button>
                <button
                  type="button"
                  onClick={() => setScriptText(EXAMPLE_SCRIPTS.edukasi)}
                  className="text-[10px] px-2 py-1 rounded-md bg-[#1d2030] hover:bg-[#262a40] text-amber-300 border border-amber-500/30 transition-colors"
                >
                  Isi Contoh Edukasi/PPT
                </button>
              </div>
            </div>

            <textarea
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              rows={4}
              placeholder="Tempel naskah cerita/edukasi di sini (tiap baris atau kalimat akan otomatis menjadi 1 adegan)..."
              className="w-full bg-[#181a26] border border-[#2d3047] rounded-xl p-2.5 text-xs text-gray-100 placeholder-gray-500 outline-none focus:border-cyan-400 resize-none leading-relaxed"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Gaya Visual Default</label>
                <select
                  value={presetStyle}
                  onChange={(e) => setPresetStyle(e.target.value as SceneGeneratorPresetStyle)}
                  className="w-full bg-[#181a26] border border-[#2d3047] text-gray-200 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-cyan-400"
                >
                  <option value="mixed">🎭 Campuran (2.5D Diorama + Slideshow Ken Burns)</option>
                  <option value="diorama-25d">✨ Semua 2.5D Diorama Stickman</option>
                  <option value="stickman-2d">🕺 Semua Stickman 2D Klasik</option>
                  <option value="slideshow-kenburns">🖼️ Semua Slideshow Gambar Ken Burns</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Suara Narasi TTS</label>
                <select
                  value={ttsVoice}
                  onChange={(e) => setTtsVoice(e.target.value)}
                  disabled={!generateTts}
                  className="w-full bg-[#181a26] border border-[#2d3047] text-gray-200 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-cyan-400 disabled:opacity-50"
                >
                  {AVAILABLE_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-300">
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createSubtitles}
                    onChange={(e) => setCreateSubtitles(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Subtitle Karaoke</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateTts}
                    onChange={(e) => setGenerateTts(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <Volume2 className="w-3 h-3 text-cyan-400" />
                  <span>Narasi TTS Otomatis</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useAiImages}
                    onChange={(e) => setUseAiImages(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Foto Latar AI Gratis</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleParseScript}
                disabled={!scriptText.trim() || isApplying}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all ${
                  scriptText.trim() && !isApplying
                    ? 'bg-gradient-to-r from-cyan-400 to-teal-400 hover:from-cyan-300 hover:to-teal-300 text-black shadow-md active:scale-95'
                    : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Pecah Jadi Daftar Scene</span>
              </button>
            </div>
          </div>

          {/* Step 2: Editable Scene Draft Cards */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-200 flex items-center space-x-2">
                <Film className="w-3.5 h-3.5 text-cyan-400" />
                <span>2. Daftar Scene ({drafts.length} Adegan · Est. {formatTime(totalDraftDuration)})</span>
              </span>
              <button
                type="button"
                onClick={handleAddEmptyDraft}
                disabled={isApplying}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-[#1d2030] hover:bg-[#262a40] text-gray-200 border border-[#30344d] flex items-center space-x-1 transition-colors"
              >
                <Plus className="w-3 h-3 text-cyan-400" />
                <span>Tambah Scene</span>
              </button>
            </div>

            {drafts.length === 0 ? (
              <div className="text-center py-8 bg-[#101119] rounded-xl border border-dashed border-[#2b2f45] text-xs text-gray-500">
                Belum ada scene. Tempel naskah di atas lalu klik <strong className="text-cyan-300">"Pecah Jadi Daftar Scene"</strong>.
              </div>
            ) : (
              <div className="space-y-2">
                {drafts.map((draft, idx) => (
                  <div
                    key={draft.id}
                    className="bg-[#101119] border border-[#25283a] rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                          Scene #{idx + 1}
                        </span>
                        <select
                          value={draft.visualStyle}
                          onChange={(e) =>
                            handleUpdateDraft(draft.id, {
                              visualStyle: e.target.value as SceneVisualStyle,
                            })
                          }
                          className="bg-[#181a26] border border-[#2d3047] text-gray-200 rounded-md px-2 py-0.5 text-[11px] outline-none focus:border-cyan-400"
                        >
                          <option value="diorama-25d">✨ 2.5D Diorama</option>
                          <option value="stickman-2d">🕺 Stickman 2D</option>
                          <option value="slideshow-kenburns">🖼️ Slideshow Ken Burns</option>
                        </select>

                        {draft.visualStyle === 'slideshow-kenburns' ? (
                          <select
                            value={draft.kenBurns}
                            onChange={(e) =>
                              handleUpdateDraft(draft.id, {
                                kenBurns: e.target.value as KenBurnsMotion,
                              })
                            }
                            className="bg-[#181a26] border border-[#2d3047] text-amber-300 rounded-md px-2 py-0.5 text-[11px] outline-none"
                          >
                            <option value="zoom-in">🔍 Zoom In</option>
                            <option value="zoom-out">🔎 Zoom Out</option>
                            <option value="pan-left">⬅️ Pan Kiri</option>
                            <option value="pan-right">➡️ Pan Kanan</option>
                            <option value="none">⏹️ Diam</option>
                          </select>
                        ) : (
                          <select
                            value={draft.pose}
                            onChange={(e) =>
                              handleUpdateDraft(draft.id, { pose: e.target.value as StickmanPose })
                            }
                            className="bg-[#181a26] border border-[#2d3047] text-teal-300 rounded-md px-2 py-0.5 text-[11px] outline-none"
                          >
                            {STICKMAN_POSES.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.icon} {p.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div className="flex items-center space-x-1.5">
                        <label className="flex items-center space-x-1 text-[10px] text-gray-400">
                          <span>Durasi:</span>
                          <input
                            type="number"
                            min={1.5}
                            max={20}
                            step={0.5}
                            value={draft.duration}
                            onChange={(e) =>
                              handleUpdateDraft(draft.id, {
                                duration: Math.max(1.5, parseFloat(e.target.value) || 3),
                              })
                            }
                            className="w-14 bg-[#181a26] border border-[#2d3047] rounded px-1.5 py-0.5 text-[11px] text-gray-200 font-mono outline-none"
                          />
                          <span>dtk</span>
                        </label>

                        <label
                          className={`px-2 py-1 rounded-md text-[10px] cursor-pointer flex items-center space-x-1 border transition-colors ${
                            draft.customImageUrl
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                              : 'bg-[#181a26] hover:bg-[#232638] text-gray-300 border-[#2d3047]'
                          }`}
                          title="Upload foto khusus untuk scene ini"
                        >
                          <ImageIcon className="w-3 h-3" />
                          <span>{draft.customImageUrl ? 'Foto ✓' : 'Foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleUploadSceneImage(draft.id, file);
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => handleDeleteDraft(draft.id)}
                          className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                          title="Hapus Scene"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={draft.narration}
                      onChange={(e) =>
                        handleUpdateDraft(draft.id, { narration: e.target.value })
                      }
                      className="w-full bg-[#181a26] border border-[#2d3047] focus:border-cyan-400 rounded-lg px-2.5 py-1.5 text-xs text-gray-100 outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 pt-3 mt-3 border-t border-[#25283a]">
          <div className="flex items-center space-x-3 text-[11px] text-gray-300">
            {isApplying ? (
              <span className="flex items-center space-x-1.5 text-cyan-300 font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{applyStatus}</span>
              </span>
            ) : (
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="accent-cyan-400"
                />
                <span>Ganti timeline saat ini (uncheck untuk menambah di akhir)</span>
              </label>
            )}
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              disabled={isApplying}
              onClick={onClose}
              className="px-4 py-2 text-xs text-gray-400 hover:text-gray-200 rounded-lg hover:bg-[#202230] transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleApplyToTimeline}
              disabled={drafts.length === 0 || isApplying}
              className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all shadow-md ${
                drafts.length === 0 || isApplying
                  ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                  : 'bg-gradient-to-r from-cyan-400 to-teal-400 hover:from-cyan-300 hover:to-teal-300 text-black active:scale-95'
              }`}
            >
              {isApplying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Generate ke Timeline ({drafts.length} Scene)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const SceneGeneratorModal = React.memo(SceneGeneratorModalComponent);
