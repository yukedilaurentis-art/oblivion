import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  User as UserIcon,
  Palette,
  KeyRound,
  LogOut,
  Check,
  Loader2,
  AlertCircle,
  Moon,
  Sparkles,
  Sun,
  Zap,
  Eye,
  EyeOff,
  Link2,
} from 'lucide-react';
import { useAudio, ACCENT_COLORS } from '../../context/AudioContext';
import {
  createPasswordForCurrentAccount,
  changePasswordForCurrentAccount,
  linkGoogleToCurrentAccount,
} from '../../services/firebase';

interface AccountSettingsViewProps {
  onBack: () => void;
  onOpenPersonalData: () => void;
  onSignedOut: () => void;
  initialSubView?: SubView;
}

type SubView = 'menu' | 'layout' | 'password';

export const AccountSettingsView: React.FC<AccountSettingsViewProps> = ({
  onBack,
  onOpenPersonalData,
  onSignedOut,
  initialSubView = 'menu',
}) => {
  const {
    userProfile,
    hasPassword,
    hasGoogle,
    refreshAuthProviders,
    logoutGoogle,
    themeSettings,
    updateThemeSettings,
    currentAccent,
  } = useAudio();

  const [subView, setSubView] = useState<SubView>(initialSubView);
  const [signingOut, setSigningOut] = useState(false);

  // Google linking state
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [linkStatusMsg, setLinkStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isLight = themeSettings.mode === 'light';
  const pageBg = isLight ? 'bg-transparent text-slate-900' : 'bg-transparent text-white';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';
  const dividerClass = isLight ? 'border-slate-900/10' : 'border-white/10';
  const iconBoxBg = isLight ? 'bg-slate-900/5' : 'bg-white/[0.06]';
  const inputSurface = isLight
    ? 'bg-white border-slate-900/15 text-slate-900 placeholder-slate-400'
    : 'bg-white/5 border-white/15 text-white placeholder-zinc-500';

  const handleLinkGoogle = async () => {
    if (linkingGoogle || hasGoogle) return;
    setLinkStatusMsg(null);
    setLinkingGoogle(true);
    try {
      await linkGoogleToCurrentAccount();
      refreshAuthProviders();
      setLinkStatusMsg({ type: 'ok', text: 'Conta Google vinculada com sucesso.' });
    } catch (err) {
      if (err instanceof Error && err.message === 'CANCELLED') {
        return;
      }
      setLinkStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível vincular a conta Google.',
      });
    } finally {
      setLinkingGoogle(false);
    }
  };

  const openPasswordView = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswords(false);
    setPasswordFeedback(null);
    setSubView('password');
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingPassword) return;
    setPasswordFeedback(null);

    if (hasPassword && !currentPassword) {
      setPasswordFeedback({ type: 'err', text: 'Digite sua senha atual.' });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'err', text: 'A senha deve ter pelo menos 6 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'err', text: 'As senhas não coincidem.' });
      return;
    }

    setSavingPassword(true);
    try {
      if (hasPassword) {
        await changePasswordForCurrentAccount(
          userProfile?.username || '',
          currentPassword,
          newPassword
        );
        setPasswordFeedback({ type: 'ok', text: 'Senha alterada com sucesso.' });
      } else {
        await createPasswordForCurrentAccount(userProfile?.username || '', newPassword);
        refreshAuthProviders();
        setPasswordFeedback({
          type: 'ok',
          text: 'Senha criada com sucesso. Agora você pode entrar usando seu @usuário e senha.',
        });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível salvar a senha.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await logoutGoogle();
      onSignedOut();
    } finally {
      setSigningOut(false);
    }
  };

  // Sub-view: Layout (reuses exact existing appearance options)
  if (subView === 'layout') {
    return (
      <div className={`min-h-screen pb-40 select-none settings-subpage-enter ${pageBg}`}>
        <div className="w-full pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] space-y-5">
          <div className="flex items-center gap-3 py-1">
            <button
              type="button"
              onClick={() => setSubView('menu')}
              aria-label="Voltar"
              className="w-10 h-10 rounded-full liquid-glass-btn flex items-center justify-center active:scale-95 transition-transform"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h1 className={`text-base font-extrabold tracking-tight ${titleText}`}>Layout</h1>
          </div>

          <div className="p-5 rounded-3xl glass-panel space-y-4">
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
        </div>
      </div>
    );
  }

  // Sub-view: Criar senha / Trocar senha
  if (subView === 'password') {
    const title = hasPassword ? 'Trocar senha' : 'Criar senha';
    return (
      <div className={`min-h-screen pb-40 select-none settings-subpage-enter ${pageBg}`}>
        <div className="w-full pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] space-y-5">
          <div className="flex items-center gap-3 py-1">
            <button
              type="button"
              onClick={() => (initialSubView === 'password' ? onBack() : setSubView('menu'))}
              aria-label="Voltar"
              className="w-10 h-10 rounded-full liquid-glass-btn flex items-center justify-center active:scale-95 transition-transform"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h1 className={`text-base font-extrabold tracking-tight ${titleText}`}>{title}</h1>
          </div>

          <form onSubmit={handleSavePassword} className="p-5 rounded-3xl glass-panel space-y-4">
            {passwordFeedback && (
              <div
                className={`flex items-start gap-2 text-xs rounded-xl px-3 py-2.5 border ${
                  passwordFeedback.type === 'ok'
                    ? 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20'
                    : 'text-rose-500 bg-rose-500/10 border-rose-500/20'
                }`}
              >
                {passwordFeedback.type === 'ok' ? (
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{passwordFeedback.text}</span>
              </div>
            )}

            {hasPassword && (
              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${mutedText}`}>Senha atual</label>
                <div className="relative flex items-center">
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Sua senha atual"
                    autoComplete="current-password"
                    className={`w-full pl-4 pr-11 py-3 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-white/20 ${inputSurface}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    aria-label={showPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}
                    className={`absolute right-3 p-1 ${mutedText}`}
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${mutedText}`}>Nova senha</label>
              <div className="relative flex items-center">
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={6}
                  placeholder="Mínimo de 6 caracteres"
                  autoComplete="new-password"
                  className={`w-full pl-4 pr-11 py-3 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-white/20 ${inputSurface}`}
                />
                {!hasPassword && (
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    aria-label={showPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}
                    className={`absolute right-3 p-1 ${mutedText}`}
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${mutedText}`}>Confirmar nova senha</label>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={6}
                placeholder="Digite novamente"
                autoComplete="new-password"
                className={`w-full px-4 py-3 rounded-2xl border text-sm focus:outline-none focus:ring-2 focus:ring-white/20 ${inputSurface}`}
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="liquid-glass-btn-active w-full min-h-[44px] rounded-full text-xs font-bold flex items-center justify-center gap-2 transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {savingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{savingPassword ? 'Salvando...' : hasPassword ? 'Alterar senha' : 'Criar senha'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Main menu: Configurações da conta
  return (
    <div className={`min-h-screen pb-40 select-none settings-subpage-enter ${pageBg}`}>
      <div className="w-full pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] space-y-5">
        <div className="flex items-center gap-3 py-1">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-10 h-10 rounded-full liquid-glass-btn flex items-center justify-center active:scale-95 transition-transform"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className={`text-base font-extrabold tracking-tight ${titleText}`}>
            Configurações da conta
          </h1>
        </div>

        {linkStatusMsg && (
          <div
            className={`flex items-start gap-2 text-xs rounded-xl px-3.5 py-2.5 border ${
              linkStatusMsg.type === 'ok'
                ? 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20'
                : 'text-rose-500 bg-rose-500/10 border-rose-500/20'
            }`}
          >
            {linkStatusMsg.type === 'ok' ? (
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{linkStatusMsg.text}</span>
          </div>
        )}

        <div className="rounded-3xl glass-panel overflow-hidden">
          {/* 1. Dados pessoais */}
          <button
            type="button"
            onClick={onOpenPersonalData}
            className={`w-full p-4 flex items-center justify-between gap-3 text-left transition-colors ${
              isLight ? 'hover:bg-slate-900/5' : 'hover:bg-white/5'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${iconBoxBg}`}>
                <UserIcon className={`w-4 h-4 ${currentAccent.textClass}`} />
              </div>
              <div className="min-w-0">
                <span className={`block text-sm font-bold truncate ${titleText}`}>Dados pessoais</span>
                <span className={`block text-[11px] truncate ${mutedText}`}>Nome, @usuário, foto, capa e biografia</span>
              </div>
            </div>
            <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
          </button>

          {/* 2. Layout */}
          <button
            type="button"
            onClick={() => setSubView('layout')}
            className={`w-full p-4 flex items-center justify-between gap-3 text-left transition-colors border-t ${dividerClass} ${
              isLight ? 'hover:bg-slate-900/5' : 'hover:bg-white/5'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${iconBoxBg}`}>
                <Palette className={`w-4 h-4 ${currentAccent.textClass}`} />
              </div>
              <span className={`text-sm font-bold truncate ${titleText}`}>Layout</span>
            </div>
            <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
          </button>

          {/* 3. Criar senha / Trocar senha */}
          <button
            type="button"
            onClick={openPasswordView}
            className={`w-full p-4 flex items-center justify-between gap-3 text-left transition-colors border-t ${dividerClass} ${
              isLight ? 'hover:bg-slate-900/5' : 'hover:bg-white/5'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${iconBoxBg}`}>
                <KeyRound className={`w-4 h-4 ${currentAccent.textClass}`} />
              </div>
              <span className={`text-sm font-bold truncate ${titleText}`}>
                {hasPassword ? 'Trocar senha' : 'Criar senha'}
              </span>
            </div>
            <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
          </button>

          {/* 4. Vincular com Google */}
          <div className={`w-full p-4 flex items-center justify-between gap-3 border-t ${dividerClass}`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${iconBoxBg}`}>
                <Link2 className={`w-4 h-4 ${currentAccent.textClass}`} />
              </div>
              <span className={`text-sm font-bold truncate ${titleText}`}>
                {hasGoogle ? 'Google vinculado' : 'Vincular com Google'}
              </span>
            </div>

            {hasGoogle ? (
              <span className="flex items-center gap-1 text-xs font-semibold text-emerald-500 shrink-0">
                <Check className="w-4 h-4" />
                <span>Vinculado</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleLinkGoogle}
                disabled={linkingGoogle}
                className="liquid-glass-btn min-h-[36px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-transform active:scale-95 disabled:opacity-50 shrink-0"
              >
                {linkingGoogle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{linkingGoogle ? 'Vinculando...' : 'Vincular'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 5. Sair da conta */}
        <div className="pt-4">
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full min-h-[46px] px-4 rounded-3xl border border-rose-500/30 bg-rose-500/10 text-rose-500 text-sm font-bold flex items-center justify-center gap-2 transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {signingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
            <span>{signingOut ? 'Saindo...' : 'Sair da conta'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
