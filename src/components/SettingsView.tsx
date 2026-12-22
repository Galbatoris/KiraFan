import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Fan,
  Gamepad2,
  Github,
  Info,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import {
  AvatarPackId,
  BridgeStatus,
  ComputedArgbColors,
  CustomMascotBlendMode,
  CustomMascotImages,
  FanConfig,
  FanModelId,
  MascotMood,
} from '../types';
import { AVATAR_PACKS } from '../engine/fanEngine';
import {
  APP_VERSION,
  GITHUB_LATEST_API_URL,
  GITHUB_RELEASES_URL,
  GITHUB_REPO_URL,
} from '../config/repo';
import { ModelGallery } from './ModelGallery';
import { GameSyncStudio } from './GameSyncStudio';
import { UpdateStatusPayload } from '../window';

export type SettingsSubTab = 'avatars' | 'models' | 'gamesync' | 'about';

interface SettingsViewProps {
  initialSubTab?: SettingsSubTab;
  avatarPackId: AvatarPackId;
  customMascots: CustomMascotImages;
  customMascotBlend: CustomMascotBlendMode;
  fans: FanConfig[];
  sampleArgb: ComputedArgbColors;
  openrgbConnected: boolean;
  bridgeStatus: BridgeStatus;
  updateStatus?: UpdateStatusPayload | null;
  onNotify: (msg: string) => void;
  onSelectAvatarPack: (packId: AvatarPackId) => void;
  onUpdateCustomMascot: (mood: MascotMood, dataUrl?: string) => void;
  onChangeCustomMascotBlend: (mode: CustomMascotBlendMode) => void;
  onApplyModelToAll: (model: FanModelId) => void;
  onTriggerGameColor: (hex: string, label: string, flashHex?: string) => void;
  onRestoreNormalArgb: () => void;
}

const PACK_ORDER: AvatarPackId[] = ['kira', 'capy', 'yumi', 'vexia', 'kageha', 'ren', 'kuro'];

