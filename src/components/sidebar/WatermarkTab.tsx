import React, { useRef } from 'react';
import { Upload } from 'lucide-react';
import type { Watermark, WatermarkPosition } from '../../types/editor';

interface WatermarkTabProps {
  watermark: Watermark;
  setWatermark: React.Dispatch<React.SetStateAction<Watermark>>;
}

export const WatermarkTab: React.FC<WatermarkTabProps> = ({ watermark, setWatermark }) => {
  const watermarkImgRef = useRef<HTMLInputElement>(null);

  const handleWatermarkImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setWatermark((prev) => ({
      ...prev,
      type: 'image',
      imageUrl: url,
      enabled: true,
    }));
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto pr-1 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-gray-200">Watermark Video</h2>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={watermark.enabled}
            onChange={(e) =>
              setWatermark((prev) => ({ ...prev, enabled: e.target.checked }))
            }
            className="sr-only peer"
          />
          <div className="w-9 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-teal-500"></div>
        </label>
      </div>

      <div className="bg-[#171820] p-3 rounded-xl border border-[#252834] space-y-3">
        <span className="text-xs font-semibold text-gray-300 block">Tipe Watermark</span>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setWatermark((prev) => ({ ...prev, type: 'text' }))}
            className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              watermark.type === 'text'
                ? 'bg-teal-500/20 text-teal-300 border-teal-500/50'
                : 'bg-[#20222d] text-gray-400 border-transparent hover:text-gray-200'
            }`}
          >
            Teks
          </button>
          <button
            onClick={() => setWatermark((prev) => ({ ...prev, type: 'image' }))}
            className={`py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              watermark.type === 'image'
                ? 'bg-teal-500/20 text-teal-300 border-teal-500/50'
                : 'bg-[#20222d] text-gray-400 border-transparent hover:text-gray-200'
            }`}
          >
            Logo Gambar
          </button>
        </div>

        {watermark.type === 'text' ? (
          <div>
            <span className="text-[11px] text-gray-400 block mb-1">Teks Watermark:</span>
            <input
              type="text"
              value={watermark.text}
              onChange={(e) =>
                setWatermark((prev) => ({ ...prev, text: e.target.value }))
              }
              placeholder="misal: @CapCutCreator"
              className="w-full bg-[#101115] border border-[#2b2d3d] rounded-lg px-2.5 py-1.5 text-xs text-gray-200 outline-none focus:border-teal-500/60"
            />
          </div>
        ) : (
          <div>
            <span className="text-[11px] text-gray-400 block mb-1">File Gambar Logo:</span>
            <input
              ref={watermarkImgRef}
              type="file"
              accept="image/*"
              onChange={handleWatermarkImageUpload}
              className="hidden"
            />
            <button
              onClick={() => watermarkImgRef.current?.click()}
              className="w-full py-2 bg-[#20222d] hover:bg-[#282a38] text-xs text-teal-300 font-medium rounded-lg border border-[#2f3244] flex items-center justify-center space-x-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{watermark.imageUrl ? 'Ganti Logo Gambar' : 'Pilih Logo PNG/JPG'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Position Picker */}
      <div className="bg-[#171820] p-3 rounded-xl border border-[#252834] space-y-2">
        <span className="text-xs font-semibold text-gray-300 block">Posisi Watermark</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              ['top-left', 'Kiri Atas'],
              ['center', 'Tengah'],
              ['top-right', 'Kanan Atas'],
              ['bottom-left', 'Kiri Bawah'],
              ['', ''],
              ['bottom-right', 'Kanan Bawah'],
            ] as [WatermarkPosition | '', string][]
          ).map(([pos, label], i) => {
            if (!pos) return <div key={i} />;
            return (
              <button
                key={pos}
                onClick={() => setWatermark((prev) => ({ ...prev, position: pos }))}
                className={`py-1 px-1 rounded text-[11px] font-medium border transition-colors ${
                  watermark.position === pos
                    ? 'bg-teal-500 text-black border-teal-400 font-semibold'
                    : 'bg-[#20222d] text-gray-400 border-transparent hover:text-gray-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sliders: Opacity & Scale */}
      <div className="bg-[#171820] p-3 rounded-xl border border-[#252834] space-y-3">
        <div>
          <div className="flex justify-between text-[11px] text-gray-400 mb-1">
            <span>Transparansi (Opacity):</span>
            <span className="text-teal-400">{Math.round(watermark.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.1"
            max="1"
            step="0.05"
            value={watermark.opacity}
            onChange={(e) =>
              setWatermark((prev) => ({ ...prev, opacity: parseFloat(e.target.value) }))
            }
            className="w-full accent-teal-400"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-gray-400 mb-1">
            <span>Ukuran Skala:</span>
            <span className="text-teal-400">{watermark.scale}x</span>
          </div>
          <input
            type="range"
            min="0.5"
            max="2"
            step="0.1"
            value={watermark.scale}
            onChange={(e) =>
              setWatermark((prev) => ({ ...prev, scale: parseFloat(e.target.value) }))
            }
            className="w-full accent-teal-400"
          />
        </div>
      </div>
    </div>
  );
};
