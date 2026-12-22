import React, { useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  Flame,
  Gamepad2,
  Monitor,
  Snowflake,
  Sparkles,
  UserCog,
} from 'lucide-react';
import {
  AvatarPackId,
  ComputedArgbColors,
  CustomMascotBlendMode,
  CustomMascotImages,
  FanConfig,
  FanCurve,
  FanRuntime,
  MascotMood,
  TempSensor,
} from '../types';
import { AVATAR_PACKS, findPreferredSensor, getMascotMood } from '../engine/fanEngine';
import { FanCard } from './FanCard';
import { HardwareControlInfo } from '../window';

interface SceneHeroDashboardProps {
  fans: FanConfig[];
  runtimes: Record<string, FanRuntime>;
  curves: FanCurve[];
  sensors: TempSensor[];
  cpuLoad: number;
  gpuLoad: number;
  computedFanArgb: Record<string, ComputedArgbColors>;
  sampleArgb: ComputedArgbColors;
  globalArgbEnabled: boolean;
  hardwareControls: HardwareControlInfo[];
  useSimulation: boolean;
  isAdmin: boolean;
  temperature: number;
  tempSensorId: string;
  tempSensorLabel: string;
  onChangeTempSensor: (sensorId: string) => void;
  avatarPackId: AvatarPackId;
  customMascots: CustomMascotImages;
  customMascotBlend: CustomMascotBlendMode;
  onUpdateFan: (fan: FanConfig) => void;
  onManualSpeedChange: (fan: FanConfig, speed: number) => void;
  onIdentifyFan: (fanId: string) => void;
  onOpenArgbForFan: (fanId: string) => void;
  onOpenAvatarSettings: () => void;
}

const MOOD_BACKDROPS: Record<MascotMood, string> = {
  cold: './backdrops/bg_cold.jpg',
  normal: './backdrops/bg_normal.jpg',
  gaming: './backdrops/bg_gaming.jpg',
  hot: './backdrops/bg_hot.jpg',
};

const MOOD_DECOR: Record<
  MascotMood,
  { tag: string; items: string[]; particles: string[] }
> = {
  cold: {
    tag: 'Ambiente Gelado · Silêncio Máximo',
    items: ['❄️ Fluxo Suave', '🧊 Modo Silencioso', '🌙 Baixo Consumo'],
    particles: ['❄️', '✦', '❄️', '✧', '❄️'],
  },
  normal: {
    tag: 'Clima Equilibrado · Kawaii Daily',
    items: ['🌸 Curva Balanceada', '✨ ARGB Estável', '💫 Fluxo Ideal'],
    particles: ['🌸', '✦', '🌸', '✧', '🌸'],
  },
  gaming: {
    tag: 'Modo Combate · Resfriamento Ativo',
    items: ['⚡ Boost Térmico', '🎮 Alta Performance', '🌀 Giro Elevado'],
    particles: ['⚡', '✦', '⚡', '✧', '⚡'],
  },
  hot: {
    tag: 'Alerta Térmico · Overdrive Máximo',
    items: ['🔥 Calor Alto', '💨 Exaustão 100%', '⚠️ Checar Curvas'],
    particles: ['🔥', '✦', '🔥', '✧', '🔥'],
  },
};

function toHoloCutoutSrc(jpgPath: string): string {
  return jpgPath.replace(/\.\/mascots\/([^/]+)\.jpg$/i, './mascots/holo/$1.png');
}

