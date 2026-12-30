import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  Settings,
  Play,
  ListMusic,
  Clock,
  Info,
  User as UserIcon,
  LogOut,
  Calendar,
} from 'lucide-react';
import { useAudio } from '../../context/AudioContext';
import { DEFAULT_IMAGE_POSITION } from '../../services/firebase';
import { Playlist } from '../../types/player';
import { SmartThumbnail } from '../common/SmartThumbnail';

interface ProfileViewProps {
  onBack: () => void;
  onOpenSettings: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onBack, onOpenSettings }) => {
  const {
    firebaseUser,
    userProfile,
    playlists,
    history,
    playTrack,
    logoutGoogle,
    themeSettings,
    currentAccent,
  } = useAudio();

  const [tab, setTab] = useState<'playlists' | 'history' | 'about'>('playlists');
  const [signingOut, setSigningOut] = useState(false);

  const isLight = themeSettings.mode === 'light';
  const displayName = userProfile?.displayName?.trim() || '';
  const username = userProfile?.username?.trim() || '';
  const bio = userProfile?.bio?.trim() || '';
  const photoURL = userProfile?.photoURL || '';
  const bannerURL = userProfile?.bannerURL || '';
  const avatarPos = userProfile?.avatarPosition || DEFAULT_IMAGE_POSITION;
  const bannerPos = userProfile?.bannerPosition || DEFAULT_IMAGE_POSITION;
  const memberSince = userProfile?.memberSince || new Date().getFullYear();

  const deduplicatedHistory = useMemo(() => {
    const seen = new Set<string>();
    return history.filter((item) => {
      if (!item?.track?.id || seen.has(item.track.id)) return false;
      seen.add(item.track.id);
      return true;
    });
  }, [history]);

  const handlePlayPlaylist = (pl: Playlist) => {
    if (pl.tracks.length === 0) return;
    playTrack(pl.tracks[0], pl.tracks);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logoutGoogle();
      onBack();
    } finally {
      setSigningOut(false);
    }
  };

  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const cardBg = isLight
    ? 'bg-white border-black/10'
    : 'bg-zinc-950/90 border-white/10';
  const pageBg = isLight ? 'bg-transparent text-slate-900' : 'bg-transparent text-white';

  return (
    <div className={`min-h-screen pb-40 select-none settings-subpage-enter ${pageBg}`}>
      {/* Top Overlay Header with Safe Area */}
      <div className="relative">
        <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 sm:px-6 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-white flex items-center justify-center active:scale-95 transition-transform"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Configurações da conta"
            className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-white flex items-center justify-center active:scale-95 transition-transform"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {/* Wide Banner */}
        <div className="w-full h-44 sm:h-52 relative overflow-hidden bg-zinc-900 border-b border-white/10">
          {bannerURL ? (
            <img
              src={bannerURL}
              alt=""
              className="w-full h-full object-cover"
              style={{
                objectPosition: `${bannerPos.x}% ${bannerPos.y}%`,
                transform: `scale(${bannerPos.zoom})`,
                transformOrigin: `${bannerPos.x}% ${bannerPos.y}%`,
              }}
            />
          ) : (
            <div className="w-full h-full bg-zinc-900/90" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/35 pointer-events-none" />
        </div>

        {/* Overlapping Circular Avatar */}
        <div className="w-full pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8">
          <div className="relative -mt-12 flex items-end justify-between">
            <div
              className={`w-24 h-24 rounded-full overflow-hidden border-4 flex items-center justify-center shrink-0 shadow-xl ${
                isLight ? 'border-slate-50 bg-zinc-200' : 'border-black bg-zinc-900'
              }`}
            >
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={displayName || username || 'Avatar'}
                  className="w-full h-full object-cover"
                  style={{
                    objectPosition: `${avatarPos.x}% ${avatarPos.y}%`,
                    transform: `scale(${avatarPos.zoom})`,
                    transformOrigin: `${avatarPos.x}% ${avatarPos.y}%`,
                  }}
                />
              ) : (
                <UserIcon className="w-10 h-10 text-zinc-500" />
              )}
            </div>

            {firebaseUser && (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="mb-1 px-3.5 py-2 rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-400 text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-transform"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{signingOut ? 'Saindo...' : 'Sair'}</span>
              </button>
            )}
          </div>

          {/* Identity Block */}
          <div className="mt-3 space-y-1">
            <h1 className={`text-2xl font-extrabold tracking-tight ${titleText}`}>
              {displayName || (username ? `@${username}` : 'Perfil')}
            </h1>
            {username && (
              <p className={`text-sm font-medium ${mutedText}`}>@{username}</p>
            )}
            <div className={`flex items-center gap-1.5 text-xs pt-0.5 ${mutedText}`}>
              <Calendar className="w-3.5 h-3.5" />
              <span>membro desde {memberSince}</span>
            </div>
            {bio && (
              <p className={`text-sm pt-2 whitespace-pre-wrap leading-relaxed ${isLight ? 'text-slate-700' : 'text-zinc-200'}`}>
                {bio}
              </p>
            )}
          </div>

          {/* Tabs: Playlists / Histórico / Sobre */}
          <div className={`mt-6 flex items-center gap-2 border-b pb-3 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
            {[
              { id: 'playlists' as const, label: 'Playlists', icon: ListMusic },
              { id: 'history' as const, label: 'Histórico', icon: Clock },
              { id: 'about' as const, label: 'Sobre', icon: Info },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-4 py-2 rounded-2xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? 'text-white'
                      : isLight
                      ? 'bg-zinc-200/70 text-slate-600'
                      : 'bg-zinc-900/80 text-zinc-400'
                  }`}
                  style={isActive ? { backgroundColor: 'var(--accent)' } : undefined}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          <div className="mt-4">
            {tab === 'playlists' && (
              playlists.length === 0 ? (
                <div className={`p-8 rounded-3xl border text-center text-xs ${cardBg} ${mutedText}`}>
                  Nenhuma playlist
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {playlists.map((pl) => (
                    <div
                      key={pl.id}
                      onClick={() => handlePlayPlaylist(pl)}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border cursor-pointer ${cardBg}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${pl.coverGradient} flex items-center justify-center text-white shrink-0`}>
                          <ListMusic className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className={`text-sm font-bold truncate ${titleText}`}>{pl.title}</p>
                          <p className={`text-xs ${mutedText}`}>{pl.tracks.length} faixas</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={pl.tracks.length === 0}
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 disabled:opacity-35 ${currentAccent.bgClass}`}
                      >
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )
            )}

            {tab === 'history' && (
              deduplicatedHistory.length === 0 ? (
                <div className={`p-8 rounded-3xl border text-center text-xs ${cardBg} ${mutedText}`}>
                  Sem histórico
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                  {deduplicatedHistory.map((item) => (
                    <div
                      key={item.track.id}
                      onClick={() => playTrack(item.track, deduplicatedHistory.map((h) => h.track))}
                      className={`cv-auto flex items-center gap-3 p-2.5 rounded-2xl border cursor-pointer ${cardBg}`}
                    >
                      <SmartThumbnail
                        src={item.track.thumbnail}
                        highResSrc={item.track.highResThumbnail}
                        videoId={item.track.id}
                        alt={item.track.title}
                        fallbackLabel={item.track.artist}
                        size="small"
                        containerClassName="w-16 aspect-video rounded-xl shrink-0"
                        className="w-full h-full object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs font-bold truncate ${titleText}`}>{item.track.title}</p>
                        <p className={`text-[11px] truncate ${mutedText}`}>{item.track.artist}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {tab === 'about' && (
              <div className={`p-5 rounded-3xl border space-y-4 ${cardBg}`}>
                <div>
                  <span className={`text-[11px] uppercase tracking-wider font-bold ${mutedText}`}>Nome</span>
                  <p className={`text-sm font-semibold mt-0.5 ${titleText}`}>{displayName || '—'}</p>
                </div>
                <div>
                  <span className={`text-[11px] uppercase tracking-wider font-bold ${mutedText}`}>Usuário</span>
                  <p className={`text-sm font-semibold mt-0.5 ${titleText}`}>{username ? `@${username}` : '—'}</p>
                </div>
                <div>
                  <span className={`text-[11px] uppercase tracking-wider font-bold ${mutedText}`}>Biografia</span>
                  <p className={`text-sm mt-0.5 whitespace-pre-wrap ${isLight ? 'text-slate-700' : 'text-zinc-300'}`}>{bio || '—'}</p>
                </div>
                <div>
                  <span className={`text-[11px] uppercase tracking-wider font-bold ${mutedText}`}>Membro desde</span>
                  <p className={`text-sm font-semibold mt-0.5 ${titleText}`}>{memberSince}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