function isVersionNewer(remote: string, current: string): boolean {
  const a = remote.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const b = current.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const va = a[i] || 0;
    const vb = b[i] || 0;
    if (va > vb) return true;
    if (va < vb) return false;
  }
  return false;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  initialSubTab = 'avatars',
  avatarPackId,
  customMascots,
  customMascotBlend,
  fans,
  sampleArgb,
  openrgbConnected,
  bridgeStatus,
  updateStatus,
  onNotify,
  onSelectAvatarPack,
  onUpdateCustomMascot,
  onChangeCustomMascotBlend,
  onApplyModelToAll,
  onTriggerGameColor,
  onRestoreNormalArgb,
}) => {
  const [subTab, setSubTab] = useState<SettingsSubTab>(initialSubTab);
  const [uploadTargetMood, setUploadTargetMood] = useState<MascotMood>('normal');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Windows Auto-Start (Task Scheduler elevated) & PawnIO Driver Status
  const [autoStartEnabled, setAutoStartEnabled] = useState(false);
  const [autoStartMinimized, setAutoStartMinimized] = useState(true);
  const [autoStartBusy, setAutoStartBusy] = useState(false);
  const [pawnIoBusy, setPawnIoBusy] = useState(false);
  const [pawnIoStatus, setPawnIoStatus] = useState<{ installed: boolean; version: string | null }>({
    installed: bridgeStatus.pawnIoInstalled ?? true,
    version: bridgeStatus.pawnIoVersion ?? null,
  });

  useEffect(() => {
    if (!window.kirafan) return;
    window.kirafan.getAutoStart().then((st) => {
      setAutoStartEnabled(!!st.enabled);
      setAutoStartMinimized(st.startMinimized !== false);
    }).catch(() => {});
    window.kirafan.getPawnIoStatus().then((st) => {
      setPawnIoStatus(st);
    }).catch(() => {});
  }, []);

  const handleToggleAutoStart = async (nextEnabled: boolean, nextMinimized = autoStartMinimized) => {
    if (!window.kirafan) {
      onNotify('Disponível apenas no App Desktop Windows.');
      return;
    }
    setAutoStartBusy(true);
    try {
      const res = await window.kirafan.setAutoStart(nextEnabled, nextMinimized);
      if (res.ok) {
        setAutoStartEnabled(res.enabled);
        setAutoStartMinimized(res.startMinimized !== false);
        onNotify(
          res.enabled
            ? `✅ KiraFan configurado para iniciar com o Windows${nextMinimized ? ' (minimizado na bandeja)' : ''}!`
            : 'Início automático com o Windows desativado.'
        );
      } else {
        onNotify(
          res.requiresAdmin
            ? '⚠️ Execute o KiraFan como Administrador para configurar o início automático.'
            : `⚠️ Não foi possível configurar o início automático: ${res.error || 'erro desconhecido'}`
        );
      }
    } finally {
      setAutoStartBusy(false);
    }
  };

  // GitHub Release Update Checker
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [latestUrl, setLatestUrl] = useState<string | null>(null);

  const activePack = AVATAR_PACKS[avatarPackId] || AVATAR_PACKS.kira;

  const openUrl = (url: string) => {
    if (window.kirafan?.openExternalUrl) {
      window.kirafan.openExternalUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    setLatestUrl(null);
    try {
      if (window.kirafan?.checkForUpdates) {
        const st = await window.kirafan.checkForUpdates();
        if (st.state === 'available' && st.latestVersion) {
          setUpdateMsg(`Nova versão disponível: v${st.latestVersion}! (Você está na v${APP_VERSION})`);
          setLatestUrl(st.releaseUrl || GITHUB_RELEASES_URL);
        } else if (st.state === 'up-to-date') {
          setUpdateMsg(`Você já está na versão mais recente (v${APP_VERSION})! ✨`);
        } else if (st.error) {
          setUpdateMsg(st.error);
        } else {
          setUpdateMsg(`Você já está na versão mais recente (v${APP_VERSION})! ✨`);
        }
        return;
      }

      const res = await fetch(GITHUB_LATEST_API_URL, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) {
        setUpdateMsg(
          'Nenhuma release publicada ainda no repositório GitHub (ou repositório privado). Clique em Abrir GitHub para conferir!'
        );
        return;
      }
      const data = await res.json();
      const tag = String(data.tag_name || '').replace(/^v/i, '');
      if (tag && isVersionNewer(tag, APP_VERSION)) {
        setUpdateMsg(`Nova versão disponível: v${tag}! (Você está na v${APP_VERSION})`);
        setLatestUrl(data.html_url || GITHUB_RELEASES_URL);
      } else {
        setUpdateMsg(`Você já está na versão mais recente (v${APP_VERSION})! ✨`);
      }
    } catch {
      setUpdateMsg('Não foi possível consultar o GitHub agora. Verifique sua conexão ou abra o repositório direto.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateCustomMascot(uploadTargetMood, reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Clean Sub-Navigation Strip inside Configurações */}
      <div className="kawaii-card flex flex-wrap items-center justify-between gap-2 rounded-3xl p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'avatars' as const, label: 'Personagens / Avatares', icon: Users },
            { id: 'models' as const, label: 'Modelos de Fans', icon: Fan },
            { id: 'gamesync' as const, label: 'Game Sync', icon: Gamepad2 },
            { id: 'about' as const, label: 'Sistema & Sobre', icon: Info },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSubTab(item.id)}
                className="flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-extrabold transition"
                style={{
                  background: active
                    ? 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))'
                    : 'var(--bg-elevated)',
                  color: active ? '#161322' : 'var(--text-secondary)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
        <span className="px-2 text-[11px] font-bold text-[var(--text-muted)]">
          KiraFan v{APP_VERSION}
        </span>
      </div>

      {/* ============ SUB-TAB 1: AVATARS ============ */}
      {subTab === 'avatars' && (
        <div className="space-y-4">
          <div className="kawaii-card rounded-3xl p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                  <Sparkles className="h-4 w-4 text-[var(--accent-pink)]" />
                  Escolha seu Personagem ({PACK_ORDER.length} Avatares Exclusivos)
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Cada personagem tem 4 artes de corpo inteiro (Frio, Suave, Game e Hot) + personalidade e frases próprias!
                </p>
              </div>
              <span className="rounded-full bg-[var(--accent-cyan)]/15 px-3 py-1 text-[11px] font-bold text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/35">
                🔮 Layout Cenário Vivo + Modo Holograma inclusos!
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
              {PACK_ORDER.map((pid) => {
                const p = AVATAR_PACKS[pid];
                const active = pid === avatarPackId;
                const accent = p.moods.normal.accent;
                return (
                  <button
                    key={pid}
                    onClick={() => onSelectAvatarPack(pid)}
                    className="group flex flex-col overflow-hidden rounded-3xl p-2.5 text-left transition hover:scale-[1.02]"
                    style={{
                      backgroundColor: active ? `${accent}20` : 'var(--bg-elevated)',
                      border: `2px solid ${active ? accent : 'transparent'}`,
                    }}
                  >
                    <div
                      className="relative w-full overflow-hidden rounded-2xl bg-[#1B162C]"
                      style={{ aspectRatio: '3 / 4' }}
                    >
                      <img
                        src={p.moods.normal.img}
                        alt={p.name}
                        className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                      />
                      {active && (
                        <span
                          className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full text-[#161322] shadow-md"
                          style={{ backgroundColor: accent }}
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div className="mt-2 px-1">
                      <div className="font-display flex items-center gap-1 text-sm font-bold text-[var(--text-primary)]">
                        <span>{p.emoji}</span>
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="text-[10px] font-bold" style={{ color: accent }}>
                        {p.styleTag} · 4 poses
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom User PNG/GIF Upload Section */}
          <div className="kawaii-card rounded-3xl p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Subir Imagens Personalizadas (PNG / JPG / GIF)
                </h4>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Quer usar seu próprio personagem? Substitua qualquer estado de temperatura abaixo:
                </p>
              </div>
              <button
                onClick={() => {
                  (['cold', 'normal', 'gaming', 'hot'] as MascotMood[]).forEach((m) =>
                    onUpdateCustomMascot(m, undefined)
                  );
                }}
                className="flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent-pink)]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restaurar Padrão
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(['cold', 'normal', 'gaming', 'hot'] as MascotMood[]).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setUploadTargetMood(m);
                    fileInputRef.current?.click();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] border border-[var(--border-soft)] hover:border-[var(--accent-pink)]"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--accent-pink)]" />
                  <span className="truncate">{activePack.moods[m].label}</span>
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-elevated)] px-3 py-2 border border-[var(--border-soft)]">
              <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                Tratamento de fundo para GIF / imagem própria:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'remove-black' as const, label: '✨ Remover Fundo Preto (GIF)' },
                    { id: 'glass-frame' as const, label: '🖼️ Moldura Glass' },
                    { id: 'transparent' as const, label: '💎 Já Transparente' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onChangeCustomMascotBlend(opt.id)}
                    className="rounded-xl px-2.5 py-1 text-[10px] font-extrabold transition"
                    style={{
                      background:
                        customMascotBlend === opt.id
                          ? 'linear-gradient(135deg, var(--accent-cyan), var(--accent-pink))'
                          : 'var(--bg-surface)',
                      color: customMascotBlend === opt.id ? '#161322' : 'var(--text-muted)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        </div>
      )}

      {/* ============ SUB-TAB 2: FAN MODELS ============ */}
      {subTab === 'models' && (
        <ModelGallery
          fans={fans}
          sampleArgb={sampleArgb}
          onApplyModelToAll={onApplyModelToAll}
        />
      )}

      {/* ============ SUB-TAB 3: GAME SYNC ============ */}
      {subTab === 'gamesync' && (
        <GameSyncStudio
          openrgbConnected={openrgbConnected}
          onTriggerGameColor={onTriggerGameColor}
          onRestoreNormalArgb={onRestoreNormalArgb}
        />
      )}

      {/* ============ SUB-TAB 4: SYSTEM, AUTOSTART, PAWNIO & ABOUT ============ */}
      {subTab === 'about' && (
        <div className="space-y-4">
          {/* Top Row: Windows Autostart + PawnIO Kernel Driver */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Start with Windows (Elevated Scheduled Task) */}
            <div className="kawaii-card rounded-3xl p-5 lg:col-span-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="font-display flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                    <Power className="h-4 w-4 text-[var(--accent-mint)]" />
                    Iniciar com o Windows
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Inicia o KiraFan automaticamente ao ligar o PC com permissão de Administrador (via Agendador de Tarefas, sem pedir confirmação UAC toda vez).
                  </p>
                </div>

                <button
                  disabled={autoStartBusy}
                  onClick={() => handleToggleAutoStart(!autoStartEnabled, autoStartMinimized)}
                  className="shrink-0 rounded-2xl px-4 py-2 text-xs font-extrabold transition disabled:opacity-60"
                  style={{
                    background: autoStartEnabled
                      ? 'rgba(142, 245, 203, 0.22)'
                      : 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))',
                    color: autoStartEnabled ? 'var(--accent-mint)' : '#161322',
                    border: autoStartEnabled ? '1px solid rgba(142, 245, 203, 0.5)' : 'none',
                  }}
                >
                  {autoStartBusy ? 'Aplicando...' : autoStartEnabled ? '✓ Ativado' : 'Ativar'}
                </button>
              </div>

              <label className="mt-4 flex cursor-pointer items-center justify-between rounded-2xl bg-[var(--bg-elevated)] px-3.5 py-2.5 border border-[var(--border-soft)]">
                <div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    Iniciar minimizado na bandeja do sistema
                  </div>
                  <div className="text-[10.5px] text-[var(--text-muted)]">
                    Mantém as curvas de fan e temperaturas rodando em segundo plano sem abrir a janela na cara.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoStartMinimized}
                  disabled={autoStartBusy}
                  onChange={(e) => {
                    const nextMin = e.target.checked;
                    setAutoStartMinimized(nextMin);
                    if (autoStartEnabled) {
                      handleToggleAutoStart(true, nextMin);
                    }
                  }}
                  className="h-4 w-4 accent-[var(--accent-pink)]"
                />
              </label>
            </div>

            {/* PawnIO Hardware Driver Card */}
            <div className="kawaii-card rounded-3xl p-5 lg:col-span-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="font-display flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                    {pawnIoStatus.installed ? (
                      <ShieldCheck className="h-4 w-4 text-[var(--accent-mint)]" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-[var(--accent-peach)]" />
                    )}
                    Driver de Hardware (PawnIO)
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    O KiraFan v{APP_VERSION} usa <strong>LibreHardwareMonitor 0.9.6 + PawnIO</strong> — driver assinado WHQL pela Microsoft que funciona junto com <strong>Windows Defender</strong> e <strong>Riot Vanguard</strong> (sem usar o antigo WinRing0).
                  </p>
                </div>

                <span
                  className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold"
                  style={{
                    backgroundColor: pawnIoStatus.installed
                      ? 'rgba(142, 245, 203, 0.2)'
                      : 'rgba(255, 182, 148, 0.2)',
                    color: pawnIoStatus.installed ? 'var(--accent-mint)' : 'var(--accent-peach)',
                  }}
                >
                  {pawnIoStatus.installed ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      {pawnIoStatus.version && pawnIoStatus.version !== 'installed'
                        ? `v${pawnIoStatus.version}`
                        : 'Instalado'}
                    </>
                  ) : (
                    'Não instalado'
                  )}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  disabled={pawnIoBusy}
                  onClick={async () => {
                    if (!window.kirafan) {
                      openUrl('https://pawnio.eu/');
                      return;
                    }
                    setPawnIoBusy(true);
                    try {
                      onNotify('🛡️ Instalando/atualizando driver PawnIO integrado...');
                      const res = await window.kirafan.installPawnIo();
                      if (res.ok) {
                        setPawnIoStatus({ installed: true, version: res.version });
                        onNotify(`✅ PawnIO ${res.version ? `v${res.version} ` : ''}instalado e sensores recarregados!`);
                      } else if (res.openedBrowser) {
                        onNotify('Abrindo site oficial do PawnIO...');
                      } else {
                        onNotify(`⚠️ Falha ao instalar PawnIO: ${res.error || 'verifique permissões'}`);
                      }
                    } finally {
                      setPawnIoBusy(false);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-extrabold text-[#161322] transition hover:opacity-90 disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-cyan), var(--accent-mint))',
                  }}
                >
                  <Download className="h-3.5 w-3.5" />
                  {pawnIoBusy
                    ? 'Instalando PawnIO...'
                    : pawnIoStatus.installed
                      ? 'Reinstalar / Reparar PawnIO Integrado'
                      : 'Instalar PawnIO Integrado'}
                </button>
                <button
                  onClick={() => openUrl('https://pawnio.eu/')}
                  className="flex items-center gap-1 rounded-2xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-bold text-[var(--text-secondary)] border border-[var(--border-soft)] hover:text-[var(--text-primary)]"
                >
                  Site Oficial (pawnio.eu) <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Row: About KiraFan + GitHub Update Checker */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="kawaii-card rounded-3xl p-6 lg:col-span-7">
              <div className="flex items-center gap-3.5">
                <div
                  className="flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg"
                  style={{ background: 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))' }}
                >
                  <Fan className="h-8 w-8 text-[#161322] animate-[fan-spin_6s_linear_infinite]" />
                </div>
                <div>
                  <div className="font-display flex items-center gap-2 text-xl font-bold text-[var(--text-primary)]">
                    KiraFan Studio
                    <span className="rounded-full bg-[var(--accent-pink)]/20 px-2.5 py-0.5 text-xs font-extrabold text-[var(--accent-pink)]">
                      v{APP_VERSION}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Controle de Fans PWM &amp; ARGB com estética Anime / Kawaii para Windows
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-2xl bg-[var(--bg-elevated)] p-3.5 border border-[var(--border-soft)]">
                  <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                    Motor de Hardware &amp; Sensores
                  </div>
                  <div className="mt-1 text-xs font-extrabold text-[var(--text-primary)]">
                    LibreHardwareMonitor 0.9.6 + PawnIO (GPLv2)
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Driver assinado WHQL (namazso/PawnIO) já embutido no instalador — leitura de CPU, GPU, Placa-Mãe e PWM sem conflito com Defender ou Vanguard.
                  </div>
                </div>

                <div className="rounded-2xl bg-[var(--bg-elevated)] p-3.5 border border-[var(--border-soft)]">
                  <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                    Motor ARGB Integrado
                  </div>
                  <div className="mt-1 text-xs font-extrabold text-[var(--text-primary)]">
                    OpenRGB SDK Integrado (GPLv2)
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Controle nativo de placa-mãe, fans ARGB, RAM e periféricos com fila segura sem pisca-pisca.
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  onClick={() => openUrl(GITHUB_REPO_URL)}
                  className="flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold text-[#161322] shadow-md transition hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))' }}
                >
                  <Github className="h-4 w-4" />
                  Abrir Repositório no GitHub
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>

                <button
                  onClick={() => openUrl(GITHUB_RELEASES_URL)}
                  className="flex items-center gap-2 rounded-2xl bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-extrabold text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/40 hover:opacity-90"
                >
                  Ver Downloads / Releases
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Right: Automatic Live Update Checker & 1-Click Installer Card */}
            <div className="kawaii-card flex flex-col justify-between rounded-3xl p-6 lg:col-span-5">
              <div>
                <h4 className="font-display mb-2 flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                  <RefreshCw className="h-4 w-4 text-[var(--accent-cyan)]" />
                  Atualizações Automáticas (GitHub)
                </h4>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  O KiraFan verifica novas versões automaticamente ao abrir o app. Quando houver uma nova release, você atualiza em{' '}
                  <strong>1 clique</strong> sem precisar abrir o navegador nem perder suas curvas e configurações!
                </p>

                <div className="mt-3 rounded-2xl bg-[var(--bg-elevated)] px-3 py-2 text-[11px] font-mono-num text-[var(--text-muted)] truncate">
                  {GITHUB_REPO_URL}
                </div>

                {updateStatus && updateStatus.state === 'downloading' && (
                  <div className="mt-3 rounded-2xl bg-[var(--accent-cyan)]/15 px-3.5 py-2.5 text-xs font-bold text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/35">
                    <div className="mb-1.5 flex justify-between">
                      <span>Baixando v{updateStatus.latestVersion}...</span>
                      <span className="font-mono-num">{updateStatus.progress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${updateStatus.progress}%`,
                          background: 'linear-gradient(90deg, #ff8cc6, #8ce8ff)',
                        }}
                      />
                    </div>
                  </div>
                )}

                {updateStatus && updateStatus.state === 'installing' && (
                  <div className="mt-3 rounded-2xl bg-[var(--accent-mint)]/15 px-3.5 py-2.5 text-xs font-bold text-[var(--accent-mint)] border border-[var(--accent-mint)]/35">
                    Instalando v{updateStatus.latestVersion} e reiniciando automaticamente... ✨
                  </div>
                )}

                {updateStatus && updateStatus.state === 'available' && (
                  <div className="mt-3 rounded-2xl bg-[var(--accent-pink)]/15 px-3.5 py-2.5 text-xs font-bold text-[var(--accent-pink)] border border-[var(--accent-pink)]/35">
                    <div>
                      Nova versão disponível: <strong>v{updateStatus.latestVersion}</strong>! (Atual: v{APP_VERSION})
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        onClick={() => window.kirafan?.downloadAndInstallUpdate()}
                        className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-[#161322]"
                        style={{ background: 'linear-gradient(135deg, #ff8cc6, #8ce8ff)' }}
                      >
                        <Download className="h-3 w-3" /> Baixar e Instalar Agora
                      </button>
                      <button
                        onClick={() => openUrl(updateStatus.releaseUrl || GITHUB_RELEASES_URL)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)]"
                      >
                        Ver no GitHub <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}

                {updateMsg && updateStatus?.state !== 'available' && updateStatus?.state !== 'downloading' && (
                  <div className="mt-3 rounded-2xl bg-[var(--accent-cyan)]/15 px-3.5 py-2.5 text-xs font-bold text-[var(--accent-cyan)] border border-[var(--accent-cyan)]/35">
                    <div>{updateMsg}</div>
                    {latestUrl && (
                      <button
                        onClick={() => openUrl(latestUrl)}
                        className="mt-2 inline-flex items-center gap-1 rounded-xl bg-[var(--accent-cyan)] px-3 py-1 text-[11px] font-extrabold text-[#161322]"
                      >
                        Baixar Atualização <ExternalLink className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <button
                onClick={handleCheckUpdates}
                disabled={checkingUpdate || updateStatus?.state === 'downloading' || updateStatus?.state === 'installing'}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold text-[#161322] transition hover:opacity-90 disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, var(--accent-cyan), var(--accent-mint))' }}
              >
                <RefreshCw className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`} />
                {checkingUpdate ? 'Verificando no GitHub...' : 'Verificar Atualizações Agora'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
