import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Track } from '../../types/player';
import { Share2, X, Copy, Check, Link, ExternalLink } from 'lucide-react';
import { SmartThumbnail } from '../common/SmartThumbnail';

interface ShareModalProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ track, isOpen, onClose }) => {
  const { currentAccent, themeSettings } = useAudio();
  const [copied, setCopied] = useState(false);

  if (!isOpen || !track) return null;

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';

  const safeVideoId = /^[a-zA-Z0-9_-]{11}$/.test(track.id) ? track.id : '';
  const shareUrl = safeVideoId
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(safeVideoId)}`
    : '';

  const handleCopy = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xl animate-fade-in"
    >
      <div
        className={`w-full max-w-md border rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-5 animate-slide-up backdrop-blur-2xl ${
          isLight
            ? 'bg-white/90 border-slate-900/10 text-slate-900'
            : 'bg-zinc-950/90 border-white/15 text-white'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex items-center justify-between border-b pb-3 ${
            isLight ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Share2 className={`w-5 h-5 ${currentAccent.textClass}`} />
            <h3 className={`font-semibold text-lg ${titleText}`}>Compartilhar</h3>
          </div>
          <button
            onClick={onClose}
            className={`p-2 rounded-full transition-colors ${
              isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-900/5' : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Track Preview (16:9 thumbnail) */}
        <div
          className={`flex items-center gap-3.5 p-3.5 rounded-2xl border ${
            isLight ? 'bg-slate-900/5 border-slate-900/10' : 'bg-white/5 border-white/10'
          }`}
        >
          <SmartThumbnail
            src={track.thumbnail}
            highResSrc={track.highResThumbnail}
            videoId={track.id}
            alt={track.title}
            fallbackLabel={track.artist}
            size="small"
            priority
            containerClassName="w-20 aspect-video rounded-xl shadow-md shrink-0"
            className="w-full h-full object-cover"
            loading="eager"
          />
          <div className="flex-1 min-w-0">
            <p className={`text-sm font-semibold truncate ${titleText}`}>{track.title}</p>
            <p className={`text-xs truncate ${mutedText}`}>{track.artist}</p>
          </div>
        </div>

        {/* URL Box */}
        <div className="space-y-2">
          <label className={`text-xs font-medium ${mutedText}`}>Link Direto do Vídeo</label>
          <div
            className={`flex items-center gap-2 p-2 rounded-2xl border ${
              isLight ? 'bg-white border-slate-900/15' : 'bg-white/5 border-white/10'
            }`}
          >
            <Link className={`w-4 h-4 ml-2 shrink-0 ${mutedText}`} />
            <input
              type="text"
              readOnly
              value={shareUrl}
              className={`flex-1 bg-transparent text-xs focus:outline-none font-mono min-w-0 ${
                isLight ? 'text-slate-700' : 'text-zinc-300'
              }`}
            />
            <button
              onClick={handleCopy}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white transition-all shrink-0 ${
                copied ? 'bg-emerald-600' : `${currentAccent.bgClass}`
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Copiado!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copiar
                </>
              )}
            </button>
          </div>
        </div>

        {shareUrl && (
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full py-3.5 rounded-2xl border flex items-center justify-center gap-2 text-sm font-medium transition-colors ${
              isLight
                ? 'bg-slate-900/5 border-slate-900/10 text-slate-800 hover:bg-slate-900/10'
                : 'bg-white/5 border-white/10 text-zinc-200 hover:text-white hover:bg-white/10'
            }`}
          >
            <ExternalLink className="w-4 h-4" />
            Abrir Vídeo Original
          </a>
        )}
      </div>
    </div>
  );
};
