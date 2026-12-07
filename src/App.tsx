import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import type { TabType } from './components/Sidebar';
import { PreviewPlayer } from './components/PreviewPlayer';
import { Timeline } from './components/Timeline';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { VideoClip, Subtitle, Watermark, Voiceover, AspectRatio, BackgroundMusic, ExportConfig } from './types/editor';
import type { ExportProgress } from './utils/exportVideo';
import type { SceneGeneratorResult } from './components/SceneGeneratorModal';
import { createSampleVideo } from './utils/media';
import { collectActiveBlobUrls, revokeUnusedBlobUrls } from './utils/blobUrlManager';

const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);
const AutoSubtitleModal = lazy(() =>
  import('./components/AutoSubtitleModal').then((m) => ({ default: m.AutoSubtitleModal }))
);
const SceneGeneratorModal = lazy(() =>
  import('./components/SceneGeneratorModal').then((m) => ({ default: m.SceneGeneratorModal }))
);
const Prompt3DModal = lazy(() =>
  import('./components/Prompt3DModal').then((m) => ({ default: m.Prompt3DModal }))
);

export function App() {
  const [projectName, setProjectName] = useState('Proyek OpenEdit');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  // Subtitles
  const [subtitles, setSubtitles] = useState<Subtitle[]>([]);

  // Watermark
  const [watermark, setWatermark] = useState<Watermark>({
    enabled: true,
    type: 'text',
    text: '@OpenEdit',
    position: 'top-right',
    opacity: 0.85,
    scale: 1,
    color: '#ffffff',
  });

  // Voiceovers
  const [voiceovers, setVoiceovers] = useState<Voiceover[]>([]);

  // Background Music (BGM)
  const [bgm, setBgm] = useState<BackgroundMusic | null>(null);

  // Active Sidebar Tab
  const [sidebarTab, setSidebarTab] = useState<TabType>('media');
  const [selectedTransitionCutIndex, setSelectedTransitionCutIndex] = useState(0);

  // Playback state
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Export State
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress>({
    progress: 0,
    status: '',
  });
  const [exportedBlob, setExportedBlob] = useState<Blob | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isAutoSubtitleModalOpen, setIsAutoSubtitleModalOpen] = useState<boolean>(false);
  const [isSceneGeneratorOpen, setIsSceneGeneratorOpen] = useState<boolean>(false);
  const [isPrompt3DOpen, setIsPrompt3DOpen] = useState<boolean>(false);

  // Calculate Total Timeline Duration
  const totalDuration = clips.reduce((acc, c) => acc + Math.max(0, c.trimEnd - c.trimStart), 0);

  // Split Clip handler
  const handleSplitClip = useCallback(
    (clipId: string, splitTimelineTime: number) => {
      // Find clip index and timeline start
      let running = 0;
      let targetIndex = -1;
      let clipStartTimeline = 0;

      for (let i = 0; i < clips.length; i++) {
        const c = clips[i];
        const effDur = Math.max(0, c.trimEnd - c.trimStart);
        if (c.id === clipId) {
          targetIndex = i;
          clipStartTimeline = running;
          break;
        }
        running += effDur;
      }

      if (targetIndex === -1) return;
      const targetClip = clips[targetIndex];
      const effDur = targetClip.trimEnd - targetClip.trimStart;

      // Ensure splitTimelineTime is inside this clip
      if (
        splitTimelineTime <= clipStartTimeline ||
        splitTimelineTime >= clipStartTimeline + effDur
      ) {
        alert('Posisi playhead harus berada di dalam rentang klip yang ingin dipotong!');
        return;
      }

      const relativeSplitSec = splitTimelineTime - clipStartTimeline;
      const splitPointInOriginal = targetClip.trimStart + relativeSplitSec;

      const firstPart: VideoClip = {
        ...targetClip,
        id: `clip-${Date.now()}-part1`,
        name: `${targetClip.name} (Bagian 1)`,
        trimEnd: splitPointInOriginal,
      };

      const secondPart: VideoClip = {
        ...targetClip,
        id: `clip-${Date.now()}-part2`,
        name: `${targetClip.name} (Bagian 2)`,
        trimStart: splitPointInOriginal,
      };

      const updated = [...clips];
      updated.splice(targetIndex, 1, firstPart, secondPart);
      setClips(updated);
      setSelectedClipId(firstPart.id);
    },
    [clips]
  );

  // Extract / Separate Audio from Video Clip to Voiceover Track
  const handleExtractAudio = useCallback(
    (clipId: string) => {
      const clipIndex = clips.findIndex((c) => c.id === clipId);
      if (clipIndex === -1) return;
      const clip = clips[clipIndex];

      // Calculate timeline start time for this clip
      let clipStartTimeline = 0;
      for (let i = 0; i < clipIndex; i++) {
        clipStartTimeline += Math.max(0, clips[i].trimEnd - clips[i].trimStart);
      }
      const effectiveDur = Math.max(0, clip.trimEnd - clip.trimStart);

      // 1. Mute original video clip (set volume = 0)
      setClips((prev) =>
        prev.map((c) => (c.id === clipId ? { ...c, volume: 0 } : c))
      );

      // 2. Add as detached audio track item
      const extractedVo: Voiceover = {
        id: `audio-ext-${Date.now()}`,
        name: `Suara: ${clip.name}`,
        url: clip.url,
        duration: effectiveDur,
        startTime: parseFloat(clipStartTimeline.toFixed(2)),
        volume: clip.volume > 0 ? clip.volume : 1,
        trimStart: clip.trimStart,
      };

      setVoiceovers((prev) => [...prev, extractedVo]);
    },
    [clips]
  );

  // Toggle Mute / Unmute for a Video Clip
  const handleToggleMuteClip = useCallback((clipId: string) => {
    setClips((prev) =>
      prev.map((c) => {
        if (c.id === clipId) {
          const isCurrentlyMuted = (c.volume ?? 1) === 0;
          return { ...c, volume: isCurrentlyMuted ? 1 : 0 };
        }
        return c;
      })
    );
  }, []);

  // Load Sample Demo Video
  const handleLoadDemo = async () => {
    try {
      // Create Clip 1 (Intro)
      const clip1 = await createSampleVideo('OpenEdit Intro', '#0f2027', '#2c5364', 4);
      // Create Clip 2 (Action)
      const clip2 = await createSampleVideo('Video Sambungan', '#8A2387', '#E94057', 4);

      const newClips: VideoClip[] = [
        {
          id: `demo-1-${Date.now()}`,
          name: 'Demo Clip 1 - Intro',
          url: clip1.url,
          duration: clip1.duration,
          trimStart: 0,
          trimEnd: clip1.duration,
          thumbnailUrl: clip1.thumbnailUrl,
          volume: 1,
          speed: 1,
          transition: {
            type: 'fade',
            duration: 0.6,
          },
        },
        {
          id: `demo-2-${Date.now()}`,
          name: 'Demo Clip 2 - Sambungan',
          url: clip2.url,
          duration: clip2.duration,
          trimStart: 0,
          trimEnd: clip2.duration,
          thumbnailUrl: clip2.thumbnailUrl,
          volume: 1,
          speed: 1,
        },
      ];

      setClips(newClips);
      setSelectedClipId(newClips[0].id);

      // Add Sample Subtitles
      setSubtitles([
        {
          id: `sub-demo-1`,
          text: 'Halo! Selamat datang di OpenEdit Video Editor 🎬',
          startTime: 0.5,
          endTime: 3.8,
          fontSize: 26,
          color: '#ffffff',
          bgColor: 'rgba(0, 0, 0, 0.7)',
          positionY: 82,
        },
        {
          id: `sub-demo-2`,
          text: 'Bisa potong klip, sambung video, watermark, & narasi suara!',
          startTime: 4.2,
          endTime: 7.8,
          fontSize: 24,
          color: '#2dd4bf',
          bgColor: 'rgba(15, 23, 42, 0.85)',
          positionY: 82,
        },
      ]);

      // Watermark
      setWatermark({
        enabled: true,
        type: 'text',
        text: '@OpenEdit',
        position: 'top-right',
        opacity: 0.85,
        scale: 1.1,
        color: '#ffffff',
      });

      setCurrentTime(0);
    } catch (e) {
      console.error('Error loading demo:', e);
      alert('Gagal memuat sampel demo.');
    }
  };

  // Open Export Modal (Config First)
  const handleExport = useCallback(() => {
    if (clips.length === 0) return;
    setIsPlaying(false);
    setExportedBlob(null);
    setExportProgress({ progress: 0, status: 'Menyiapkan...' });
    setIsExportModalOpen(true);
  }, [clips.length]);

  // Start Export Handler with Configuration (Resolution + Sharpening)
  const handleStartExport = useCallback(
    async (config: ExportConfig) => {
      if (clips.length === 0) return;
      setIsPlaying(false);
      setIsExporting(true);
      setExportedBlob(null);

      try {
        setExportProgress({ progress: 2, status: 'Memuat modul export video...' });
        const { exportVideo } = await import('./utils/exportVideo');
        const blob = await exportVideo(
          clips,
          subtitles,
          watermark,
          voiceovers,
          aspectRatio,
          (progress) => {
            setExportProgress(progress);
          },
          bgm,
          {
            resolution: config.resolution,
            sharpen: config.sharpen,
            sharpenLevel: config.sharpenLevel,
          }
        );
        setExportedBlob(blob);
      } catch (err: unknown) {
        console.error('Export error:', err);
        alert(`Gagal mengekspor video: ${err instanceof Error ? err.message : 'Terjadi kesalahan'}`);
      } finally {
        setIsExporting(false);
      }
    },
    [clips, subtitles, watermark, voiceovers, aspectRatio, bgm]
  );

  const handleCloseExport = useCallback(() => setIsExportModalOpen(false), []);
  const handleOpenAutoSubtitle = useCallback(() => setIsAutoSubtitleModalOpen(true), []);
  const handleCloseAutoSubtitle = useCallback(() => setIsAutoSubtitleModalOpen(false), []);
  const handleOpenSceneGenerator = useCallback(() => setIsSceneGeneratorOpen(true), []);
  const handleCloseSceneGenerator = useCallback(() => setIsSceneGeneratorOpen(false), []);
  const handleOpenPrompt3D = useCallback(() => setIsPrompt3DOpen(true), []);
  const handleClosePrompt3D = useCallback(() => setIsPrompt3DOpen(false), []);
  const handleAddPrompt3DClip = useCallback((clip: VideoClip) => {
    setIsPlaying(false);
    setClips((prev) => [...prev, clip]);
    setSelectedClipId(clip.id);
  }, []);
  const handleApplyGeneratedScenes = useCallback(
    (result: SceneGeneratorResult) => {
      if (result.clips.length === 0) return;
      setIsPlaying(false);
      if (result.replaceExisting) {
        setClips(result.clips);
        setSelectedClipId(result.clips[0].id);
        setSubtitles(result.subtitles);
        setVoiceovers(result.voiceovers);
        setCurrentTime(0);
      } else {
        const offset = totalDuration;
        setClips((prev) => [...prev, ...result.clips]);
        setSelectedClipId(result.clips[0].id);
        if (result.subtitles.length > 0) {
          setSubtitles((prev) => [
            ...prev,
            ...result.subtitles.map((s) => ({
              ...s,
              startTime: parseFloat((s.startTime + offset).toFixed(2)),
              endTime: parseFloat((s.endTime + offset).toFixed(2)),
            })),
          ]);
        }
        if (result.voiceovers.length > 0) {
          setVoiceovers((prev) => [
            ...prev,
            ...result.voiceovers.map((v) => ({
              ...v,
              startTime: parseFloat((v.startTime + offset).toFixed(2)),
            })),
          ]);
        }
      }
    },
    [totalDuration]
  );
  const handleApplySubtitles = useCallback((newSubs: Subtitle[]) => {
    setSubtitles((prev) => [...prev, ...newSubs]);
  }, []);
  const handleOpenMusicTab = useCallback(() => setSidebarTab('music'), []);
  const handlePlayPreview = useCallback(() => setIsPlaying(true), []);
  const handleOpenTransitionTab = useCallback((cutIdx: number) => {
    setSelectedTransitionCutIndex(cutIdx);
    setSidebarTab('transition');
  }, []);

  // Automatically revoke unused blob: Object URLs to prevent memory leaks
  const activeBlobUrlsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const currentBlobUrls = collectActiveBlobUrls(clips, voiceovers, bgm, watermark);
    revokeUnusedBlobUrls(activeBlobUrlsRef.current, currentBlobUrls);
    activeBlobUrlsRef.current = currentBlobUrls;
  }, [clips, voiceovers, bgm, watermark]);

  useEffect(() => {
    return () => {
      revokeUnusedBlobUrls(activeBlobUrlsRef.current, new Set());
      activeBlobUrlsRef.current = new Set();
    };
  }, []);

  // Performance refs to allow single-registration event listeners without tearing down on playback ticks
  const currentTimeRef = useRef(currentTime);
  const isPlayingRef = useRef(isPlaying);
  const totalDurationRef = useRef(totalDuration);
  const selectedClipIdRef = useRef(selectedClipId);
  const clipsRef = useRef(clips);

  useEffect(() => {
    currentTimeRef.current = currentTime;
    isPlayingRef.current = isPlaying;
    totalDurationRef.current = totalDuration;
    selectedClipIdRef.current = selectedClipId;
    clipsRef.current = clips;
  }, [currentTime, isPlaying, totalDuration, selectedClipId, clips]);

  // Keyboard Shortcuts (Space for Play/Pause, Arrow Left/Right to seek, Delete to delete clip)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input or textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const curTime = currentTimeRef.current;
      const totalDur = totalDurationRef.current;
      const curClips = clipsRef.current;

      if (e.code === 'Space') {
        e.preventDefault();
        if (curClips.length > 0) {
          if (curTime >= totalDur - 0.05) {
            setCurrentTime(0);
            setIsPlaying(true);
          } else {
            setIsPlaying((prev) => !prev);
          }
        }
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTime((t) => Math.max(0, t - 1));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setCurrentTime((t) => Math.min(totalDur, t + 1));
      } else if (e.code === 'Delete' || e.code === 'Backspace') {
        const selId = selectedClipIdRef.current;
        if (selId) {
          setClips((prev) => prev.filter((c) => c.id !== selId));
          setSelectedClipId(null);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0f0f12] text-gray-200 overflow-hidden select-none font-sans">
      {/* Top Navbar */}
      <Navbar
        projectName={projectName}
        setProjectName={setProjectName}
        aspectRatio={aspectRatio}
        setAspectRatio={setAspectRatio}
        onExport={handleExport}
        onLoadDemo={handleLoadDemo}
        isExporting={isExporting}
        hasClips={clips.length > 0}
      />

      {/* Main Workspace (Sidebar + Player Preview) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar */}
        <Sidebar
          clips={clips}
          setClips={setClips}
          selectedClipId={selectedClipId}
          setSelectedClipId={setSelectedClipId}
          subtitles={subtitles}
          setSubtitles={setSubtitles}
          watermark={watermark}
          setWatermark={setWatermark}
          voiceovers={voiceovers}
          setVoiceovers={setVoiceovers}
          currentTime={currentTime}
          setCurrentTime={setCurrentTime}
          totalDuration={totalDuration}
          onSplitClip={handleSplitClip}
          onOpenAutoSubtitle={handleOpenAutoSubtitle}
          onOpenSceneGenerator={handleOpenSceneGenerator}
          onOpenPrompt3D={handleOpenPrompt3D}
          bgm={bgm}
          setBgm={setBgm}
          activeTab={sidebarTab}
          setActiveTab={setSidebarTab}
          selectedTransitionCutIndex={selectedTransitionCutIndex}
          setSelectedTransitionCutIndex={setSelectedTransitionCutIndex}
          onPlayPreview={handlePlayPreview}
          onExtractAudio={handleExtractAudio}
          onToggleMuteClip={handleToggleMuteClip}
        />

        {/* Center Canvas Preview Player */}
        <ErrorBoundary
          title="Preview Mengalami Gangguan"
          fallbackHint="Kemungkinan error WebGL atau media browser. Klik Coba Lagi untuk memulihkan preview tanpa kehilangan timeline Anda."
        >
          <PreviewPlayer
            clips={clips}
            subtitles={subtitles}
            watermark={watermark}
            voiceovers={voiceovers}
            aspectRatio={aspectRatio}
            currentTime={currentTime}
            setCurrentTime={setCurrentTime}
            isPlaying={isPlaying}
            setIsPlaying={setIsPlaying}
            totalDuration={totalDuration}
            bgm={bgm}
          />
        </ErrorBoundary>
      </div>

      {/* Bottom Timeline Tracks */}
      <Timeline
        clips={clips}
        setClips={setClips}
        selectedClipId={selectedClipId}
        setSelectedClipId={setSelectedClipId}
        subtitles={subtitles}
        setSubtitles={setSubtitles}
        voiceovers={voiceovers}
        setVoiceovers={setVoiceovers}
        currentTime={currentTime}
        setCurrentTime={setCurrentTime}
        totalDuration={totalDuration}
        onSplitClip={handleSplitClip}
        isPlaying={isPlaying}
        setIsPlaying={setIsPlaying}
        bgm={bgm}
        setBgm={setBgm}
        onOpenMusicTab={handleOpenMusicTab}
        onOpenTransitionTab={handleOpenTransitionTab}
        onExtractAudio={handleExtractAudio}
        onToggleMuteClip={handleToggleMuteClip}
      />

      {/* Export Modal with Resolution & Sharpening Enhancer (Lazy-loaded) */}
      {isExportModalOpen && (
        <Suspense fallback={null}>
          <ExportModal
            isOpen={isExportModalOpen}
            onClose={handleCloseExport}
            progress={exportProgress}
            exportedBlob={exportedBlob}
            projectName={projectName}
            isExporting={isExporting}
            aspectRatio={aspectRatio}
            onStartExport={handleStartExport}
          />
        </Suspense>
      )}

      {/* Auto Subtitle (Speech-to-Text) Modal (Lazy-loaded) */}
      {isAutoSubtitleModalOpen && (
        <Suspense fallback={null}>
          <AutoSubtitleModal
            isOpen={isAutoSubtitleModalOpen}
            onClose={handleCloseAutoSubtitle}
            clips={clips}
            voiceovers={voiceovers}
            onApplySubtitles={handleApplySubtitles}
            totalDuration={totalDuration}
          />
        </Suspense>
      )}

      {/* Scene Generator Modal (Lazy-loaded) */}
      {isSceneGeneratorOpen && (
        <Suspense fallback={null}>
          <SceneGeneratorModal
            isOpen={isSceneGeneratorOpen}
            onClose={handleCloseSceneGenerator}
            onApplyScenes={handleApplyGeneratedScenes}
          />
        </Suspense>
      )}

      {/* Prompt -> 3D Scene Generator Modal (Lazy-loaded) */}
      {isPrompt3DOpen && (
        <Suspense fallback={null}>
          <Prompt3DModal
            isOpen={isPrompt3DOpen}
            onClose={handleClosePrompt3D}
            onAdd3DClip={handleAddPrompt3DClip}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