export const SceneHeroDashboard: React.FC<SceneHeroDashboardProps> = ({
  fans,
  runtimes,
  curves,
  sensors,
  cpuLoad,
  gpuLoad,
  computedFanArgb,
  sampleArgb,
  globalArgbEnabled,
  hardwareControls,
  useSimulation,
  isAdmin,
  temperature,
  tempSensorId,
  tempSensorLabel,
  onChangeTempSensor,
  avatarPackId,
  customMascots,
  customMascotBlend,
  onUpdateFan,
  onManualSpeedChange,
  onIdentifyFan,
  onOpenArgbForFan,
  onOpenAvatarSettings,
}) => {
  const [previewMood, setPreviewMood] = useState<MascotMood | null>(null);

  const pack = AVATAR_PACKS[avatarPackId] || AVATAR_PACKS.kira;
  const liveMood = getMascotMood(temperature);
  const activeMood = previewMood ?? liveMood;
  const moodData = pack.moods[activeMood];
  const decor = MOOD_DECOR[activeMood];

  const quote = useMemo(() => {
    const idx = Math.floor(temperature / 5) % moodData.quotes.length;
    return moodData.quotes[idx];
  }, [avatarPackId, activeMood, Math.floor(temperature / 5)]);

  const isCustomImg = !!customMascots[activeMood];
  const avatarSrc = customMascots[activeMood] || toHoloCutoutSrc(moodData.img);
  const backdropSrc = MOOD_BACKDROPS[activeMood];

  const cpuSensor = findPreferredSensor(sensors, 'cpu');
  const gpuSensor = findPreferredSensor(sensors, 'gpu');
  const moboSensor = findPreferredSensor(sensors, 'motherboard') || findPreferredSensor(sensors, 'storage');

  return (
    <div className="mx-auto flex max-w-[1480px] flex-col gap-4">
      {/* ============ FULL-WIDTH ILLUSTRATED ANIME HERO SCENE ============ */}
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-[#161226] shadow-[0_18px_48px_rgba(6,4,18,0.55)]">
        {/* Dynamic Temperature-Themed Anime Gaming Room Backdrop */}
        <img
          src={backdropSrc}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 transition-all duration-700"
        />
        {/* Smooth vignette & bottom blend into UI canvas */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(20,16,34,0.82) 0%, rgba(20,16,34,0.38) 38%, rgba(20,16,34,0.58) 72%, rgba(20,16,34,0.88) 100%), linear-gradient(to top, rgba(20,16,34,0.94) 0%, rgba(20,16,34,0.2) 38%, transparent 100%)',
          }}
        />
        {/* Ambient mood glow */}
        <div
          className="pointer-events-none absolute top-1/2 left-[34%] h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-colors duration-700"
          style={{ backgroundColor: `${moodData.accent}28` }}
        />

        {/* Floating Subtle Mood Particles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {decor.particles.map((sym, idx) => (
            <span
              key={idx}
              className="animate-float absolute text-sm opacity-60"
              style={{
                left: `${12 + idx * 18}%`,
                top: `${14 + ((idx * 23) % 58)}%`,
                animationDelay: `${idx * 0.65}s`,
                color: moodData.accent,
              }}
            >
              {sym}
            </span>
          ))}
        </div>

        {/* Hero Foreground Grid: Left Telemetry Widgets + Center-Left Character + Right Speech & Mood */}
        <div className="relative z-10 grid min-h-[345px] grid-cols-1 items-center gap-4 px-6 pt-5 pb-3 lg:grid-cols-12">
          {/* LEFT: Clean Translucent Live Temperature & System HUD Widgets */}
          <div className="hidden space-y-2.5 lg:col-span-3 lg:block">
            <div className="rounded-2xl border border-white/[0.1] bg-[#161326]/70 p-3 backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between text-[10px] font-extrabold tracking-wider uppercase text-[#a99bc4]">
                <span className="flex items-center gap-1">
                  <Activity className="h-3 w-3 text-[#8ce8ff]" /> Sensores Ao Vivo
                </span>
                <button
                  onClick={() => onChangeTempSensor('max')}
                  title="Clique para usar o pico automático entre CPU e GPU"
                  className="rounded-md px-1.5 py-0.5 transition hover:bg-white/10"
                  style={{ color: moodData.accent }}
                >
                  {tempSensorLabel} · {Math.round(temperature)}°C
                </button>
              </div>

              <div className="space-y-2">
                {cpuSensor && (
                  <button
                    onClick={() => onChangeTempSensor(tempSensorId === 'cpu' ? 'max' : 'cpu')}
                    title="Clique para travar avatar e ARGB na temperatura da CPU (clique de novo para Máx CPU/GPU)"
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 transition"
                    style={{
                      backgroundColor:
                        tempSensorId === 'cpu' ? 'rgba(140, 232, 255, 0.14)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${tempSensorId === 'cpu' ? 'rgba(140, 232, 255, 0.45)' : 'transparent'}`,
                    }}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#e2e8f0]">
                      <Cpu className="h-3.5 w-3.5 text-[#8ce8ff]" /> CPU
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-[10px] text-[#94a3b8]">
                        {Math.round(cpuLoad)}%
                      </span>
                      <span className="font-mono-num text-sm font-extrabold text-[#8ce8ff]">
                        {Math.round(cpuSensor.value)}°C
                      </span>
                    </div>
                  </button>
                )}

                {gpuSensor && (
                  <button
                    onClick={() => onChangeTempSensor(tempSensorId === 'gpu' ? 'max' : 'gpu')}
                    title="Clique para travar avatar e ARGB na temperatura da GPU (clique de novo para Máx CPU/GPU)"
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 transition"
                    style={{
                      backgroundColor:
                        tempSensorId === 'gpu' ? 'rgba(255, 140, 198, 0.14)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${tempSensorId === 'gpu' ? 'rgba(255, 140, 198, 0.45)' : 'transparent'}`,
                    }}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#e2e8f0]">
                      <Monitor className="h-3.5 w-3.5 text-[#ff8cc6]" /> GPU
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-[10px] text-[#94a3b8]">
                        {Math.round(gpuLoad)}%
                      </span>
                      <span className="font-mono-num text-sm font-extrabold text-[#ff8cc6]">
                        {Math.round(gpuSensor.value)}°C
                      </span>
                    </div>
                  </button>
                )}

                {moboSensor && (
                  <div className="flex items-center justify-between rounded-xl bg-white/[0.04] px-2.5 py-1.5">
                    <span className="text-xs font-bold text-[#cbd5e1] truncate max-w-[110px]">
                      Placa-Mãe
                    </span>
                    <span className="font-mono-num text-xs font-extrabold text-[#8ef5cb]">
                      {Math.round(moboSensor.value)}°C
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Themed Temperature State Chips */}
            <div className="flex flex-wrap gap-1.5">
              {decor.items.map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-white/[0.09] bg-[#161326]/70 px-2.5 py-1 text-[10px] font-bold text-[#d5c8ec] backdrop-blur-md"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* CENTER: Full-Body Transparent Avatar Standing Inside the Illustrated Room! */}
          <div className="relative flex items-end justify-center self-end lg:col-span-4">
            <div
              onClick={onOpenAvatarSettings}
              title="Clique para trocar o personagem ou ajustar fundo do GIF em Configurações"
              className={`animate-float relative h-[325px] w-[265px] cursor-pointer ${
                isCustomImg && customMascotBlend === 'glass-frame'
                  ? 'overflow-hidden rounded-3xl border-2 bg-[#161326]/70 shadow-2xl'
                  : ''
              }`}
              style={
                isCustomImg && customMascotBlend === 'glass-frame'
                  ? { borderColor: `${moodData.accent}99`, boxShadow: `0 0 28px ${moodData.accent}44` }
                  : undefined
              }
            >
              <img
                src={avatarSrc}
                alt={pack.name}
                className={`h-full w-full transition-all duration-500 ${
                  isCustomImg && customMascotBlend === 'glass-frame'
                    ? 'object-cover'
                    : 'object-contain object-bottom'
                }`}
                style={
                  isCustomImg && customMascotBlend === 'remove-black'
                    ? {
                        mixBlendMode: 'screen',
                        filter: `contrast(1.16) brightness(1.06) drop-shadow(0 0 14px ${moodData.accent}66)`,
                      }
                    : isCustomImg && customMascotBlend === 'glass-frame'
                      ? undefined
                      : {
                          filter: `drop-shadow(0 0 18px ${moodData.accent}55)`,
                        }
                }
              />
            </div>
          </div>

          {/* RIGHT: Temperature Pill + Speech Bubble + Mood Switcher (matching user's screenshot!) */}
          <div className="flex flex-col items-start gap-2.5 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-mono-num rounded-full px-3.5 py-1 text-sm font-extrabold text-[#161322] shadow-lg"
                style={{
                  backgroundColor: moodData.accent,
                  boxShadow: `0 0 18px ${moodData.accent}66`,
                }}
              >
                {Math.round(temperature)} °C
              </span>

              <span className="rounded-full border border-white/10 bg-[#161326]/75 px-3 py-1 text-[11px] font-bold text-[#d8ccf0] backdrop-blur-md">
                {decor.tag}
              </span>

              <button
                onClick={onOpenAvatarSettings}
                title="Trocar avatar em Configurações"
                className="flex items-center gap-1 rounded-full border border-white/10 bg-[#161326]/75 px-2.5 py-1 text-[11px] font-bold text-[#cbbde2] backdrop-blur-md transition hover:border-[var(--accent-pink)] hover:text-[var(--accent-pink)]"
              >
                <UserCog className="h-3 w-3" /> {pack.emoji} {pack.name}
              </button>
            </div>

            {/* Speech Bubble */}
            <div className="flex w-full max-w-md items-center gap-2 rounded-2xl border border-white/[0.12] bg-[#19152a]/80 px-4 py-3 text-xs leading-relaxed text-[#f1e9ff] shadow-lg backdrop-blur-md">
              <span className="flex-1">“{quote}”</span>
            </div>

            {/* 4 Interactive Mood Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'cold' as const, label: 'Frio', icon: Snowflake },
                  { id: 'normal' as const, label: 'Suave', icon: Sparkles },
                  { id: 'gaming' as const, label: 'Game', icon: Gamepad2 },
                  { id: 'hot' as const, label: 'Hot', icon: Flame },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const isCur = activeMood === m.id;
                const ac = pack.moods[m.id].accent;
                return (
                  <button
                    key={m.id}
                    onClick={() => setPreviewMood(previewMood === m.id ? null : m.id)}
                    className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold backdrop-blur-md transition"
                    style={{
                      backgroundColor: isCur ? `${ac}28` : 'rgba(22, 19, 38, 0.72)',
                      border: `1.5px solid ${isCur ? ac : 'rgba(255,255,255,0.1)'}`,
                      color: isCur ? ac : '#b8a9d1',
                      boxShadow: isCur ? `0 0 14px ${ac}44` : 'none',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {m.label}
                  </button>
                );
              })}
              {previewMood && (
                <button
                  onClick={() => setPreviewMood(null)}
                  className="ml-1 text-[11px] font-bold text-[var(--accent-pink)] underline"
                >
                  Ao vivo
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ============ BOTTOM 4-COLUMN HORIZONTAL FAN CARDS ROW ============ */}
      {fans.length === 0 ? (
        <div className="kawaii-card rounded-3xl p-8 text-center">
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            Nenhuma fan controlável detectada ainda
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Clique em <strong>Reiniciar como Admin 🛡️</strong> no topo ou ative o modo <strong>Demo</strong>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {fans.map((fan) => (
            <FanCard
              key={fan.id}
              fan={fan}
              runtime={
                runtimes[fan.id] || {
                  id: fan.id,
                  rpm: 0,
                  pwm: 40,
                  targetPwm: 40,
                  identifying: false,
                }
              }
              curves={curves}
              argbColors={computedFanArgb[fan.id] || sampleArgb}
              argbEnabled={fan.useGlobalArgb ? globalArgbEnabled : fan.argb.enabled}
              hardwareControls={hardwareControls}
              useSimulation={useSimulation}
              isAdmin={isAdmin}
              onUpdateFan={onUpdateFan}
              onManualSpeedChange={onManualSpeedChange}
              onIdentifyFan={onIdentifyFan}
              onOpenArgbForFan={onOpenArgbForFan}
            />
          ))}
        </div>
      )}
    </div>
  );
};
