import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useAudio, ACCENT_COLORS } from '../../context/AudioContext';
import { ProfileView } from '../profile/ProfileView';
import { EditProfileView } from '../profile/EditProfileView';
import { AccountSettingsView } from '../profile/AccountSettingsView';
import { AuthModal, type AuthModalMode } from '../auth/AuthModal';
import { DEFAULT_IMAGE_POSITION } from '../../services/firebase';
import { OblivionIcon } from '../common/OblivionIcon';
import { SmartThumbnail } from '../common/SmartThumbnail';
import {
  Palette,
  Volume2,
  VolumeX,
  Trash2,
  Check,
  Zap,
  Sun,
  Moon,
  Sparkles,
  User as UserIcon,
  ChevronRight,
  ChevronLeft,
  Clock,
  History,
  Play,
  AlertCircle,
  UploadCloud,
  Download,
  Upload,
  ShieldCheck,
  Info,
  KeyRound,
  Link2,
  X,
} from 'lucide-react';

interface SettingsScreenProps {
  isActive?: boolean;
}

type SettingsSection =
  | 'main'
  | 'content'
  | 'history'
  | 'appearance'
  | 'audio'
  | 'storage'
  | 'privacy'
  | 'about';

type ProfileScreen = 'none' | 'view' | 'edit' | 'account-settings';

const QUICK_TOPICS = [
  'Música',
  'Jogos',
  'Podcast',
  'Rock',
  'Lo-fi',
  'Eletrônica',
  'Tecnologia',
  'Ao vivo',
];

