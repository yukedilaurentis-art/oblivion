import React, { useState } from 'react';
import { useAudio } from '../../context/AudioContext';
import { Track } from '../../types/player';
import { Share2, X, Copy, Check, Link, ExternalLink } from 'lucide-react';

interface ShareModalProps {
  track: Track | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ track, isOpen, onClose }) => {
  const { currentAccent } = useAudio();
  const [copied, setCopied] = useState(false);

  if (!isOpen || !track) return null;

  const shareUrl = `https://www.youtube.com/watch?v=${track.id}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-md animate-fade-in">
      <div
        className="w-full max-w-md bg-zinc-950/90 border border-zinc-800/80 rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-5 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800/60 pb-3">
          <div className="flex items-center gap-2.5">
            <Share2 className={`w-5 h-5 ${currentAccent.textClass}`} />
            <h3 className="font-semibold text-lg text-white">Share Audio Track</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full text-zinc-400 hover:text-white hover:bg-zinc-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Track Preview */}
        <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-zinc-900/80 border border-zinc-800/60">
          <img
            src={track.thumbnail}
            alt={track.title}
            className="w-14 h-14 rounded-xl object-cover shadow-md"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate">{track.title}</p>
            <p className="text-xs text-zinc-400 truncate">{track.artist}</p>
            <p className="text-[11px] text-zinc-500 mt-1 font-mono">ID: {track.id}</p>
          </div>
        </div>

        {/* URL Box */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-zinc-400">Direct Media Link</label>
          <div className="flex items-center gap-2 p-2 rounded-2xl bg-zinc-900 border border-zinc-800">
            <Link className="w-4 h-4 text-zinc-500 ml-2" />
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 bg-transparent text-xs text-zinc-300 focus:outline-none font-mono"
            />
            <button
              onClick={handleCopy}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white transition-all ${
                copied ? 'bg-emerald-600' : `${currentAccent.bgClass}`
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy
                </>
              )}
            </button>
          </div>
        </div>

        <a
          href={shareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-3.5 rounded-2xl bg-zinc-900/90 border border-zinc-800 hover:bg-zinc-800 text-zinc-200 hover:text-white flex items-center justify-center gap-2 text-sm font-medium transition-colors"
        >
          <ExternalLink className="w-4 h-4" />
          Open Original Video Page
        </a>
      </div>
    </div>
  );
};
