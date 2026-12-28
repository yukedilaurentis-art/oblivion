import React, { useEffect, useState } from 'react';
import { X, Play, UserCheck, UserPlus, Sparkles, Clock } from 'lucide-react';
import { Track, Channel } from '../../types/player';
import { useAudio } from '../../context/AudioContext';
import { isCapacitorNative } from '../../utils/native';
import { searchYouTubeOnline } from '../../utils/youtube';
import { SmartThumbnail } from '../common/SmartThumbnail';

interface ChannelModalProps {
  channelName: string | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ChannelModal: React.FC<ChannelModalProps> = ({ channelName, isOpen, onClose }) => {
  const { playTrack, currentAccent, toggleFollowChannel, isChannelFollowed, themeSettings } = useAudio();
  const [loading, setLoading] = useState<boolean>(true);
  const [channelData, setChannelData] = useState<Channel | null>(null);
  const [videos, setVideos] = useState<Track[]>([]);

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';

  useEffect(() => {
    if (!isOpen || !channelName) return;

    let isMounted = true;
    setLoading(true);

    const fallbackChannel: Channel = {
      id: channelName,
      name: channelName,
      avatar: '',
      subscribers: 'Criador no YouTube',
    };

    const loadChannel = async () => {
      if (isCapacitorNative()) {
        const tracks = await searchYouTubeOnline(`${channelName} canal`, 20);
        if (!isMounted) return;
        const firstTrack = tracks[0];
        setChannelData({
          id: channelName,
          name: firstTrack?.artist || channelName,
          avatar: firstTrack?.thumbnail || '',
          subscribers: 'Canal no YouTube',
        });
        setVideos(tracks);
        return;
      }

      const res = await fetch(`/api/channel?name=${encodeURIComponent(channelName)}`);
      const data = await res.json();
      if (!isMounted) return;
      if (data && data.channel) {
        setChannelData(data.channel);
        setVideos(data.videos || []);
      } else {
        setChannelData(fallbackChannel);
        setVideos([]);
      }
    };

    loadChannel()
      .catch((err) => {
        console.error('Error loading channel:', err);
        if (isMounted) {
          setChannelData(fallbackChannel);
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, channelName]);

  if (!isOpen || !channelName) return null;

  const isFollowing = isChannelFollowed(channelName);

  const handleToggleFollow = () => {
    toggleFollowChannel({
      id: channelName,
      name: channelData?.name || channelName,
      avatar: channelData?.avatar,
      subscribers: channelData?.subscribers,
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xl animate-fade-in select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg border rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col backdrop-blur-2xl ${
          isLight
            ? 'bg-white/90 border-slate-900/10 text-slate-900'
            : 'bg-zinc-950/90 border-white/15 text-white'
        }`}
      >
        {/* Header Bar */}
        <div
          className={`relative p-6 border-b flex items-center justify-between ${
            isLight ? 'border-slate-900/10 bg-slate-900/[0.03]' : 'border-white/10 bg-white/[0.04]'
          }`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-16 h-16 rounded-full overflow-hidden border-2 shadow-lg shrink-0 flex items-center justify-center ${
                isLight ? 'border-slate-900/10 bg-slate-200' : 'border-white/20 bg-white/10'
              }`}
            >
              <SmartThumbnail
                src={channelData?.avatar}
                alt={channelName}
                variant="avatar"
                fallbackLabel={channelName}
                containerClassName="w-full h-full"
                className="w-full h-full object-cover"
                loading="eager"
              />
            </div>
            <div className="min-w-0">
              <h2 className={`text-lg font-bold tracking-tight flex items-center gap-1.5 truncate ${titleText}`}>
                <span className="truncate">{channelData?.name || channelName}</span>
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              </h2>
              <p className={`text-xs mt-0.5 ${mutedText}`}>
                {channelData?.subscribers || 'Criador do YouTube'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className={`p-2 rounded-full transition-colors shrink-0 ${
              isLight ? 'bg-slate-900/5 hover:bg-slate-900/10 text-slate-600' : 'bg-white/10 hover:bg-white/20 text-zinc-300'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Button: Seguir / Seguindo */}
        <div
          className={`px-6 py-3 border-b flex items-center justify-between ${
            isLight ? 'border-slate-900/10 bg-slate-100/60' : 'border-white/10 bg-white/[0.03]'
          }`}
        >
          <span className={`text-xs font-medium ${mutedText}`}>
            {videos.length > 0 ? `${videos.length} vídeos recentes` : 'Vídeos do Criador'}
          </span>
          <button
            onClick={handleToggleFollow}
            className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all shadow-md whitespace-nowrap ${
              isFollowing
                ? isLight
                  ? 'bg-slate-900/10 text-slate-800 border border-slate-900/10'
                  : 'bg-white/10 text-zinc-200 border border-white/15'
                : `${currentAccent.bgClass} text-white hover:brightness-110`
            }`}
          >
            {isFollowing ? (
              <>
                <UserCheck className="w-4 h-4 text-emerald-500" />
                <span>Seguindo</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Seguir Canal</span>
              </>
            )}
          </button>
        </div>

        {/* Video List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 no-scrollbar">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <div className={`w-8 h-8 border-2 border-t-transparent rounded-full animate-spin ${currentAccent.borderClass}`} />
              <p className={`text-xs font-mono ${mutedText}`}>Carregando vídeos recentes do canal...</p>
            </div>
          ) : videos.length === 0 ? (
            <div className={`py-12 text-center text-sm ${mutedText}`}>Nenhum vídeo encontrado para este canal.</div>
          ) : (
            videos.map((track, idx) => (
              <div
                key={track.id + idx}
                onClick={() => {
                  playTrack(track, videos);
                  onClose();
                }}
                className={`flex items-center gap-3.5 p-2.5 rounded-2xl border transition-all cursor-pointer group ${
                  isLight
                    ? 'bg-white/60 border-slate-900/10 hover:bg-white'
                    : 'bg-white/[0.04] border-white/10 hover:bg-white/10'
                }`}
              >
                <div
                  className={`relative w-24 aspect-video rounded-xl overflow-hidden shrink-0 border ${
                    isLight ? 'border-slate-900/10' : 'border-white/10'
                  }`}
                >
                  <SmartThumbnail
                    src={track.thumbnail}
                    highResSrc={track.highResThumbnail}
                    videoId={track.id}
                    alt={track.title}
                    fallbackLabel={track.artist}
                    size="small"
                    containerClassName="w-full h-full"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Play className="w-5 h-5 text-white fill-white" />
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <h4 className={`text-xs font-semibold truncate transition-colors ${titleText}`}>
                    {track.title}
                  </h4>
                  <div className={`flex items-center gap-2 mt-1 text-[11px] ${mutedText}`}>
                    <span className="flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3" />
                      {track.durationFormatted}
                    </span>
                    <span>·</span>
                    <span>{track.playsCount ? `${(track.playsCount / 1000).toFixed(0)}k visualizações` : 'YouTube'}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
