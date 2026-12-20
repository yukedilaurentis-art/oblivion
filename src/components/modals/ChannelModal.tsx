import React, { useEffect, useState } from 'react';
import { X, Play, Check, Plus, UserCheck, UserPlus, Sparkles, Clock } from 'lucide-react';
import { Track, Channel } from '../../types/player';
import { useAudio } from '../../context/AudioContext';
import { isCapacitorNative } from '../../utils/native';
import { searchYouTubeOnline } from '../../utils/youtube';

interface ChannelModalProps {
  channelName: string | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ChannelModal: React.FC<ChannelModalProps> = ({ channelName, isOpen, onClose }) => {
  const { playTrack, currentAccent, followedChannels, toggleFollowChannel, isChannelFollowed } = useAudio();
  const [loading, setLoading] = useState<boolean>(true);
  const [channelData, setChannelData] = useState<Channel | null>(null);
  const [videos, setVideos] = useState<Track[]>([]);

  useEffect(() => {
    if (!isOpen || !channelName) return;

    let isMounted = true;
    setLoading(true);

    const fallbackChannel: Channel = {
      id: channelName,
      name: channelName,
      avatar: `https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200&auto=format&fit=crop`,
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
          avatar: firstTrack?.thumbnail || fallbackChannel.avatar,
          subscribers: 'Canal Verificado • YouTube',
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none">
      <div className="w-full max-w-lg bg-zinc-950 border border-white/10 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
        {/* Header Bar */}
        <div className="relative p-6 border-b border-white/5 bg-gradient-to-b from-white/5 to-transparent flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-white/20 shadow-lg bg-zinc-900 shrink-0">
              <img
                src={
                  channelData?.avatar ||
                  'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200&auto=format&fit=crop'
                }
                alt={channelName}
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-1.5">
                {channelData?.name || channelName}
                <Sparkles className="w-4 h-4 text-amber-400" />
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {channelData?.subscribers || 'Criador do YouTube'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Button: Seguir / Seguindo */}
        <div className="px-6 py-3 border-b border-white/5 bg-black/40 flex items-center justify-between">
          <span className="text-xs text-zinc-400 font-medium">
            {videos.length > 0 ? `${videos.length} vídeos (Mais recentes primeiro)` : 'Vídeos do Criador'}
          </span>
          <button
            onClick={handleToggleFollow}
            className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all shadow-md ${
              isFollowing
                ? 'bg-zinc-800 text-zinc-200 border border-white/10 hover:bg-zinc-700'
                : `${currentAccent.bgClass} text-white hover:brightness-110`
            }`}
          >
            {isFollowing ? (
              <>
                <UserCheck className="w-4 h-4 text-emerald-400" />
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

        {/* Video List (Recent to Oldest) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 no-scrollbar">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-zinc-500 font-mono">Carregando vídeos recentes do canal...</p>
            </div>
          ) : videos.length === 0 ? (
            <div className="py-12 text-center text-zinc-500 text-sm">Nenhum vídeo encontrado para este canal.</div>
          ) : (
            videos.map((track, idx) => (
              <div
                key={track.id + idx}
                onClick={() => {
                  playTrack(track, videos);
                  onClose();
                }}
                className="flex items-center gap-3.5 p-2.5 rounded-2xl bg-white/5 border border-white/5 hover:bg-white/10 hover:border-white/20 transition-all cursor-pointer group"
              >
                <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-white/10 bg-zinc-900">
                  <img src={track.thumbnail} alt={track.title} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Play className="w-5 h-5 text-white fill-white" />
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-semibold text-white truncate group-hover:text-violet-300 transition-colors">
                    {track.title}
                  </h4>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-zinc-400">
                    <span className="flex items-center gap-1 font-mono text-zinc-500">
                      <Clock className="w-3 h-3" />
                      {track.durationFormatted}
                    </span>
                    <span>•</span>
                    <span className="text-zinc-500">{track.playsCount ? `${(track.playsCount / 1000).toFixed(0)}k visualizações` : 'YouTube'}</span>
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
