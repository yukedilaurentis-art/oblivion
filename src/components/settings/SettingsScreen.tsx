import React, { useState, useEffect, useMemo } from 'react';
import { useAudio, ACCENT_COLORS } from '../../context/AudioContext';
import { ProfileView } from '../profile/ProfileView';
import { EditProfileView } from '../profile/EditProfileView';
import { AccountSettingsView } from '../profile/AccountSettingsView';
import { AuthModal, type AuthModalMode } from '../auth/AuthModal';
import { DEFAULT_IMAGE_POSITION } from '../../services/firebase';
import { OblivionIcon } from '../common/OblivionIcon';
import { FixedScreenHeader } from '../navigation/FixedScreenHeader';
import { SmartThumbnail } from '../common/SmartThumbnail';
import {
  Palette,
  Volume2,
  Trash2,
  Check,
  Zap,
  Sun,
  Moon,
  Sparkles,
  User as UserIcon,
  ChevronRight,
  Clock,
  SlidersHorizontal,
  Play,
  X,
  AlertCircle,
} from 'lucide-react';

interface SettingsScreenProps {
  isActive?: boolean;
}

const SettingsScreenInner: React.FC<SettingsScreenProps> = ({ isActive = true }) => {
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
  } = useAudio();

  const [profileScreen, setProfileScreen] = useState<'none' | 'view' | 'edit' | 'account-settings'>('none');
  const [signingIn, setSigningIn] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showPrefsModal, setShowPrefsModal] = useState(false);
  const [topicDraft, setTopicDraft] = useState(themeSettings.contentTopic || '');
  const [autoPlayDraft, setAutoPlayDraft] = useState(themeSettings.autoPlayNext !== false);
  const [strictDraft, setStrictDraft] = useState(Boolean(themeSettings.strictFilter));
  const [cacheCleared, setCacheCleared] = useState(false);

  // Sync back if BottomNav closed profile screen externally
  useEffect(() => {
    if (!isProfileScreenOpen && profileScreen !== 'none') {
      setProfileScreen('none');
    }
  }, [isProfileScreenOpen, profileScreen]);

  // If user signs out while viewing profile, return to settings
  useEffect(() => {
    if (!firebaseUser && profileScreen !== 'none') {
      setProfileScreen('none');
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

  const openProfile = (mode: 'view' | 'edit' | 'account-settings') => {
    setProfileScreen(mode);
    setIsProfileScreenOpen(true);
  };

  const closeProfile = () => {
    setProfileScreen('none');
    setIsProfileScreenOpen(false);
  };

  const handleGoogleLogin = async () => {
    clearAuthError();
    setSigningIn(true);
    try {
      await loginGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const openPrefsModal = () => {
    setTopicDraft(themeSettings.contentTopic || '');
    setAutoPlayDraft(themeSettings.autoPlayNext !== false);
    setStrictDraft(Boolean(themeSettings.strictFilter));
    setShowPrefsModal(true);
  };

  const savePrefsModal = (e: React.FormEvent) => {
    e.preventDefault();
    updateThemeSettings({
      contentTopic: topicDraft.trim().slice(0, 80),
      autoPlayNext: autoPlayDraft,
      strictFilter: strictDraft,
    });
    setShowPrefsModal(false);
  };

  const handleClearCache = () => {
    try {
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith('oblivion_home_cache_') || key === 'oblivion_home_overview_cache_v1') {
          localStorage.removeItem(key);
        }
      });
      localStorage.removeItem('oblivion_recent_searches_v2');
      setCacheCleared(true);
      window.setTimeout(() => setCacheCleared(false), 2500);
    } catch {
      // ignore storage errors
    }
  };

  // Separate full-screen profile views (placed after all hooks)
  if (profileScreen === 'view' && firebaseUser) {
    return (
      <ProfileView
        onBack={closeProfile}
        onOpenSettings={() => openProfile('account-settings')}
      />
    );
  }

  if (profileScreen === 'account-settings' && firebaseUser) {
    return (
      <AccountSettingsView
        onBack={() => openProfile('view')}
        onOpenPersonalData={() => openProfile('edit')}
        onSignedOut={closeProfile}
      />
    );
  }

  if (profileScreen === 'edit' && firebaseUser) {
    return (
      <EditProfileView
        onCancel={() => openProfile('account-settings')}
        onSaved={() => openProfile('view')}
      />
    );
  }

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const sectionHeaderText = isLight ? 'text-slate-700' : 'text-zinc-200';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const modalSurface = isLight
    ? 'bg-white/95 border-slate-900/10 text-slate-900 backdrop-blur-2xl'
    : 'bg-zinc-950/95 border-white/15 text-white backdrop-blur-2xl';
  const inputSurface = isLight
    ? 'bg-white border-slate-900/15 text-slate-900 placeholder-slate-400'
    : 'bg-white/5 border-white/15 text-white placeholder-zinc-500';
  const dividerClass = isLight ? 'border-slate-900/10' : 'border-white/10';

  const avatarPos = userProfile?.avatarPosition || DEFAULT_IMAGE_POSITION;
  const accountDisplayName = firebaseUser
    ? userProfile?.displayName?.trim() || (userProfile?.username ? `@${userProfile.username}` : 'Perfil')
    : 'Conta';

  return (
    <div className="w-full pb-36 pt-[calc(5.25rem+env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 space-y-5 select-none">
      <FixedScreenHeader title="Configurações" isLight={isLight} isActive={isActive} />

      {/* COMPACT ACCOUNT CARD */}
      <div className="p-4 rounded-3xl glass-panel space-y-3">
        {firebaseUser ? (
          <button
            type="button"
            onClick={() => openProfile('view')}
            className="w-full flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-12 h-12 rounded-full overflow-hidden shrink-0 border flex items-center justify-center ${
                  isLight ? 'bg-slate-200 border-slate-900/10' : 'bg-white/10 border-white/15'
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
                    }}
                  />
                ) : (
                  <UserIcon className={`w-6 h-6 ${mutedText}`} />
                )}
              </div>
              <div className="min-w-0">
                <p className={`text-sm font-bold truncate ${titleText}`}>{accountDisplayName}</p>
                {userProfile?.username && (
                  <p className={`text-xs truncate ${mutedText}`}>@{userProfile.username}</p>
                )}
              </div>
            </div>
            <ChevronRight className={`w-5 h-5 shrink-0 ${mutedText}`} />
          </button>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-12 h-12 rounded-full shrink-0 border flex items-center justify-center ${
                  isLight ? 'bg-slate-200 border-slate-900/10' : 'bg-white/10 border-white/15'
                }`}
              >
                <UserIcon className={`w-6 h-6 ${mutedText}`} />
              </div>
              <p className={`text-sm font-bold truncate ${titleText}`}>{accountDisplayName}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  setAuthModalMode('login');
                }}
                disabled={!authReady || signingIn}
                className="liquid-glass-btn min-h-[42px] px-3 rounded-full text-xs font-bold transition-transform active:scale-95 disabled:opacity-50 whitespace-nowrap"
              >
                Entrar
              </button>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={!authReady || signingIn}
                className="liquid-glass-btn-active min-h-[42px] px-3 rounded-full text-xs font-bold transition-transform active:scale-95 disabled:opacity-50 whitespace-nowrap"
              >
                {signingIn ? 'Entrando...' : 'Entrar com Google'}
              </button>
            </div>
          </div>
        )}

        {authError && (
          <div className="flex items-start gap-2 text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{authError}</span>
          </div>
        )}
      </div>

      {/* CONTEÚDO & HISTÓRICO */}
      <div className="rounded-3xl glass-panel overflow-hidden divide-y divide-white/10">
        <button
          type="button"
          onClick={openPrefsModal}
          className={`w-full p-4 flex items-center justify-between gap-3 text-left transition-colors ${
            isLight ? 'hover:bg-slate-900/5' : 'hover:bg-white/5'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                isLight ? 'bg-slate-900/5' : 'bg-white/[0.06]'
              }`}
            >
              <SlidersHorizontal className={`w-4 h-4 ${currentAccent.textClass}`} />
            </div>
            <div className="min-w-0 flex items-center gap-2">
              <span className={`text-sm font-bold truncate ${titleText}`}>Preferências de Conteúdo</span>
              {themeSettings.contentTopic?.trim() && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full truncate max-w-[110px] ${
                    isLight ? 'bg-slate-900/10 text-slate-700' : 'bg-white/10 text-zinc-200'
                  }`}
                >
                  {themeSettings.contentTopic.trim()}
                </span>
              )}
            </div>
          </div>
          <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
        </button>

        <button
          type="button"
          onClick={() => setShowHistoryModal(true)}
          className={`w-full p-4 flex items-center justify-between gap-3 text-left transition-colors border-t ${dividerClass} ${
            isLight ? 'hover:bg-slate-900/5' : 'hover:bg-white/5'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                isLight ? 'bg-slate-900/5' : 'bg-white/[0.06]'
              }`}
            >
              <Clock className={`w-4 h-4 ${currentAccent.textClass}`} />
            </div>
            <span className={`text-sm font-bold truncate ${titleText}`}>Histórico de Reprodução</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`text-xs font-mono ${mutedText}`}>{deduplicatedHistory.length}</span>
            <ChevronRight className={`w-4 h-4 ${mutedText}`} />
          </div>
        </button>
      </div>

      {/* APARÊNCIA & TEMAS */}
      <div className="p-5 rounded-3xl glass-panel space-y-4">
        <h2 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${sectionHeaderText}`}>
          <Palette className={`w-4 h-4 ${currentAccent.textClass}`} />
          Aparência
        </h2>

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
              {themeSettings.mode === 'amoled' && <Check className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />}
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
              {themeSettings.mode === 'light' && <Check className={`w-3.5 h-3.5 ${currentAccent.textClass}`} />}
            </div>
            <p className="text-xs font-bold mt-2">Branco</p>
          </button>
        </div>

        {/* 6 Accent Colors */}
        <div className="grid grid-cols-6 gap-2 pt-1">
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

        {/* Animation Speed */}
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

      {/* ÁUDIO */}
      <div className="p-5 rounded-3xl glass-panel space-y-3">
        <h2 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-2 ${sectionHeaderText}`}>
          <Volume2 className={`w-4 h-4 ${currentAccent.textClass}`} />
          Áudio
        </h2>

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

      {/* CACHE */}
      <div className="p-4 rounded-3xl glass-panel flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Trash2 className="w-4 h-4 text-rose-500 shrink-0" />
          <span className={`text-sm font-bold ${titleText}`}>Cache</span>
        </div>

        <button
          type="button"
          onClick={handleClearCache}
          className="liquid-glass-btn min-h-[40px] px-4 py-2 rounded-full text-rose-500 text-xs font-bold transition-all shrink-0 whitespace-nowrap active:scale-95"
        >
          {cacheCleared ? 'Limpo' : 'Limpar'}
        </button>
      </div>

      {/* SOBRE */}
      <div className="p-5 rounded-3xl glass-panel flex items-center justify-center gap-3">
        <OblivionIcon size={32} />
        <div>
          <h3 className={`text-sm font-black tracking-wider uppercase ${titleText}`}>Oblivion</h3>
          <p className={`text-[11px] font-mono ${mutedText}`}>v2.0.0</p>
        </div>
      </div>

      {/* MODAL: PREFERÊNCIAS DE CONTEÚDO */}
      {showPrefsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xl animate-fade-in">
          <div className={`w-full max-w-md border rounded-3xl p-5 shadow-2xl space-y-4 ${modalSurface}`}>
            <div className={`flex items-center justify-between pb-3 border-b ${dividerClass}`}>
              <h3 className={`font-bold text-base ${titleText}`}>Preferências de Conteúdo</h3>
              <button type="button" onClick={() => setShowPrefsModal(false)} className={mutedText}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={savePrefsModal} className="space-y-4">
              <div>
                <label className={`text-xs font-semibold ${mutedText}`}>Tipo de conteúdo</label>
                <input
                  type="text"
                  value={topicDraft}
                  onChange={(e) => setTopicDraft(e.target.value)}
                  maxLength={80}
                  placeholder="Ex: Jogos, Rock, Podcast..."
                  className={`w-full px-4 py-3 rounded-2xl border text-base focus:outline-none focus:ring-2 mt-1.5 ${inputSurface}`}
                />
              </div>

              <div className="flex items-center justify-between gap-3 py-1">
                <span className={`text-sm font-semibold ${titleText}`}>Reprodução automática</span>
                <button
                  type="button"
                  onClick={() => setAutoPlayDraft((v) => !v)}
                  className={`w-12 h-7 rounded-full transition-colors relative shrink-0 ${
                    autoPlayDraft ? currentAccent.bgClass : isLight ? 'bg-slate-300' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      autoPlayDraft ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-1">
                <span className={`text-sm font-semibold ${titleText}`}>Filtro estrito</span>
                <button
                  type="button"
                  onClick={() => setStrictDraft((v) => !v)}
                  className={`w-12 h-7 rounded-full transition-colors relative shrink-0 ${
                    strictDraft ? currentAccent.bgClass : isLight ? 'bg-slate-300' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      strictDraft ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPrefsModal(false)}
                  className="liquid-glass-btn flex-1 py-3 rounded-full text-xs font-bold active:scale-[0.98] transition-transform"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="liquid-glass-btn-active flex-1 py-3 rounded-full text-xs font-bold active:scale-[0.98] transition-transform"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: HISTÓRICO DE REPRODUÇÃO */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xl animate-fade-in">
          <div className={`w-full max-w-md max-h-[80vh] flex flex-col border rounded-3xl p-5 shadow-2xl space-y-4 ${modalSurface}`}>
            <div className={`flex items-center justify-between pb-3 border-b ${dividerClass}`}>
              <h3 className={`font-bold text-base ${titleText}`}>Histórico de Reprodução</h3>
              <div className="flex items-center gap-2">
                {deduplicatedHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="text-xs font-bold text-rose-500 px-2 py-1 rounded-lg hover:bg-rose-500/10"
                  >
                    Limpar
                  </button>
                )}
                <button type="button" onClick={() => setShowHistoryModal(false)} className={mutedText}>
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto space-y-2 pr-1">
              {deduplicatedHistory.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Clock className={`w-8 h-8 mx-auto ${mutedText}`} />
                  <p className={`text-sm font-semibold ${titleText}`}>Vazio</p>
                </div>
              ) : (
                deduplicatedHistory.map((item) => (
                  <button
                    key={item.track.id}
                    type="button"
                    onClick={() => {
                      playTrack(item.track, deduplicatedHistory.map((h) => h.track));
                      setShowHistoryModal(false);
                    }}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-2xl border text-left transition-colors ${
                      isLight
                        ? 'bg-slate-900/[0.03] border-slate-900/10 hover:bg-slate-900/[0.07]'
                        : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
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
                ))
              )}
            </div>
          </div>
        </div>
      )}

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
