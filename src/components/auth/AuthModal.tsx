import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Eye, EyeOff, Loader2, AlertCircle, Check } from 'lucide-react';
import { useAudio } from '../../context/AudioContext';
import { sanitizeUsername, checkUsernameAvailability } from '../../services/firebase';

export type AuthModalMode = 'login' | 'signup' | 'google-username';

interface AuthModalProps {
  isOpen: boolean;
  initialMode: AuthModalMode;
  onClose: () => void;
  onSuccess?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  initialMode,
  onClose,
  onSuccess,
}) => {
  const {
    firebaseUser,
    userProfile,
    loginWithUsername,
    registerWithUsername,
    finishGoogleUsername,
    logoutGoogle,
    themeSettings,
  } = useAudio();

  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'ok' | 'taken'>('idle');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg('');
      setPassword('');
      setShowPassword(false);
      setUsernameStatus('idle');
      if (initialMode === 'google-username') {
        setDisplayName(userProfile?.displayName || firebaseUser?.displayName || '');
        setUsername(userProfile?.username || '');
      } else {
        setDisplayName('');
        setUsername('');
      }
    }
  }, [isOpen, initialMode, firebaseUser, userProfile]);

  // Lock scrolling exclusively while the login/auth screen is open (including when mobile keyboard opens)
  useEffect(() => {
    if (!isOpen) return;
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overscrollBehavior = 'none';

    const preventScroll = (e: Event) => {
      e.preventDefault();
    };
    document.addEventListener('touchmove', preventScroll, { passive: false });
    document.addEventListener('wheel', preventScroll, { passive: false });

    return () => {
      document.removeEventListener('touchmove', preventScroll);
      document.removeEventListener('wheel', preventScroll);
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      body.style.overscrollBehavior = prevBodyOverscroll;
      window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior });
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isLight = themeSettings.mode === 'light';
  const titleText = isLight ? 'text-slate-900' : 'text-white';
  const mutedText = isLight ? 'text-slate-600' : 'text-white/70';
  const dividerClass = isLight ? 'border-slate-900/10' : 'border-white/10';

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setErrorMsg('');
    setPassword('');
    setShowPassword(false);
    setUsernameStatus('idle');
  };

  const handleCheckUsernameBlur = async () => {
    if (mode === 'login') return;
    const normalized = sanitizeUsername(username);
    setUsername(normalized);
    if (!normalized) {
      setUsernameStatus('idle');
      return;
    }
    if (normalized.length < 3) {
      setUsernameStatus('taken');
      setErrorMsg('O nome de usuário deve ter pelo menos 3 caracteres.');
      return;
    }
    setUsernameStatus('checking');
    try {
      const check = await checkUsernameAvailability(normalized, firebaseUser?.uid || '');
      if (check.available) {
        setUsernameStatus('ok');
        setErrorMsg('');
      } else {
        setUsernameStatus('taken');
        setErrorMsg('Este nome de usuário já está sendo usado. Escolha outro.');
      }
    } catch {
      setUsernameStatus('idle');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const normalized = sanitizeUsername(username);

    if (mode === 'login') {
      if (!normalized || !password) {
        setErrorMsg('Preencha o nome de usuário e a senha.');
        return;
      }
      setSubmitting(true);
      try {
        await loginWithUsername(normalized, password);
        onSuccess?.();
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Nome de usuário ou senha incorretos.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (!displayName.trim()) {
        setErrorMsg('Digite seu nome.');
        return;
      }
      if (normalized.length < 3) {
        setErrorMsg('O nome de usuário deve ter pelo menos 3 caracteres.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
        return;
      }
      setSubmitting(true);
      try {
        await registerWithUsername(displayName.trim(), normalized, password);
        onSuccess?.();
        onClose();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Não foi possível criar a conta.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // google-username mode
    if (normalized.length < 3) {
      setErrorMsg('O nome de usuário deve ter pelo menos 3 caracteres.');
      return;
    }
    setSubmitting(true);
    try {
      await finishGoogleUsername(displayName.trim(), normalized);
      onSuccess?.();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível salvar o nome de usuário.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelGoogleSetup = async () => {
    if (submitting) return;
    await logoutGoogle();
    onClose();
  };

  const modalTitle =
    mode === 'login'
      ? 'Entrar'
      : mode === 'signup'
      ? 'Criar conta'
      : 'Escolha seu @usuário';

  return createPortal(
    <div
      className={`fixed top-0 left-0 right-0 h-[100svh] z-[90] flex items-center justify-center p-4 overflow-hidden overscroll-none touch-none animate-fade-in ${
        isLight ? 'bg-white/20 backdrop-blur-md' : 'bg-black/25 backdrop-blur-md'
      }`}
      onTouchMove={(e) => e.preventDefault()}
      onWheel={(e) => e.preventDefault()}
    >
      <div className="w-full max-w-[360px] rounded-[30px] px-5 py-6 space-y-4 overflow-hidden auth-liquid-glass">
        <div className={`flex items-center justify-between pb-3.5 border-b ${dividerClass}`}>
          <h3 className={`font-bold text-[17px] tracking-tight ${titleText}`}>{modalTitle}</h3>
          <button
            type="button"
            onClick={mode === 'google-username' ? handleCancelGoogleSetup : onClose}
            aria-label="Fechar"
            className={`p-1 transition-opacity hover:opacity-100 ${isLight ? 'text-slate-700/80' : 'text-white/80'}`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {mode === 'google-username' && (
          <p className={`text-xs leading-relaxed ${mutedText}`}>
            Para concluir sua conta com o Google, escolha um nome de usuário único.
          </p>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 text-xs text-rose-400 bg-rose-500/15 border border-rose-500/25 rounded-2xl px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="on">
          {(mode === 'signup' || mode === 'google-username') && (
            <div>
              <label className={`block text-[13px] font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-white/85'}`}>
                Nome
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                placeholder="Seu nome"
                autoComplete="name"
                className="w-full px-4 py-3 rounded-[18px] text-[15px] focus:outline-none focus:ring-2 focus:ring-white/25 auth-liquid-input"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`text-[13px] font-semibold ${isLight ? 'text-slate-700' : 'text-white/85'}`}>
                Nome de usuário
              </label>
              {mode !== 'login' && usernameStatus === 'checking' && (
                <span className={`text-[11px] ${mutedText}`}>Verificando...</span>
              )}
              {mode !== 'login' && usernameStatus === 'ok' && (
                <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                  <Check className="w-3 h-3" /> Disponível
                </span>
              )}
              {mode !== 'login' && usernameStatus === 'taken' && (
                <span className="text-[11px] text-rose-400">Indisponível</span>
              )}
            </div>
            <div className="relative flex items-center">
              <span className={`absolute left-4 text-[15px] font-semibold ${isLight ? 'text-slate-600' : 'text-white/85'}`}>
                @
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(sanitizeUsername(e.target.value));
                  setUsernameStatus('idle');
                  if (errorMsg) setErrorMsg('');
                }}
                onBlur={handleCheckUsernameBlur}
                maxLength={24}
                placeholder="maria"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
                className="w-full pl-9 pr-4 py-3 rounded-[18px] text-[15px] focus:outline-none focus:ring-2 focus:ring-white/25 auth-liquid-input"
              />
            </div>
          </div>

          {mode !== 'google-username' && (
            <div>
              <label className={`block text-[13px] font-semibold mb-1.5 ${isLight ? 'text-slate-700' : 'text-white/85'}`}>
                Senha
              </label>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  minLength={mode === 'signup' ? 6 : 1}
                  placeholder={mode === 'signup' ? 'Mínimo de 6 caracteres' : 'Sua senha'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full pl-4 pr-11 py-3 rounded-[18px] text-[15px] focus:outline-none focus:ring-2 focus:ring-white/25 auth-liquid-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className={`absolute right-3.5 p-1 ${isLight ? 'text-slate-600' : 'text-white/75'}`}
                >
                  {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="auth-liquid-btn-primary w-full min-h-[48px] rounded-full text-[14px] font-bold flex items-center justify-center gap-2 transition-transform active:scale-[0.98] disabled:opacity-50 mt-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {mode === 'login'
                ? submitting
                  ? 'Entrando...'
                  : 'Entrar'
                : mode === 'signup'
                ? submitting
                  ? 'Criando conta...'
                  : 'Criar conta'
                : submitting
                ? 'Salvando...'
                : 'Continuar'}
            </span>
          </button>
        </form>

        {mode === 'login' && (
          <div className={`pt-4 border-t text-center space-y-3 ${dividerClass}`}>
            <p className={`text-[13px] ${mutedText}`}>Não tem uma conta?</p>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className="auth-liquid-btn-secondary w-full min-h-[48px] rounded-full text-[14px] font-bold transition-transform active:scale-[0.98]"
            >
              Criar conta
            </button>
          </div>
        )}

        {mode === 'signup' && (
          <div className={`pt-3.5 border-t text-center ${dividerClass}`}>
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`text-[13px] font-semibold ${mutedText} hover:underline`}
            >
              Já tenho uma conta
            </button>
          </div>
        )}

        {mode === 'google-username' && (
          <div className={`pt-3 border-t text-center ${dividerClass}`}>
            <button
              type="button"
              onClick={handleCancelGoogleSetup}
              className={`text-[13px] font-semibold ${mutedText} hover:underline`}
            >
              Cancelar e sair
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
