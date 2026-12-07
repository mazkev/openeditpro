import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  Sparkles,
  X,
  Languages,
  Mic,
  CheckCircle2,
  Play,
  AlertTriangle,
  FileText,
  Wand2,
  Cpu,
  Loader2,
  Download,
} from 'lucide-react';
import type { VideoClip, Subtitle, Voiceover } from '../types/editor';
import { formatTime } from '../utils/time';
import { downloadSrtFile } from '../utils/srt';
import {
  transcribeInternalAudioWithWhisper,
  type WhisperModelId,
} from '../utils/whisperTranscribe';

interface AutoSubtitleModalProps {
  isOpen: boolean;
  onClose: () => void;
  clips: VideoClip[];
  voiceovers?: Voiceover[];
  onApplySubtitles: (newSubtitles: Subtitle[]) => void;
  totalDuration: number;
}

// Window speech recognition type declaration
interface IWindow extends Window {
  webkitSpeechRecognition?: any;
  SpeechRecognition?: any;
}

const AutoSubtitleModalComponent: React.FC<AutoSubtitleModalProps> = ({
  isOpen,
  onClose,
  clips,
  voiceovers = [],
  onApplySubtitles,
  totalDuration,
}) => {
  const [activeMode, setActiveMode] = useState<'internal' | 'script' | 'mic'>('internal');
  const [whisperModel, setWhisperModel] = useState<WhisperModelId>('Xenova/whisper-base');
  const [isWhisperRunning, setIsWhisperRunning] = useState(false);
  const [whisperProgress, setWhisperProgress] = useState(0);
  const [whisperStatus, setWhisperStatus] = useState('');
  const [whisperError, setWhisperError] = useState<string | null>(null);
  const [scriptText, setScriptText] = useState('');
  const [language, setLanguage] = useState<'id-ID' | 'en-US' | 'auto'>('id-ID');
  const [isListening, setIsListening] = useState(false);
  const [transcribedList, setTranscribedList] = useState<
    { id: string; text: string; startTime: number; endTime: number }[]
  >([]);
  const [currentSentence, setCurrentSentence] = useState('');
  const [progressTime, setProgressTime] = useState(0);
  const [isSupported] = useState(() => {
    if (typeof window === 'undefined') return false;
    const win = window as unknown as IWindow;
    return !!(win.SpeechRecognition || win.webkitSpeechRecognition);
  });
  const [statusMessage, setStatusMessage] = useState('Siap mendengarkan mikrofon / speaker video...');

  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const isListeningRef = useRef<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopTranscription = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    setStatusMessage('Transkripsi selesai! Periksa hasil subtitle di bawah.');
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = '';
      } catch {
        // Ignore audio stop error
      }
      audioRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop error
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen && isListeningRef.current) {
      stopTranscription();
    }
  }, [isOpen, stopTranscription]);

  useEffect(() => {
    return () => {
      if (isListeningRef.current) {
        stopTranscription();
      }
    };
  }, [stopTranscription]);

  const startAutoTranscription = useCallback(async () => {
    const win = window as unknown as IWindow;
    const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      setStatusMessage('Browser ini tidak mendukung Web Speech Recognition. Gunakan tab "Tempel Naskah" atau buka di Chrome/Edge.');
      return;
    }

    // Reset previous session cleanly
    stopTranscription();
    setTranscribedList([]);
    setCurrentSentence('');
    isListeningRef.current = true;
    setIsListening(true);
    setProgressTime(0);
    setStatusMessage('Memulai pemutaran & mendengarkan mikrofon...');

    try {
      const recognition = new SpeechRecognitionClass();
      recognitionRef.current = recognition;

      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = language === 'auto' ? 'id-ID' : language;

      let sentenceStartTime = 0;
      startTimeRef.current = performance.now();

      // Play first available clip audio or voiceover audio in background
      const playableClip = clips.find((c) => Boolean(c.url));
      const playableVo = voiceovers.find((v) => Boolean(v.url));
      const audioSrc = playableClip?.url || playableVo?.url;
      if (audioSrc) {
        const audio = new Audio(audioSrc);
        if (playableClip) {
          audio.currentTime = playableClip.trimStart;
        }
        audioRef.current = audio;
        audio.play().catch(() => {});
      }

      recognition.onstart = () => {
        setStatusMessage('Mikrofon aktif! Ucapkan atau putar audio lewat speaker...');
        sentenceStartTime = 0;
      };

      recognition.onresult = (event: any) => {
        const currentTimeOffset = (performance.now() - startTimeRef.current) / 1000;
        let interimText = '';
        let finalSentence = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalSentence += transcript;
          } else {
            interimText += transcript;
          }
        }

        if (interimText) {
          setCurrentSentence(interimText);
        }

        if (finalSentence.trim().length > 0) {
          const cleanText = finalSentence.trim();
          const calculatedStart = Math.max(0, sentenceStartTime);
          const calculatedEnd = Math.max(calculatedStart + 1.5, currentTimeOffset);

          setTranscribedList((prev) => [
            ...prev,
            {
              id: `auto-sub-${Date.now()}-${prev.length}`,
              text: cleanText,
              startTime: parseFloat(calculatedStart.toFixed(1)),
              endTime: parseFloat(calculatedEnd.toFixed(1)),
            },
          ]);

          setCurrentSentence('');
          sentenceStartTime = currentTimeOffset + 0.3;
        }
      };

      recognition.onerror = (err: any) => {
        console.warn('Speech recognition error:', err);
        if (err.error === 'not-allowed' || err.error === 'service-not-allowed') {
          setStatusMessage('Izin mikrofon ditolak browser. Aktifkan izin mic atau gunakan tab "Tempel Naskah".');
          stopTranscription();
        } else if (err.error === 'no-speech') {
          setStatusMessage('Belum ada suara terdeteksi di mikrofon...');
        } else {
          setStatusMessage(`Status mic: ${err.error || 'Menunggu suara...'}`);
        }
      };

      const maxListenDuration = totalDuration > 0 ? totalDuration : 120;

      recognition.onend = () => {
        if (isListeningRef.current) {
          const elapsed = (performance.now() - startTimeRef.current) / 1000;
          if (elapsed < maxListenDuration) {
            try {
              recognition.start();
            } catch {
              // Ignore restart error if busy
            }
          } else {
            stopTranscription();
          }
        }
      };

      recognition.start();

      // Timer to advance progress
      timerRef.current = window.setInterval(() => {
        const elapsed = (performance.now() - startTimeRef.current) / 1000;
        setProgressTime(elapsed);

        if (totalDuration > 0 && elapsed >= totalDuration) {
          stopTranscription();
        }
      }, 200);
    } catch (err) {
      console.error(err);
      isListeningRef.current = false;
      setIsListening(false);
      setStatusMessage('Gagal mengaktifkan pengenalan suara. Gunakan tab "Tempel Naskah".');
    }
  }, [clips, voiceovers, language, stopTranscription, totalDuration]);

  const handleRunWhisper = async () => {
    setWhisperError(null);
    setIsWhisperRunning(true);
    setWhisperProgress(2);
    setWhisperStatus('Mempersiapkan audio internal...');
    setTranscribedList([]);

    try {
      const segments = await transcribeInternalAudioWithWhisper({
        clips,
        voiceovers,
        totalDuration,
        language,
        modelId: whisperModel,
        onProgress: ({ status, progress }) => {
          setWhisperStatus(status);
          setWhisperProgress(progress);
        },
      });

      if (segments.length === 0) {
        setWhisperError('Audio terdengar, namun tidak ada ucapan yang terdeteksi.');
      } else {
        setTranscribedList(segments);
        setStatusMessage(`Berhasil mentranskrip ${segments.length} segmen dari audio internal.`);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal mentranskrip audio internal.';
      setWhisperError(message);
    } finally {
      setIsWhisperRunning(false);
    }
  };

  const handleGenerateFromScript = () => {
    const rawLines = scriptText
      .split(/\r?\n/)
      .flatMap((line) => line.split(/(?<=[.!?])\s+/))
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (rawLines.length === 0) {
      setStatusMessage('Masukkan teks naskah terlebih dahulu.');
      return;
    }

    const baseDuration =
      totalDuration > 0 ? totalDuration : Math.max(8, rawLines.length * 3);
    const step = baseDuration / rawLines.length;

    const generated = rawLines.map((text, idx) => {
      const startTime = parseFloat((idx * step).toFixed(1));
      const endTime = parseFloat(Math.max(startTime + 0.8, (idx + 1) * step - 0.1).toFixed(1));
      return {
        id: `script-sub-${Date.now()}-${idx}`,
        text,
        startTime,
        endTime,
      };
    });

    setTranscribedList(generated);
    setStatusMessage(`Berhasil membagi ${generated.length} kalimat ke durasi ${formatTime(baseDuration)}.`);
  };

  // Simulate AI transcription for demo or quick auto captions
  const handleSimulateAutoCaptions = () => {
    const sampleSentences = [
      'Halo semuanya, selamat datang kembali di channel ini!',
      'Hari ini kita akan mengulas trik editing video yang sangat keren.',
      'Perhatikan bagaimana potongan video ini berpindah dengan sangat mulus.',
      'Jangan lupa untuk like, share, dan subscribe untuk video berikutnya!',
    ];

    const generated: Subtitle[] = [];
    const step = Math.max(2, totalDuration / sampleSentences.length);

    sampleSentences.forEach((text, i) => {
      const start = i * step + 0.5;
      const end = Math.min(start + step - 0.5, totalDuration > 0 ? totalDuration : 999);
      if (totalDuration === 0 || start < totalDuration) {
        generated.push({
          id: `ai-sub-${Date.now()}-${i}`,
          text,
          startTime: parseFloat(start.toFixed(1)),
          endTime: parseFloat(end.toFixed(1)),
          fontSize: 26,
          color: '#ffffff',
          bgColor: 'rgba(0,0,0,0.7)',
          positionY: 85,
        });
      }
    });

    onApplySubtitles(generated);
    onClose();
  };

  const handleApply = () => {
    if (transcribedList.length === 0) {
      alert('Belum ada kalimat yang berhasil ditranskrip.');
      return;
    }

    const newSubs: Subtitle[] = transcribedList.map((item) => ({
      id: item.id,
      text: item.text,
      startTime: item.startTime,
      endTime: item.endTime,
      fontSize: 26,
      color: '#ffffff',
      bgColor: 'transparent',
      strokeColor: '#000000',
      strokeWidth: 3,
      fontFamily: 'impact',
      isUppercase: true,
      positionY: 82,
    }));

    onApplySubtitles(newSubs);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 select-none">
      <div className="bg-[#171822] border border-[#2e3146] rounded-2xl w-full max-w-lg p-6 shadow-2xl relative flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#252838] mb-4">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-500/20 text-teal-400 flex items-center justify-center border border-teal-500/30">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-gray-100 flex items-center space-x-2">
                <span>Auto Subtitle (AI Speech-to-Text)</span>
                <span className="text-[10px] bg-teal-500/20 text-teal-300 px-2 py-0.5 rounded-full font-mono">
                  Smart AI
                </span>
              </h3>
              <p className="text-[11px] text-gray-400">
                Mendengarkan percakapan audio video dan mengubahnya menjadi subtitle otomatis
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              stopTranscription();
              onClose();
            }}
            className="text-gray-400 hover:text-gray-200 p-1 rounded-lg hover:bg-[#252838] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#12131a] rounded-xl border border-[#252838] mb-3">
          <button
            type="button"
            disabled={isWhisperRunning}
            onClick={() => {
              if (isListening) stopTranscription();
              setActiveMode('internal');
            }}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 transition-all ${
              activeMode === 'internal'
                ? 'bg-teal-500 text-black shadow'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Audio Internal (AI)</span>
          </button>

          <button
            type="button"
            disabled={isWhisperRunning}
            onClick={() => {
              if (isListening) stopTranscription();
              setActiveMode('script');
            }}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 transition-all ${
              activeMode === 'script'
                ? 'bg-teal-500 text-black shadow'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Tempel Naskah</span>
          </button>

          <button
            type="button"
            disabled={isWhisperRunning}
            onClick={() => setActiveMode('mic')}
            className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center space-x-1 transition-all ${
              activeMode === 'mic'
                ? 'bg-teal-500 text-black shadow'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <Mic className="w-3.5 h-3.5 flex-shrink-0" />
            <span>Mic Live</span>
          </button>
        </div>

        {activeMode === 'internal' ? (
          <div className="bg-[#12131a] p-3.5 rounded-xl border border-[#252838] mb-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-gray-100 flex items-center space-x-1.5">
                  <Cpu className="w-3.5 h-3.5 text-teal-400" />
                  <span>Whisper AI Lokal (Baca Audio Video Langsung)</span>
                </p>
                <p className="text-[10px] text-gray-400 mt-0.5">
                  Mengekstrak suara internal video &amp; voiceover tanpa mikrofon dan tanpa API key.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Bahasa Audio</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'id-ID' | 'en-US' | 'auto')}
                  disabled={isWhisperRunning}
                  className="w-full bg-[#1b1c26] border border-[#2e3146] text-gray-200 text-xs rounded-lg px-2.5 py-1.5 outline-none focus:border-teal-500"
                >
                  <option value="id-ID">🇮🇩 Bahasa Indonesia</option>
                  <option value="en-US">🇺🇸 English</option>
                  <option value="auto">🌐 Deteksi Otomatis</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-gray-400 mb-1">Model Whisper</label>
                <select
                  value={whisperModel}
                  onChange={(e) => setWhisperModel(e.target.value as WhisperModelId)}
                  disabled={isWhisperRunning}
                  className="w-full bg-[#1b1c26] border border-[#2e3146] text-gray-200 text-xs rounded-lg px-2.5 py-1.5 outline-none focus:border-teal-500"
                >
                  <option value="Xenova/whisper-tiny">⚡ Tiny (~40MB, Cepat)</option>
                  <option value="Xenova/whisper-base">🎯 Base (~140MB, Seimbang)</option>
                  <option value="Xenova/whisper-small">🔥 Small (~240MB, Paling Akurat)</option>
                </select>
              </div>
            </div>

            {whisperError && (
              <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded-lg text-[11px] text-red-300 flex items-start space-x-2">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>{whisperError}</span>
              </div>
            )}

            {isWhisperRunning ? (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] text-teal-300 font-medium">
                  <span className="flex items-center space-x-1.5 truncate">
                    <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                    <span className="truncate">{whisperStatus}</span>
                  </span>
                  <span className="font-mono flex-shrink-0">{whisperProgress}%</span>
                </div>
                <div className="w-full bg-[#1e202c] h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-teal-400 h-full transition-all duration-300"
                    style={{ width: `${whisperProgress}%` }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleRunWhisper}
                disabled={clips.length === 0 && voiceovers.length === 0}
                className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all ${
                  clips.length === 0 && voiceovers.length === 0
                    ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                    : 'bg-gradient-to-r from-teal-400 to-cyan-500 hover:from-teal-300 hover:to-cyan-400 text-black shadow-md active:scale-95'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Transkrip Audio Internal Sekarang</span>
              </button>
            )}
          </div>
        ) : activeMode === 'script' ? (
          <div className="bg-[#12131a] p-3.5 rounded-xl border border-[#252838] mb-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-200">
                Tempel naskah / narasi video Anda
              </span>
              <span className="text-[10px] text-teal-400 font-mono">
                Durasi: {totalDuration > 0 ? formatTime(totalDuration) : 'Otomatis'}
              </span>
            </div>

            <textarea
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              rows={4}
              placeholder="Contoh:&#10;Halo semuanya, selamat datang di video ini!&#10;Hari ini kita akan membahas topik yang sangat menarik.&#10;Jangan lupa like dan subscribe ya!"
              className="w-full bg-[#1b1c26] border border-[#2e3146] rounded-xl p-2.5 text-xs text-gray-100 placeholder-gray-500 outline-none focus:border-teal-500 resize-none leading-relaxed"
            />

            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] text-gray-400">
                Tiap baris atau kalimat (. ! ?) otomatis dibagi waktunya ke timeline.
              </p>
              <button
                type="button"
                onClick={handleGenerateFromScript}
                disabled={!scriptText.trim()}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 flex-shrink-0 transition-all ${
                  scriptText.trim()
                    ? 'bg-gradient-to-r from-teal-400 to-cyan-500 hover:from-teal-300 hover:to-cyan-400 text-black shadow-md active:scale-95'
                    : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Bagi Waktu Otomatis</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Browser Support Alert */}
            {!isSupported && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start space-x-2.5 mb-3 text-xs text-amber-300">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Perhatian Browser</p>
                  <p className="text-[11px] text-amber-200/80">
                    Browser ini tidak mendukung Web Speech API. Gunakan tab "Tempel Naskah" atau buka di Google Chrome / Microsoft Edge.
                  </p>
                </div>
              </div>
            )}

            {/* Settings: Language */}
            <div className="bg-[#12131a] p-3 rounded-xl border border-[#252838] mb-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-300 flex items-center space-x-1.5">
                  <Languages className="w-4 h-4 text-teal-400" />
                  <span>Bahasa Percakapan</span>
                </span>

                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as any)}
                  disabled={isListening}
                  className="bg-[#1b1c26] border border-[#2e3146] text-gray-200 text-xs rounded-lg px-2.5 py-1 outline-none focus:border-teal-500 font-medium"
                >
                  <option value="id-ID">🇮🇩 Bahasa Indonesia</option>
                  <option value="en-US">🇺🇸 English (US)</option>
                  <option value="auto">🌐 Deteksi Otomatis</option>
                </select>
              </div>
            </div>

            {/* Real-time Listening Card */}
            <div className="bg-[#12131a] p-4 rounded-xl border border-[#252838] flex flex-col items-center justify-center text-center mb-4">
              {isListening ? (
                <div className="flex flex-col items-center space-y-2 w-full">
                  <div className="w-12 h-12 rounded-full bg-teal-500/20 border-2 border-teal-500 flex items-center justify-center text-teal-400 animate-pulse">
                    <Mic className="w-6 h-6 animate-bounce" />
                  </div>

                  <div className="text-xs font-bold text-teal-300">
                    Mendengarkan... ({formatTime(progressTime)} / {formatTime(totalDuration > 0 ? totalDuration : 120)})
                  </div>

                  {/* Progress bar */}
                  <div className="w-full bg-[#1e202c] h-1.5 rounded-full overflow-hidden my-1">
                    <div
                      className="bg-teal-400 h-full transition-all duration-300"
                      style={{
                        width: totalDuration > 0 ? `${Math.min(100, (progressTime / totalDuration) * 100)}%` : '50%',
                      }}
                    />
                  </div>

                  {/* Active sentence preview */}
                  <div className="min-h-7 px-3 py-1 bg-[#1a1c26] rounded-lg border border-teal-500/30 text-xs text-gray-200 italic w-full truncate">
                    {currentSentence ? `"${currentSentence}..."` : 'Mendeteksi vokal dan kata-kata...'}
                  </div>

                  <button
                    onClick={stopTranscription}
                    className="px-4 py-1.5 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded-lg shadow-md transition-colors mt-1"
                  >
                    Selesai Mendengarkan
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center space-y-2.5">
                  <div className="w-12 h-12 rounded-full bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400">
                    <Mic className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-200">{statusMessage}</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">
                      Browser menangkap suara lewat mikrofon (nyalakan speaker tanpa headset, atau pakai tab "Tempel Naskah").
                    </p>
                  </div>

                  <div className="flex space-x-2 pt-1">
                    <button
                      onClick={startAutoTranscription}
                      className="px-4 py-2 bg-gradient-to-r from-teal-400 to-cyan-500 hover:from-teal-300 hover:to-cyan-400 text-black text-xs font-bold rounded-xl shadow-md transition-all flex items-center space-x-1.5 active:scale-95"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Mulai Dengarkan</span>
                    </button>

                    <button
                      onClick={handleSimulateAutoCaptions}
                      className="px-3 py-2 bg-[#202230] hover:bg-[#282a3c] text-teal-300 border border-teal-500/30 text-xs font-semibold rounded-xl transition-all flex items-center space-x-1"
                      title="Generate subtitle contoh otomatis"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                      <span>Contoh Cepat</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Results List */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 mb-4 min-h-[140px] max-h-[180px]">
          <span className="text-xs font-semibold text-gray-300 block">
            Hasil Subtitle Terdeteksi ({transcribedList.length})
          </span>

          {transcribedList.length === 0 ? (
            <div className="text-center py-6 text-gray-500 text-xs bg-[#12131a] rounded-xl border border-[#252838]">
              Belum ada percakapan terdeteksi. Klik "Mulai Dengarkan Video" di atas.
            </div>
          ) : (
            transcribedList.map((item, idx) => (
              <div
                key={item.id}
                className="bg-[#12131a] p-2.5 rounded-xl border border-[#252838] flex items-center justify-between space-x-3 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center space-x-1.5">
                    <span className="text-[10px] text-gray-500 font-mono flex-shrink-0">
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => {
                        const updated = e.target.value;
                        setTranscribedList((prev) =>
                          prev.map((sub) => (sub.id === item.id ? { ...sub, text: updated } : sub))
                        );
                      }}
                      className="w-full bg-[#1b1c26] border border-[#2e3146] focus:border-teal-500 rounded-md px-2 py-1 text-xs text-gray-100 outline-none"
                    />
                  </div>
                  <p className="text-[10px] text-teal-400 font-mono">
                    {formatTime(item.startTime)} - {formatTime(item.endTime)}
                  </p>
                </div>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              </div>
            ))
          )}
        </div>

        {/* Action Footer */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#252838]">
          <button
            type="button"
            onClick={() => downloadSrtFile(transcribedList, 'auto-subtitle.srt')}
            disabled={transcribedList.length === 0}
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all ${
              transcribedList.length === 0
                ? 'bg-gray-800/60 text-gray-600 cursor-not-allowed'
                : 'bg-[#202230] hover:bg-[#2a2d40] text-teal-300 border border-teal-500/30'
            }`}
            title="Unduh hasil transkripsi sebagai file .SRT"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download .SRT</span>
          </button>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                stopTranscription();
                onClose();
              }}
              className="px-4 py-2 text-xs text-gray-400 hover:text-gray-200 rounded-lg hover:bg-[#202230] transition-colors"
            >
              Batal
            </button>

            <button
              onClick={handleApply}
              disabled={transcribedList.length === 0}
              className={`px-5 py-2 rounded-xl text-xs font-bold transition-all shadow-md ${
                transcribedList.length === 0
                  ? 'bg-gray-800 text-gray-600 cursor-not-allowed'
                  : 'bg-teal-500 hover:bg-teal-400 text-black active:scale-95'
              }`}
            >
              Terapkan ke Timeline ({transcribedList.length} Subtitle)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const AutoSubtitleModal = React.memo(AutoSubtitleModalComponent);
