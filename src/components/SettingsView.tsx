import React, { useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Fan,
  Gamepad2,
  Github,
  Info,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import {
  AvatarPackId,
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

export type SettingsSubTab = 'avatars' | 'models' | 'gamesync' | 'about';

interface SettingsViewProps {
  initialSubTab?: SettingsSubTab;
  avatarPackId: AvatarPackId;
  customMascots: CustomMascotImages;
  customMascotBlend: CustomMascotBlendMode;
  fans: FanConfig[];
  sampleArgb: ComputedArgbColors;
  openrgbConnected: boolean;
  onSelectAvatarPack: (packId: AvatarPackId) => void;
  onUpdateCustomMascot: (mood: MascotMood, dataUrl?: string) => void;
  onChangeCustomMascotBlend: (mode: CustomMascotBlendMode) => void;
  onApplyModelToAll: (model: FanModelId) => void;
  onTriggerGameColor: (hex: string, label: string, flashHex?: string) => void;
  onRestoreNormalArgb: () => void;
}

const PACK_ORDER: AvatarPackId[] = ['kira', 'capy', 'yumi', 'vexia', 'kageha'];

export const SettingsView: React.FC<SettingsViewProps> = ({
  initialSubTab = 'avatars',
  avatarPackId,
  customMascots,
  customMascotBlend,
  fans,
  sampleArgb,
  openrgbConnected,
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
      if (tag && tag !== APP_VERSION) {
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
            { id: 'about' as const, label: 'Sobre & Atualizações', icon: Info },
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

            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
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

            {/* Custom GIF / Image Background Mode Selector (fixes fake black boxes on GIFs!) */}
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

      {/* ============ SUB-TAB 4: ABOUT & GITHUB UPDATES ============ */}
      {subTab === 'about' && (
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
                  LibreHardwareMonitorLib (C# Bridge v3)
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Leitura real de CPU, GPU, Placa-Mãe e controle PWM com restauração automática para BIOS.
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
                  Controle nativo de placa-mãe, fans ARGB, RAM e periféricos sem pisca-pisca.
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

          {/* Right: Live Update Checker Card */}
          <div className="kawaii-card flex flex-col justify-between rounded-3xl p-6 lg:col-span-5">
            <div>
              <h4 className="font-display mb-2 flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                <RefreshCw className="h-4 w-4 text-[var(--accent-cyan)]" />
                Atualizações via GitHub
              </h4>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Verifique diretamente no repositório oficial do GitHub se há uma nova versão do{' '}
                <strong>KiraFan</strong> disponível para download (novos modelos de fans, novos avatares e o futuro{' '}
                <strong>Modo Holograma Central</strong>!).
              </p>

              <div className="mt-3 rounded-2xl bg-[var(--bg-elevated)] px-3 py-2 text-[11px] font-mono-num text-[var(--text-muted)] truncate">
                {GITHUB_REPO_URL}
              </div>

              {updateMsg && (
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
              disabled={checkingUpdate}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold text-[#161322] transition hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, var(--accent-cyan), var(--accent-mint))' }}
            >
              <RefreshCw className={`h-4 w-4 ${checkingUpdate ? 'animate-spin' : ''}`} />
              {checkingUpdate ? 'Verificando no GitHub...' : 'Verificar Atualizações Agora'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
