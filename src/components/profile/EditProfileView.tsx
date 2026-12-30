import React, { useState, useRef } from 'react';
import {
  ChevronLeft,
  Camera,
  Trash2,
  User as UserIcon,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useAudio } from '../../context/AudioContext';
import {
  DEFAULT_IMAGE_POSITION,
  sanitizeUsername,
  checkUsernameAvailability,
  saveUserProfileWithUsername,
} from '../../services/firebase';
import { processProfileImage } from '../../utils/imageUpload';
import { ImagePosition } from '../../types/player';

interface EditProfileViewProps {
  onCancel: () => void;
  onSaved: () => void;
}

export const EditProfileView: React.FC<EditProfileViewProps> = ({ onCancel, onSaved }) => {
  const { firebaseUser, userProfile, setUserProfile, themeSettings } = useAudio();

  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [username, setUsername] = useState(userProfile?.username || '');
  const [bio, setBio] = useState(userProfile?.bio || '');
  const [photoURL, setPhotoURL] = useState(userProfile?.photoURL || '');
  const [bannerURL, setBannerURL] = useState(userProfile?.bannerURL || '');
  const [avatarPos, setAvatarPos] = useState<ImagePosition>(
    userProfile?.avatarPosition || { ...DEFAULT_IMAGE_POSITION }
  );
  const [bannerPos, setBannerPos] = useState<ImagePosition>(
    userProfile?.bannerPosition || { ...DEFAULT_IMAGE_POSITION }
  );

  const [errorMsg, setErrorMsg] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'ok' | 'taken'>('idle');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  const dragTargetRef = useRef<'avatar' | 'banner' | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; posX: number; posY: number }>({
    x: 0,
    y: 0,
    posX: 50,
    posY: 50,
  });

  const isLight = themeSettings.mode === 'light';
  const pageBg = isLight ? 'bg-transparent text-slate-900' : 'bg-transparent text-white';
  const cardBg = isLight ? 'bg-white border-black/10' : 'bg-zinc-950/90 border-white/10';
  const inputBg = isLight
    ? 'bg-zinc-100 border-black/10 text-slate-900'
    : 'bg-black/70 border-white/15 text-white';
  const mutedText = isLight ? 'text-slate-500' : 'text-zinc-400';

  const handleImageSelect = async (
    file: File | undefined,
    kind: 'avatar' | 'banner'
  ) => {
    if (!file) return;
    setErrorMsg('');
    if (kind === 'avatar') setIsUploadingAvatar(true);
    else setIsUploadingBanner(true);

    try {
      const processed = await processProfileImage(file, kind);
      if (kind === 'avatar') {
        setPhotoURL(processed.dataUrl);
        setAvatarPos({ ...DEFAULT_IMAGE_POSITION });
      } else {
        setBannerURL(processed.dataUrl);
        setBannerPos({ ...DEFAULT_IMAGE_POSITION });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao processar imagem.');
    } finally {
      if (kind === 'avatar') setIsUploadingAvatar(false);
      else setIsUploadingBanner(false);
    }
  };

  const handleDragStart = (
    e: React.PointerEvent<HTMLDivElement>,
    target: 'avatar' | 'banner'
  ) => {
    const pos = target === 'avatar' ? avatarPos : bannerPos;
    dragTargetRef.current = target;
    dragStartRef.current = { x: e.clientX, y: e.clientY, posX: pos.x, posY: pos.y };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleDragMove = (
    e: React.PointerEvent<HTMLDivElement>,
    target: 'avatar' | 'banner'
  ) => {
    if (dragTargetRef.current !== target) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const sensitivity = target === 'avatar' ? 0.55 : 0.35;
    const nextX = Math.min(100, Math.max(0, Math.round((dragStartRef.current.posX - dx * sensitivity) * 10) / 10));
    const nextY = Math.min(100, Math.max(0, Math.round((dragStartRef.current.posY - dy * sensitivity) * 10) / 10));
    if (target === 'avatar') {
      setAvatarPos((prev) => ({ ...prev, x: nextX, y: nextY }));
    } else {
      setBannerPos((prev) => ({ ...prev, x: nextX, y: nextY }));
    }
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragTargetRef.current) {
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      dragTargetRef.current = null;
    }
  };

  const handleUsernameBlur = async () => {
    if (!firebaseUser) return;
    const normalized = sanitizeUsername(username);
    setUsername(normalized);
    if (!normalized) {
      setUsernameStatus('idle');
      return;
    }
    if (normalized.length < 3) {
      setUsernameStatus('taken');
      setErrorMsg('O @usuário deve ter pelo menos 3 caracteres.');
      return;
    }
    setUsernameStatus('checking');
    try {
      const check = await checkUsernameAvailability(normalized, firebaseUser.uid);
      if (check.available) {
        setUsernameStatus('ok');
        setErrorMsg('');
      } else {
        setUsernameStatus('taken');
        setErrorMsg(check.reason || 'Este @usuário já está em uso.');
      }
    } catch {
      setUsernameStatus('idle');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || isSaving) return;
    setErrorMsg('');

    const normalized = sanitizeUsername(username);
    if (normalized && normalized.length < 3) {
      setErrorMsg('O @usuário deve ter pelo menos 3 caracteres.');
      return;
    }

    setIsSaving(true);
    try {
      const saved = await saveUserProfileWithUsername(firebaseUser.uid, {
        displayName,
        username: normalized,
        bio,
        photoURL,
        bannerURL,
        avatarPosition: avatarPos,
        bannerPosition: bannerPos,
      });
      setUserProfile(saved);
      onSaved();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar perfil.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className={`min-h-screen pb-40 select-none settings-subpage-enter ${pageBg}`}>
      <form onSubmit={handleSave} className="w-full pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 pt-[calc(env(safe-area-inset-top,0px)+1.25rem)] space-y-5">
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-3 py-1">
          <button
            type="button"
            onClick={onCancel}
            className={`px-3.5 py-2 rounded-full border text-xs font-semibold flex items-center gap-1 ${cardBg}`}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Cancelar</span>
          </button>

          <h1 className="text-base font-extrabold tracking-tight">Editar Perfil</h1>

          <button
            type="submit"
            disabled={isSaving || isUploadingAvatar || isUploadingBanner}
            className="px-4 py-2 rounded-full text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{isSaving ? 'Salvando...' : 'Salvar'}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Banner Preview & Drag Positioning */}
        <div className={`p-4 rounded-3xl border space-y-3 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">Banner (Capa do perfil e ajustes)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                className="px-3 py-1.5 rounded-full text-xs font-semibold text-white flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {isUploadingBanner ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                <span>Galeria</span>
              </button>
              {bannerURL && (
                <button
                  type="button"
                  onClick={() => {
                    setBannerURL('');
                    setBannerPos({ ...DEFAULT_IMAGE_POSITION });
                  }}
                  aria-label="Remover banner"
                  className="p-1.5 rounded-full bg-rose-500/15 text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <input
            ref={bannerInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              void handleImageSelect(e.target.files?.[0], 'banner');
              e.target.value = '';
            }}
          />

          <div
            onPointerDown={(e) => bannerURL && handleDragStart(e, 'banner')}
            onPointerMove={(e) => bannerURL && handleDragMove(e, 'banner')}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            className={`w-full h-36 rounded-2xl overflow-hidden bg-zinc-900 border border-white/10 relative touch-none ${
              bannerURL ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            {bannerURL ? (
              <img
                src={bannerURL}
                alt=""
                draggable={false}
                className="w-full h-full object-cover pointer-events-none"
                style={{
                  objectPosition: `${bannerPos.x}% ${bannerPos.y}%`,
                  transform: `scale(${bannerPos.zoom})`,
                  transformOrigin: `${bannerPos.x}% ${bannerPos.y}%`,
                }}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                Sem banner
              </div>
            )}
          </div>

          {bannerURL && (
            <div className="grid grid-cols-3 gap-3 pt-1">
              <label className="space-y-1">
                <span className={`text-[10px] font-mono ${mutedText}`}>X: {Math.round(bannerPos.x)}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={bannerPos.x}
                  onChange={(e) => setBannerPos((p) => ({ ...p, x: parseFloat(e.target.value) }))}
                  className="starplay-seek w-full"
                />
              </label>
              <label className="space-y-1">
                <span className={`text-[10px] font-mono ${mutedText}`}>Y: {Math.round(bannerPos.y)}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={bannerPos.y}
                  onChange={(e) => setBannerPos((p) => ({ ...p, y: parseFloat(e.target.value) }))}
                  className="starplay-seek w-full"
                />
              </label>
              <label className="space-y-1">
                <span className={`text-[10px] font-mono ${mutedText}`}>Zoom: {bannerPos.zoom.toFixed(1)}x</span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.1}
                  value={bannerPos.zoom}
                  onChange={(e) => setBannerPos((p) => ({ ...p, zoom: parseFloat(e.target.value) }))}
                  className="starplay-seek w-full"
                />
              </label>
            </div>
          )}
        </div>

        {/* Avatar Preview & Drag Positioning */}
        <div className={`p-4 rounded-3xl border space-y-3 ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">Foto</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="px-3 py-1.5 rounded-full text-xs font-semibold text-white flex items-center gap-1.5"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {isUploadingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                <span>Galeria</span>
              </button>
              {photoURL && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoURL('');
                    setAvatarPos({ ...DEFAULT_IMAGE_POSITION });
                  }}
                  aria-label="Remover foto"
                  className="p-1.5 rounded-full bg-rose-500/15 text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              void handleImageSelect(e.target.files?.[0], 'avatar');
              e.target.value = '';
            }}
          />

          <div className="flex items-center gap-4">
            <div
              onPointerDown={(e) => photoURL && handleDragStart(e, 'avatar')}
              onPointerMove={(e) => photoURL && handleDragMove(e, 'avatar')}
              onPointerUp={handleDragEnd}
              onPointerCancel={handleDragEnd}
              className={`w-24 h-24 rounded-full overflow-hidden bg-zinc-900 border-2 border-white/15 shrink-0 flex items-center justify-center touch-none ${
                photoURL ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              {photoURL ? (
                <img
                  src={photoURL}
                  alt=""
                  draggable={false}
                  className="w-full h-full object-cover pointer-events-none"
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

            {photoURL && (
              <div className="flex-1 space-y-2">
                <label className="block space-y-0.5">
                  <span className={`text-[10px] font-mono ${mutedText}`}>X: {Math.round(avatarPos.x)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={avatarPos.x}
                    onChange={(e) => setAvatarPos((p) => ({ ...p, x: parseFloat(e.target.value) }))}
                    className="starplay-seek w-full"
                  />
                </label>
                <label className="block space-y-0.5">
                  <span className={`text-[10px] font-mono ${mutedText}`}>Y: {Math.round(avatarPos.y)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={avatarPos.y}
                    onChange={(e) => setAvatarPos((p) => ({ ...p, y: parseFloat(e.target.value) }))}
                    className="starplay-seek w-full"
                  />
                </label>
                <label className="block space-y-0.5">
                  <span className={`text-[10px] font-mono ${mutedText}`}>Zoom: {avatarPos.zoom.toFixed(1)}x</span>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.1}
                    value={avatarPos.zoom}
                    onChange={(e) => setAvatarPos((p) => ({ ...p, zoom: parseFloat(e.target.value) }))}
                    className="starplay-seek w-full"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Text Fields */}
        <div className={`p-4 rounded-3xl border space-y-4 ${cardBg}`}>
          <div>
            <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>Nome</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              placeholder="Seu nome"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:border-[var(--accent)] ${inputBg}`}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`text-xs font-bold ${mutedText}`}>@usuário</label>
              {usernameStatus === 'checking' && <span className="text-[11px] text-zinc-400">Verificando...</span>}
              {usernameStatus === 'ok' && <span className="text-[11px] text-emerald-400">Disponível</span>}
              {usernameStatus === 'taken' && <span className="text-[11px] text-rose-400">Indisponível</span>}
            </div>
            <div className="relative flex items-center">
              <span className={`absolute left-3.5 text-sm font-semibold ${mutedText}`}>@</span>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(sanitizeUsername(e.target.value));
                  setUsernameStatus('idle');
                }}
                onBlur={handleUsernameBlur}
                maxLength={24}
                placeholder="seu_usuario"
                className={`w-full pl-8 pr-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:border-[var(--accent)] ${inputBg}`}
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`text-xs font-bold ${mutedText}`}>Biografia</label>
              <span className={`text-[10px] font-mono ${mutedText}`}>{bio.length}/240</span>
            </div>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={240}
              rows={3}
              placeholder="Sua biografia"
              className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:border-[var(--accent)] resize-none ${inputBg}`}
            />
          </div>
        </div>
      </form>
    </div>
  );
};