const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function measureLocalStorage() {
  let cacheBytes = 0;
  let libraryBytes = 0;
  let prefsBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('oblivion_')) continue;
      const val = localStorage.getItem(key) || '';
      const bytes = (key.length + val.length) * 2;
      if (
        key.startsWith('oblivion_home_cache_') ||
        key === 'oblivion_home_overview_cache_v1' ||
        key === 'oblivion_recommended_latest_v1'
      ) {
        cacheBytes += bytes;
      } else if (
        key === 'oblivion_settings_v2' ||
        key === 'oblivion_followed_channels_v2' ||
        key === 'oblivion_last_track_v2' ||
        key === 'oblivion_channel_counts_v1'
      ) {
        prefsBytes += bytes;
      } else {
        libraryBytes += bytes;
      }
    }
  } catch {
    // ignore storage access errors
  }
  return {
    cacheBytes,
    libraryBytes,
    prefsBytes,
    totalBytes: cacheBytes + libraryBytes + prefsBytes,
  };
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  isLight: boolean;
  accentBgClass: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  isLight,
  accentBgClass,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`w-12 h-7 rounded-full transition-colors relative shrink-0 ${
      checked ? accentBgClass : isLight ? 'bg-slate-300' : 'bg-white/15'
    }`}
  >
    <span
      className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
        checked ? 'left-6' : 'left-1'
      }`}
    />
  </button>
);

const SettingsScreenInner: React.FC<SettingsScreenProps> = () => {
  const {
    firebaseUser,
    authReady,
    userProfile,
    loginGoogle,
    authError,
    clearAuthError,
    needsGoogleUsername,
    isProfileScreenOpen,
    setIsProfileScreenOpen,
    themeSettings,
    updateThemeSettings,
    currentAccent,
    history,
    clearHistory,
    playTrack,
    favorites,
    playlists,
    followedChannels,
    toggleFollowChannel,
    openChannelModal,
    volume,
    isMuted,
    setVolume,
    toggleMute,
    playbackRate,
    setPlaybackRate,
    recentSearches,
    clearRecentSearches,
    hasPassword,
    hasGoogle,
  } = useAudio();

  const [activeSection, setActiveSection] = useState<SettingsSection>('main');
  const [profileScreen, setProfileScreen] = useState<ProfileScreen>('none');
  const [accountInitialSubView, setAccountInitialSubView] = useState<'menu' | 'layout' | 'password'>('menu');
  const [profileBackTarget, setProfileBackTarget] = useState<'main' | 'privacy' | 'view'>('main');
  const [signingIn, setSigningIn] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode | null>(null);

  // Content preferences local draft
  const [topicDraft, setTopicDraft] = useState(themeSettings.contentTopic || '');
  const [prefsSavedFeedback, setPrefsSavedFeedback] = useState(false);

  // Storage & backup feedback
  const [storageInfo, setStorageInfo] = useState(() => measureLocalStorage());
  const [cacheCleared, setCacheCleared] = useState(false);
  const [searchesCleared, setSearchesCleared] = useState(false);
  const [historyCleared, setHistoryCleared] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Keep draft synced when opening content preferences
  useEffect(() => {
    if (activeSection === 'content') {
      setTopicDraft(themeSettings.contentTopic || '');
    } else if (activeSection === 'storage') {
      setStorageInfo(measureLocalStorage());
      setBackupFeedback(null);
    }
  }, [activeSection, themeSettings.contentTopic]);

  // Sync back if BottomNav closed profile screen externally
  useEffect(() => {
    if (!isProfileScreenOpen && profileScreen !== 'none') {
      setProfileScreen('none');
      setAccountInitialSubView('menu');
    }
  }, [isProfileScreenOpen, profileScreen]);

  // If user signs out while viewing profile, return to main settings
  useEffect(() => {
    if (!firebaseUser && profileScreen !== 'none') {
      setProfileScreen('none');
      setAccountInitialSubView('menu');
      setIsProfileScreenOpen(false);
    }
  }, [firebaseUser, profileScreen, setIsProfileScreenOpen]);

  const deduplicatedHistory = useMemo(() => {
    const seen = new Set<string>();
    return history.filter((item) => {
      if (!item?.track?.id || seen.has(item.track.id)) return false;
      seen.add(item.track.id);
      return true;
    });
  }, [history]);

  const openProfile = useCallback(
    (
      mode: Exclude<ProfileScreen, 'none'>,
      opts?: { subView?: 'menu' | 'layout' | 'password'; returnTo?: 'main' | 'privacy' | 'view' }
    ) => {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      setAccountInitialSubView(opts?.subView || 'menu');
      setProfileBackTarget(opts?.returnTo || 'main');
      setProfileScreen(mode);
      setIsProfileScreenOpen(true);
    },
    [setIsProfileScreenOpen]
  );

  const closeProfile = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    const target = profileBackTarget;
    setProfileScreen('none');
    setAccountInitialSubView('menu');
    setProfileBackTarget('main');
    setIsProfileScreenOpen(false);
    if (target === 'privacy') {
      setActiveSection('privacy');
    } else {
      setActiveSection('main');
    }
  }, [profileBackTarget, setIsProfileScreenOpen]);

  const handleGoogleLogin = async () => {
    clearAuthError();
    setSigningIn(true);
    try {
      await loginGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const handleSaveTopic = (e: React.FormEvent) => {
    e.preventDefault();
    updateThemeSettings({ contentTopic: topicDraft.trim().slice(0, 80) });
    setPrefsSavedFeedback(true);
    window.setTimeout(() => setPrefsSavedFeedback(false), 2000);
  };

  const handleClearCache = () => {
    try {
      Object.keys(localStorage).forEach((key) => {
        if (
          key.startsWith('oblivion_home_cache_') ||
          key === 'oblivion_home_overview_cache_v1' ||
          key === 'oblivion_recommended_latest_v1'
        ) {
          localStorage.removeItem(key);
        }
      });
      setStorageInfo(measureLocalStorage());
      setCacheCleared(true);
      window.setTimeout(() => setCacheCleared(false), 2500);
    } catch {
      // ignore storage errors
    }
  };

  const handleClearSearches = () => {
    clearRecentSearches();
    try {
      localStorage.removeItem('oblivion_recent_searches_v2');
    } catch {
      // ignore
    }
    setStorageInfo(measureLocalStorage());
    setSearchesCleared(true);
    window.setTimeout(() => setSearchesCleared(false), 2500);
  };

  const handleClearHistory = () => {
    clearHistory();
    setStorageInfo(measureLocalStorage());
    setHistoryCleared(true);
    window.setTimeout(() => setHistoryCleared(false), 2500);
  };

  const handleExportBackup = () => {
    try {
      const payload = {
        app: 'oblivion',
        version: 2,
        exportedAt: new Date().toISOString(),
        settings: themeSettings,
        followedChannels,
        favorites,
        playlists,
        history: deduplicatedHistory,
        recentSearches,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `oblivion-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupFeedback({ type: 'ok', text: 'Backup exportado com sucesso.' });
    } catch {
      setBackupFeedback({ type: 'err', text: 'Não foi possível exportar o backup.' });
    }
  };

  const handleImportBackup = async (file: File | undefined) => {
    if (!file) return;
    setBackupFeedback(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || parsed.app !== 'oblivion') {
        throw new Error('Arquivo inválido. Selecione um backup JSON exportado pelo Oblivion.');
      }
      const uid = firebaseUser?.uid || 'guest';
      if (parsed.settings && typeof parsed.settings === 'object') {
        localStorage.setItem('oblivion_settings_v2', JSON.stringify(parsed.settings));
      }
      if (Array.isArray(parsed.followedChannels)) {
        localStorage.setItem('oblivion_followed_channels_v2', JSON.stringify(parsed.followedChannels));
      }
      if (Array.isArray(parsed.favorites)) {
        localStorage.setItem(`oblivion_favorites_${uid}`, JSON.stringify(parsed.favorites));
      }
      if (Array.isArray(parsed.playlists)) {
        localStorage.setItem(`oblivion_playlists_${uid}`, JSON.stringify(parsed.playlists));
      }
      if (Array.isArray(parsed.history)) {
        localStorage.setItem(`oblivion_history_${uid}`, JSON.stringify(parsed.history));
      }
      if (Array.isArray(parsed.recentSearches)) {
        localStorage.setItem(`oblivion_recent_searches_${uid}`, JSON.stringify(parsed.recentSearches));
      }
      setStorageInfo(measureLocalStorage());
      setBackupFeedback({ type: 'ok', text: 'Backup restaurado. Recarregando aplicativo...' });
      window.setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setBackupFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao importar backup.',
      });
    }
  };

  // Dedicated full-screen profile views (Back always returns strictly to the previous screen)
  if (profileScreen === 'view' && firebaseUser) {
    return (
      <ProfileView
        onBack={closeProfile}
        onOpenSettings={() => openProfile('account-settings', { returnTo: 'view' })}
      />
    );
  }

  if (profileScreen === 'account-settings' && firebaseUser) {
    return (
      <AccountSettingsView
        initialSubView={accountInitialSubView}
        onBack={() => {
          if (profileBackTarget === 'view') {
            openProfile('view', { returnTo: 'main' });
          } else {
            closeProfile();
          }
        }}
        onOpenPersonalData={() => openProfile('edit', { returnTo: profileBackTarget })}
        onSignedOut={closeProfile}
      />
    );
  }

  if (profileScreen === 'edit' && firebaseUser) {
    return (
      <EditProfileView
        onCancel={() => openProfile('account-settings', { returnTo: profileBackTarget })}
        onSaved={() => openProfile('account-settings', { returnTo: profileBackTarget })}
      />
    );
  }

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const dividerClass = isLight ? 'border-slate-900/10' : 'border-white/10';
  const divideClass = isLight ? 'divide-slate-900/10' : 'divide-white/10';
  const inputSurface = isLight
    ? 'bg-white/90 border-slate-900/15 text-slate-900 placeholder-slate-400'
    : 'bg-white/[0.06] border-white/12 text-white placeholder-zinc-500';
  const sectionLabelText = isLight ? 'text-slate-600' : 'text-zinc-300';

  const avatarPos = userProfile?.avatarPosition || DEFAULT_IMAGE_POSITION;
  const bannerPos = userProfile?.bannerPosition || DEFAULT_IMAGE_POSITION;
  const bannerURL = firebaseUser ? userProfile?.bannerURL || '' : '';
  const accountDisplayName = firebaseUser
    ? userProfile?.displayName?.trim() || (userProfile?.username ? `@${userProfile.username}` : 'Perfil')
    : 'Conta';

  const renderSubPageHeader = (title: string) => (
    <div className="flex items-center gap-3 pb-2">
      <button
        type="button"
        onClick={() => {
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          setActiveSection('main');
        }}
        aria-label="Voltar"
        className="w-10 h-10 rounded-full liquid-glass-btn flex items-center justify-center active:scale-95 transition-transform shrink-0"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <h1 className={`text-xl font-extrabold tracking-tight truncate ${titleText}`}>{title}</h1>
    </div>
  );

  // =========================================================================
  // INDIVIDUAL SUB-PAGES
  // =========================================================================
  if (activeSection !== 'main') {
    return (
      <div className="w-full min-h-screen pb-36 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 space-y-4 select-none settings-subpage-enter bg-transparent">
        <div className="max-w-2xl mx-auto space-y-4">
          {activeSection === 'content' && (
            <>
              {renderSubPageHeader('Preferências de Conteúdo')}

              <form onSubmit={handleSaveTopic} className="settings-glass-card rounded-[26px] p-4 space-y-3.5">
                <div className="space-y-1.5">
                  <label className={`text-xs font-bold block ${sectionLabelText}`}>
                    Categorias e assuntos de interesse
                  </label>
                  <input
                    type="text"
                    value={topicDraft}
                    onChange={(e) => setTopicDraft(e.target.value)}
                    maxLength={80}
                    placeholder="Ex: Jogos, Rock, Podcast, Lo-fi..."
                    className={`w-full px-4 py-2.5 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-white/20 ${inputSurface}`}
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TOPICS.map((topic) => {
                    const selected = topicDraft.trim().toLowerCase() === topic.toLowerCase();
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => setTopicDraft(selected ? '' : topic)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-transform active:scale-95 ${
                          selected ? 'liquid-glass-btn-active' : 'liquid-glass-btn'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  {prefsSavedFeedback && (
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1 mr-auto">
                      <Check className="w-3.5 h-3.5" />
                      Salvo
                    </span>
                  )}
                  <button
                    type="submit"
                    className="liquid-glass-btn-active px-5 py-2 rounded-full text-xs font-bold active:scale-95 transition-transform"
                  >
                    Salvar preferências
                  </button>
                </div>
              </form>

              <div className="settings-glass-card rounded-[26px] p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className={`text-sm font-bold ${titleText}`}>Filtro estrito</p>
                  <p className={`text-xs mt-0.5 ${mutedText}`}>
                    Restringe recomendações para seguir mais de perto seu tema
                  </p>
                </div>
                <ToggleSwitch
                  checked={Boolean(themeSettings.strictFilter)}
                  onChange={() => updateThemeSettings({ strictFilter: !themeSettings.strictFilter })}
                  label="Filtro estrito"
                  isLight={isLight}
                  accentBgClass={currentAccent.bgClass}
                />
              </div>

              <div className="settings-glass-card rounded-[26px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>
                    Canais seguidos
                  </span>
                  <span className={`text-xs font-mono ${mutedText}`}>{followedChannels.length}</span>
                </div>

                {followedChannels.length === 0 ? (
                  <p className={`text-xs py-2 ${mutedText}`}>
                    Você ainda não segue nenhum canal. Siga canais pela tela inicial ou pelo player para priorizá-los nas recomendações.
                  </p>
                ) : (
                  <div className={`divide-y ${divideClass}`}>
                    {followedChannels.map((ch) => (
                      <div key={ch.id || ch.name} className="py-2.5 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => openChannelModal(ch.name)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className={`text-sm font-semibold truncate ${titleText}`}>{ch.name}</p>
                          {ch.subscribers && (
                            <p className={`text-[11px] truncate ${mutedText}`}>{ch.subscribers}</p>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFollowChannel(ch)}
                          aria-label={`Deixar de seguir ${ch.name}`}
                          className="liquid-glass-btn px-3 py-1.5 rounded-full text-[11px] font-semibold text-rose-400 active:scale-95 transition-transform shrink-0"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeSection === 'history' && (
            <>
              {renderSubPageHeader('Histórico e Reprodução')}

              <div className={`settings-glass-card rounded-[26px] divide-y ${divideClass}`}>
                <div className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${titleText}`}>Reprodução automática</p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      Inicia automaticamente o próximo vídeo relacionado ao terminar
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={themeSettings.autoPlayNext !== false}
                    onChange={() =>
                      updateThemeSettings({ autoPlayNext: themeSettings.autoPlayNext === false })
                    }
                    label="Reprodução automática"
                    isLight={isLight}
                    accentBgClass={currentAccent.bgClass}
                  />
                </div>

                <div className="p-4 space-y-2.5">
                  <p className={`text-sm font-bold ${titleText}`}>Modo padrão</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'video' as const, label: 'Vídeo' },
                      { id: 'audio' as const, label: 'Áudio' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateThemeSettings({ defaultMode: opt.id })}
                        className={`py-2.5 rounded-full text-xs font-bold transition-all active:scale-95 ${
                          (themeSettings.defaultMode || 'video') === opt.id
                            ? 'liquid-glass-btn-active'
                            : 'liquid-glass-btn'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 space-y-2.5">
                  <p className={`text-sm font-bold ${titleText}`}>Velocidade de reprodução</p>
                  <div className="grid grid-cols-5 gap-1.5">
                    {PLAYBACK_SPEEDS.map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setPlaybackRate(rate)}
                        className={`py-2 rounded-full text-xs font-mono font-bold transition-all active:scale-95 ${
                          playbackRate === rate ? 'liquid-glass-btn-active' : 'liquid-glass-btn'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="settings-glass-card rounded-[26px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>
                      Histórico recente
                    </span>
                    <span className={`text-xs font-mono ${mutedText}`}>{deduplicatedHistory.length}</span>
                  </div>
                  {deduplicatedHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className="text-xs font-bold text-rose-400 px-2.5 py-1 rounded-full hover:bg-rose-500/10 active:scale-95 transition-transform"
                    >
                      {historyCleared ? 'Limpo' : 'Limpar'}
                    </button>
                  )}
                </div>

                {deduplicatedHistory.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <Clock className={`w-7 h-7 mx-auto ${mutedText}`} />
                    <p className={`text-xs font-semibold ${mutedText}`}>Nenhum vídeo no histórico</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {deduplicatedHistory.map((item) => (
                      <button
                        key={item.track.id}
                        type="button"
                        onClick={() =>
                          playTrack(
                            item.track,
                            deduplicatedHistory.map((h) => h.track)
                          )
                        }
                        className={`w-full flex items-center gap-3 p-2 rounded-2xl border text-left transition-colors ${
                          isLight
                            ? 'bg-slate-900/[0.03] border-slate-900/10 hover:bg-slate-900/[0.06]'
                            : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                        }`}
                      >
                        <div className="relative w-16 aspect-video rounded-xl overflow-hidden shrink-0">
                          <SmartThumbnail
                            src={item.track.thumbnail}
                            highResSrc={item.track.highResThumbnail}
                            videoId={item.track.id}
                            alt={item.track.title}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                            <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-bold truncate ${titleText}`}>{item.track.title}</p>
                          <p className={`text-[11px] truncate ${mutedText}`}>{item.track.artist}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {activeSection === 'appearance' && (
            <>
              {renderSubPageHeader('Aparência')}

              <div className="settings-glass-card rounded-[26px] p-4 space-y-4">
                <div className="space-y-2">
                  <p className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>Tema</p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => updateThemeSettings({ mode: 'amoled_black' })}
                      className={`p-3 rounded-2xl text-left transition-all active:scale-[0.98] ${
                        themeSettings.mode === 'amoled_black' || themeSettings.mode === 'dark'
                          ? 'liquid-glass-btn-active'
                          : 'liquid-glass-btn'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <Moon className="w-3.5 h-3.5 shrink-0" />
                        {(themeSettings.mode === 'amoled_black' || themeSettings.mode === 'dark') && (
                          <Check className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />
                        )}
                      </div>
                      <p className="text-xs font-bold mt-2">AMOLED</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateThemeSettings({ mode: 'amoled' })}
                      className={`p-3 rounded-2xl text-left transition-all active:scale-[0.98] ${
                        themeSettings.mode === 'amoled' ? 'liquid-glass-btn-active' : 'liquid-glass-btn'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        {themeSettings.mode === 'amoled' && (
                          <Check className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />
                        )}
                      </div>
                      <p className="text-xs font-bold mt-2">AMOLED Pro</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateThemeSettings({ mode: 'light' })}
                      className={`p-3 rounded-2xl text-left transition-all active:scale-[0.98] ${
                        themeSettings.mode === 'light' ? 'liquid-glass-btn-active' : 'liquid-glass-btn'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <Sun className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                        {themeSettings.mode === 'light' && (
                          <Check className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />
                        )}
                      </div>
                      <p className="text-xs font-bold mt-2">Branco</p>
                    </button>
                  </div>
                </div>

                <div className={`space-y-2 pt-3 border-t ${dividerClass}`}>
                  <p className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>
                    Cor de destaque
                  </p>
                  <div className="grid grid-cols-6 gap-2">
                    {ACCENT_COLORS.map((color) => {
                      const isSelected = themeSettings.accentColorId === color.id;
                      return (
                        <button
                          key={color.id}
                          type="button"
                          onClick={() => updateThemeSettings({ accentColorId: color.id })}
                          className={`h-10 rounded-2xl ${color.bgClass} flex items-center justify-center transition-transform active:scale-90 ${
                            isSelected
                              ? isLight
                                ? 'ring-2 ring-slate-900 scale-105 shadow-lg'
                                : 'ring-2 ring-white scale-105 shadow-lg'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                          title={color.name}
                          aria-label={color.name}
                        >
                          {isSelected && <Check className="w-4 h-4 text-white drop-shadow" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={`space-y-2 pt-3 border-t ${dividerClass}`}>
                  <label className={`text-xs font-semibold flex items-center gap-1.5 ${mutedText}`}>
                    <Zap className="w-3.5 h-3.5 text-amber-500" /> Animações
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'normal', label: 'Suave' },
                      { id: 'snappy', label: 'Rápida' },
                      { id: 'reduced', label: 'Reduzida' },
                    ].map((anim) => (
                      <button
                        key={anim.id}
                        type="button"
                        onClick={() => updateThemeSettings({ animationSpeed: anim.id as any })}
                        className={`py-2.5 px-2 rounded-full text-xs font-bold transition-all active:scale-95 ${
                          themeSettings.animationSpeed === anim.id
                            ? 'liquid-glass-btn-active'
                            : 'liquid-glass-btn'
                        }`}
                      >
                        {anim.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="settings-glass-card rounded-[26px] p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className={`text-sm font-bold ${titleText}`}>Visualizador de áudio</p>
                  <p className={`text-xs mt-0.5 ${mutedText}`}>
                    Exibe barras animadas sincronizadas durante a reprodução
                  </p>
                </div>
                <ToggleSwitch
                  checked={Boolean(themeSettings.visualizerEnabled)}
                  onChange={() =>
                    updateThemeSettings({ visualizerEnabled: !themeSettings.visualizerEnabled })
                  }
                  label="Visualizador de áudio"
                  isLight={isLight}
                  accentBgClass={currentAccent.bgClass}
                />
              </div>
            </>
          )}

          {activeSection === 'audio' && (
            <>
              {renderSubPageHeader('Áudio')}

              <div className={`settings-glass-card rounded-[26px] divide-y ${divideClass}`}>
                <div className="p-4 space-y-3">
                  <p className={`text-sm font-bold ${titleText}`}>Qualidade sonora</p>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'standard', label: 'Padrão' },
                      { id: 'high', label: 'Alta' },
                      { id: 'saver', label: 'Economia' },
                    ].map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => updateThemeSettings({ audioQuality: q.id as any })}
                        className={`py-2.5 px-2 rounded-full text-xs font-bold transition-all whitespace-nowrap active:scale-95 ${
                          themeSettings.audioQuality === q.id
                            ? 'liquid-glass-btn-active'
                            : 'liquid-glass-btn'
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className={`text-sm font-bold ${titleText}`}>Volume do player</span>
                    <span className={`text-xs font-mono ${mutedText}`}>
                      {isMuted ? 'Silenciado' : `${Math.round(volume)}%`}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Ativar som' : 'Silenciar'}
                      className="liquid-glass-btn w-10 h-10 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4 text-rose-400" />
                      ) : (
                        <Volume2 className={`w-4 h-4 ${currentAccent.textClass}`} />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      aria-label="Volume"
                      className="starplay-seek flex-1"
                    />
                  </div>
                </div>

                <div className="p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${titleText}`}>Feedback tátil</p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      Resposta sutil em toques nos controles compatíveis
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={themeSettings.hapticFeedback !== false}
                    onChange={() =>
                      updateThemeSettings({ hapticFeedback: themeSettings.hapticFeedback === false })
                    }
                    label="Feedback tátil"
                    isLight={isLight}
                    accentBgClass={currentAccent.bgClass}
                  />
                </div>
              </div>
            </>
          )}

          {activeSection === 'storage' && (
            <>
              {renderSubPageHeader('Armazenamento e Backup')}

              <div className="settings-glass-card rounded-[26px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>
                    Uso local no dispositivo
                  </span>
                  <span className={`text-sm font-mono font-bold ${titleText}`}>
                    {formatBytes(storageInfo.totalBytes)}
                  </span>
                </div>

                <div className={`divide-y ${divideClass} text-xs`}>
                  <div className="py-2 flex items-center justify-between">
                    <span className={mutedText}>Biblioteca, favoritos e histórico</span>
                    <span className={`font-mono ${titleText}`}>{formatBytes(storageInfo.libraryBytes)}</span>
                  </div>
                  <div className="py-2 flex items-center justify-between">
                    <span className={mutedText}>Cache de recomendações</span>
                    <span className={`font-mono ${titleText}`}>{formatBytes(storageInfo.cacheBytes)}</span>
                  </div>
                  <div className="py-2 flex items-center justify-between">
                    <span className={mutedText}>Preferências e canais</span>
                    <span className={`font-mono ${titleText}`}>{formatBytes(storageInfo.prefsBytes)}</span>
                  </div>
                </div>
              </div>

              <div className={`settings-glass-card rounded-[26px] divide-y ${divideClass}`}>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${titleText}`}>Cache de recomendações</p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      Remove listas temporárias da tela inicial
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="liquid-glass-btn min-h-[38px] px-4 rounded-full text-rose-400 text-xs font-bold shrink-0 active:scale-95 transition-transform"
                  >
                    {cacheCleared ? 'Limpo' : 'Limpar'}
                  </button>
                </div>

                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${titleText}`}>Buscas recentes</p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      {recentSearches.length} {recentSearches.length === 1 ? 'termo salvo' : 'termos salvos'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearSearches}
                    className="liquid-glass-btn min-h-[38px] px-4 rounded-full text-rose-400 text-xs font-bold shrink-0 active:scale-95 transition-transform"
                  >
                    {searchesCleared ? 'Limpo' : 'Limpar'}
                  </button>
                </div>
              </div>

              <div className="settings-glass-card rounded-[26px] p-4 space-y-3">
                <div>
                  <p className={`text-sm font-bold ${titleText}`}>Backup local dos dados</p>
                  <p className={`text-xs mt-0.5 ${mutedText}`}>
                    Exporte ou restaure favoritos, playlists, histórico e preferências em arquivo JSON.
                  </p>
                </div>

                {backupFeedback && (
                  <div
                    className={`flex items-center gap-2 text-xs rounded-xl px-3 py-2 border ${
                      backupFeedback.type === 'ok'
                        ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                        : 'text-rose-400 bg-rose-500/10 border-rose-500/20'
                    }`}
                  >
                    {backupFeedback.type === 'ok' ? (
                      <Check className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{backupFeedback.text}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="liquid-glass-btn-active min-h-[42px] px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="liquid-glass-btn min-h-[42px] px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Importar</span>
                  </button>
                </div>

                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    void handleImportBackup(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </>
          )}

          {activeSection === 'privacy' && (
            <>
              {renderSubPageHeader('Privacidade e Segurança')}

              <div className="settings-glass-card rounded-[26px] p-4 space-y-2">
                <p className={`text-sm font-bold ${titleText}`}>
                  {firebaseUser ? 'Sincronização privada ativa' : 'Armazenamento local'}
                </p>
                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  {firebaseUser
                    ? 'Seu perfil, favoritos, playlists, histórico e preferências ficam isolados exclusivamente na sua conta.'
                    : 'Sem uma conta conectada, seus favoritos, playlists, histórico e preferências ficam salvos apenas neste dispositivo.'}
                </p>
              </div>

              {firebaseUser && (
                <div className={`settings-glass-card rounded-[26px] divide-y ${divideClass}`}>
                  <button
                    type="button"
                    onClick={() =>
                      openProfile('account-settings', { subView: 'password', returnTo: 'privacy' })
                    }
                    className="w-full p-4 flex items-center justify-between gap-3 text-left settings-glass-row rounded-t-[26px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <KeyRound className="w-5 h-5 text-indigo-400 shrink-0" />
                      <div className="min-w-0">
                        <p className={`text-sm font-bold truncate ${titleText}`}>
                          {hasPassword ? 'Trocar senha' : 'Criar senha'}
                        </p>
                        <p className={`text-xs truncate ${mutedText}`}>
                          Gerencie o acesso por @usuário e senha
                        </p>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openProfile('account-settings', { subView: 'menu', returnTo: 'privacy' })
                    }
                    className="w-full p-4 flex items-center justify-between gap-3 text-left settings-glass-row rounded-b-[26px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Link2 className="w-5 h-5 text-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <p className={`text-sm font-bold truncate ${titleText}`}>
                          {hasGoogle ? 'Conta Google vinculada' : 'Vincular com Google'}
                        </p>
                        <p className={`text-xs truncate ${mutedText}`}>
                          Métodos de login conectados à sua conta
                        </p>
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
                  </button>
                </div>
              )}

              <div className={`settings-glass-card rounded-[26px] divide-y ${divideClass}`}>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${titleText}`}>Limpar histórico</p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      {deduplicatedHistory.length} itens salvos
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="liquid-glass-btn min-h-[38px] px-4 rounded-full text-rose-400 text-xs font-bold shrink-0 active:scale-95 transition-transform"
                  >
                    {historyCleared ? 'Limpo' : 'Limpar'}
                  </button>
                </div>

                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${titleText}`}>Limpar buscas recentes</p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      {recentSearches.length} termos salvos
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearSearches}
                    className="liquid-glass-btn min-h-[38px] px-4 rounded-full text-rose-400 text-xs font-bold shrink-0 active:scale-95 transition-transform"
                  >
                    {searchesCleared ? 'Limpo' : 'Limpar'}
                  </button>
                </div>

                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-sm font-bold ${titleText}`}>Limpar cache</p>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      {formatBytes(storageInfo.cacheBytes)} em cache temporário
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="liquid-glass-btn min-h-[38px] px-4 rounded-full text-rose-400 text-xs font-bold shrink-0 flex items-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{cacheCleared ? 'Limpo' : 'Limpar'}</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {activeSection === 'about' && (
            <>
              {renderSubPageHeader('Sobre e Legal')}

              <div className="settings-glass-card rounded-[26px] p-6 flex flex-col items-center text-center gap-2.5">
                <OblivionIcon size={48} />
                <div>
                  <h2 className={`text-lg font-black tracking-wider uppercase ${titleText}`}>
                    Oblivion
                  </h2>
                  <p className={`text-xs font-mono ${mutedText}`}>Versão 3.0.0</p>
                </div>
                <p className={`text-xs leading-relaxed max-w-sm ${mutedText}`}>
                  Ouça músicas, assista a vídeos e organize suas playlists do seu jeito.
                </p>
              </div>

              <div className={`settings-glass-card rounded-[26px] divide-y ${divideClass}`}>
                <div className="p-4 space-y-1">
                  <p className={`text-sm font-bold ${titleText}`}>Privacidade</p>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    Seus dados de perfil, playlists, favoritos e histórico são privados e protegidos por conta individual. Quando desconectado, tudo permanece armazenado localmente no seu dispositivo.
                  </p>
                </div>
                <div className="p-4 space-y-1">
                  <p className={`text-sm font-bold ${titleText}`}>Termos de uso</p>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>
                    A reprodução de mídia é feita diretamente pelos serviços oficiais de streaming integrados ao player. O Oblivion não armazena nem redistribui vídeos de terceiros.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN SETTINGS MENU (Banner Hero + Integrated Profile + Compact Liquid Glass List)
  // =========================================================================
  const menuItems: {
    id: string;
    title: string;
    description: string;
    icon: React.ReactNode;
    onClick: () => void;
  }[] = [
    {
      id: 'content',
      title: 'Preferências de Conteúdo',
      description: themeSettings.contentTopic?.trim()
        ? `Tema ativo: ${themeSettings.contentTopic.trim()}`
        : 'Defina seus interesses e filtros',
      icon: <Play className="w-[21px] h-[21px] text-sky-400" strokeWidth={1.9} />,
      onClick: () => {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        setActiveSection('content');
      },
    },
    {
      id: 'history',
      title: 'Histórico e Reprodução',
      description: 'Gerencie seu histórico e reprodução',
      icon: <History className="w-[21px] h-[21px] text-purple-400" strokeWidth={1.9} />,
      onClick: () => {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        setActiveSection('history');
      },
    },
    {
      id: 'appearance',
      title: 'Aparência',
      description: 'Temas, cores e animações',
      icon: <Palette className="w-[21px] h-[21px] text-rose-400" strokeWidth={1.9} />,
      onClick: () => {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        setActiveSection('appearance');
      },
    },
    {
      id: 'audio',
      title: 'Áudio',
      description: 'Qualidade sonora e volume',
      icon: <Volume2 className="w-[21px] h-[21px] text-blue-400" strokeWidth={1.9} />,
      onClick: () => {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        setActiveSection('audio');
      },
    },
    {
      id: 'storage',
      title: 'Armazenamento e Backup',
      description: 'Cache, uso local e backup dos dados',
      icon: <UploadCloud className="w-[21px] h-[21px] text-emerald-400" strokeWidth={1.9} />,
      onClick: () => {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        setActiveSection('storage');
      },
    },
    {
      id: 'privacy',
      title: 'Privacidade e Segurança',
      description: 'Dados locais, histórico e segurança',
      icon: <ShieldCheck className="w-[21px] h-[21px] text-indigo-400" strokeWidth={1.9} />,
      onClick: () => {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        setActiveSection('privacy');
      },
    },
    {
      id: 'account',
      title: 'Conta',
      description: firebaseUser ? 'Perfil, capa, senha e login' : 'Entre ou crie uma conta',
      icon: <UserIcon className="w-[21px] h-[21px] text-cyan-400" strokeWidth={1.9} />,
      onClick: () => {
        if (firebaseUser) {
          openProfile('account-settings', { returnTo: 'main' });
        } else {
          clearAuthError();
          setAuthModalMode('login');
        }
      },
    },
    {
      id: 'about',
      title: 'Sobre e Legal',
      description: 'Versão, privacidade e termos',
      icon: <Info className="w-[21px] h-[21px] text-amber-400" strokeWidth={1.9} />,
      onClick: () => {
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        setActiveSection('about');
      },
    },
  ];

  return (
    <div className="relative w-full pb-36 select-none overflow-x-clip">
      {/* Dynamic User Banner Hero (fixed at top while cards scroll smoothly over it) */}
      <div className="fixed top-0 left-0 right-0 h-[270px] sm:h-[300px] pointer-events-none overflow-hidden settings-banner-media z-0">
        {bannerURL ? (
          <>
            <img
              src={bannerURL}
              alt=""
              className="w-full h-full object-cover"
              style={{
                objectPosition: `${bannerPos.x}% ${bannerPos.y}%`,
                transform: `scale(${bannerPos.zoom || 1})`,
                transformOrigin: `${bannerPos.x}% ${bannerPos.y}%`,
              }}
            />
            <div
              className={`absolute inset-0 ${
                isLight
                  ? 'bg-gradient-to-b from-white/55 via-white/25 to-[#f4f6fa]/95'
                  : 'bg-gradient-to-b from-black/48 via-black/18 to-black/92'
              }`}
            />
          </>
        ) : (
          <div
            className={`w-full h-full ${
              isLight
                ? 'bg-gradient-to-b from-slate-200/75 via-slate-100/35 to-transparent'
                : 'bg-gradient-to-b from-white/[0.06] via-white/[0.02] to-transparent'
            }`}
          />
        )}
      </div>

      {/* Main Content Container */}
      <div className="relative z-10 w-full max-w-2xl mx-auto pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 space-y-4">
        {/* Header Title floating cleanly over banner */}
        <div className="min-h-[44px] flex items-center justify-between pt-2 pb-1">
          <h1
            className={`text-[28px] sm:text-3xl font-extrabold tracking-tight leading-none ${titleText} ${
              bannerURL && !isLight ? 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)]' : ''
            }`}
          >
            Configurações
          </h1>
        </div>

        {/* Integrated Liquid Glass Profile Card */}
        <div className="pt-2">
          {firebaseUser ? (
            <button
              type="button"
              onClick={() => openProfile('view', { returnTo: 'main' })}
              className="w-full settings-profile-card settings-glass-row rounded-[28px] px-4 py-3.5 flex items-center justify-between gap-3.5 text-left"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-12 h-12 rounded-full overflow-hidden shrink-0 border flex items-center justify-center ${
                    isLight ? 'bg-slate-200 border-slate-900/10' : 'bg-white/10 border-white/20'
                  }`}
                >
                  {userProfile?.photoURL ? (
                    <img
                      src={userProfile.photoURL}
                      alt={accountDisplayName}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                      style={{
                        objectPosition: `${avatarPos.x}% ${avatarPos.y}%`,
                        transform: `scale(${avatarPos.zoom || 1})`,
                        transformOrigin: `${avatarPos.x}% ${avatarPos.y}%`,
                      }}
                    />
                  ) : (
                    <UserIcon className={`w-6 h-6 ${mutedText}`} />
                  )}
                </div>
                <div className="min-w-0">
                  <p className={`text-[15px] font-bold truncate leading-tight ${titleText}`}>
                    {accountDisplayName}
                  </p>
                  {userProfile?.username ? (
                    <p className={`text-xs truncate mt-0.5 ${mutedText}`}>@{userProfile.username}</p>
                  ) : (
                    <p className={`text-xs truncate mt-0.5 ${mutedText}`}>Ver perfil e capa</p>
                  )}
                </div>
              </div>
              <ChevronRight className={`w-5 h-5 shrink-0 ${mutedText}`} />
            </button>
          ) : (
            <div className="settings-profile-card rounded-[28px] p-4 space-y-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-full shrink-0 border flex items-center justify-center ${
                    isLight ? 'bg-slate-200 border-slate-900/10' : 'bg-white/10 border-white/15'
                  }`}
                >
                  <UserIcon className={`w-5 h-5 ${mutedText}`} />
                </div>
                <div className="min-w-0">
                  <p className={`text-[15px] font-bold truncate ${titleText}`}>{accountDisplayName}</p>
                  <p className={`text-xs truncate ${mutedText}`}>Entre para sincronizar perfil e capa</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearAuthError();
                    setAuthModalMode('login');
                  }}
                  disabled={!authReady || signingIn}
                  className="liquid-glass-btn min-h-[40px] px-3 rounded-full text-xs font-bold transition-transform active:scale-95 disabled:opacity-50 whitespace-nowrap"
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={!authReady || signingIn}
                  className="liquid-glass-btn-active min-h-[40px] px-3 rounded-full text-xs font-bold transition-transform active:scale-95 disabled:opacity-50 whitespace-nowrap"
                >
                  {signingIn ? 'Entrando...' : 'Entrar com Google'}
                </button>
              </div>
            </div>
          )}

          {authError && (
            <div className="mt-2.5 flex items-start gap-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-2xl px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed flex-1">{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                aria-label="Fechar aviso"
                className="p-0.5 opacity-80 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Compact Continuous Category Stack (Liquid Glass Pills) */}
        <div className="space-y-2.5 pt-1">
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="w-full settings-glass-card settings-glass-row rounded-[26px] px-4 py-3.5 flex items-center justify-between gap-3.5 text-left"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-7 h-7 flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div className="min-w-0">
                  <p className={`text-[15px] font-bold truncate leading-tight ${titleText}`}>
                    {item.title}
                  </p>
                  <p className={`text-xs truncate mt-0.5 ${mutedText}`}>{item.description}</p>
                </div>
              </div>
              <ChevronRight className={`w-5 h-5 shrink-0 ${mutedText}`} />
            </button>
          ))}
        </div>
      </div>

      {/* MODAL: LOGIN / CRIAR CONTA / ESCOLHER @USUÁRIO DO GOOGLE */}
      <AuthModal
        isOpen={authModalMode !== null || Boolean(firebaseUser && needsGoogleUsername)}
        initialMode={firebaseUser && needsGoogleUsername ? 'google-username' : authModalMode || 'login'}
        onClose={() => setAuthModalMode(null)}
      />
    </div>
  );
};

export const SettingsScreen = React.memo(SettingsScreenInner);
