import React, { useState } from 'react';
import {
  Activity,
  Cpu,
  Fan,
  Monitor,
  SlidersHorizontal,
  Sparkles,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import {
  AvatarPackId,
  ComputedArgbColors,
  CustomMascotBlendMode,
  CustomMascotImages,
  FanConfig,
  FanCurve,
  FanRuntime,
  KiraFanProfile,
  MascotMood,
  TempSensor,
} from '../types';
import {
  AVATAR_PACKS,
  clamp,
  evaluateCurve,
  findPreferredSensor,
  getMascotMood,
  resolveCurveSensor,
} from '../engine/fanEngine';
import { FanRenderer } from './FanRenderer';

interface HologramDashboardProps {
  fans: FanConfig[];
  runtimes: Record<string, FanRuntime>;
  curves: FanCurve[];
  sensors: TempSensor[];
  cpuLoad: number;
  gpuLoad: number;
  computedFanArgb: Record<string, ComputedArgbColors>;
  sampleArgb: ComputedArgbColors;
  globalArgbEnabled: boolean;
  temperature: number;
  avatarPackId: AvatarPackId;
  customMascots: CustomMascotImages;
  customMascotBlend: CustomMascotBlendMode;
  hologramScanlines: boolean;
  profiles: KiraFanProfile[];
  activeProfileId: string;
  openrgbConnected: boolean;
  onToggleScanlines: () => void;
  onToggleArgbSync: () => void;
  onSelectProfile: (id: string) => void;
  onResetBiosAll: () => void;
  onUpdateFan: (fan: FanConfig) => void;
  onManualSpeedChange: (fan: FanConfig, speed: number) => void;
  onIdentifyFan: (fanId: string) => void;
  onOpenCurves: () => void;
  onOpenAvatarSettings: () => void;
  onOpenModelSettings: () => void;
}

/**
 * Derive transparent cutout PNG path from standard mascot JPG path:
 * './mascots/mascot_normal.jpg' -> './mascots/holo/mascot_normal.png'
 */
function toHoloCutoutSrc(jpgPath: string): string {
  return jpgPath.replace(/\.\/mascots\/([^/]+)\.jpg$/i, './mascots/holo/$1.png');
}

/**
 * Sleek minimal dark-glass Fan Card matching the AAA Hologram Concept mockup!
 * Clean resting state (Fan + Radial RPM/PWM Arc); click anywhere on card to expand Manual/Curve/BIOS controls!
 */
const CleanHoloFanCard: React.FC<{
  fan: FanConfig;
  runtime: FanRuntime;
  argb: ComputedArgbColors;
  argbEnabled: boolean;
  curves: FanCurve[];
  onUpdateFan: (f: FanConfig) => void;
  onManualSpeedChange: (f: FanConfig, speed: number) => void;
  onIdentifyFan: (id: string) => void;
  onOpenModelSettings: () => void;
}> = ({
  fan,
  runtime,
  argb,
  argbEnabled,
  curves,
  onUpdateFan,
  onManualSpeedChange,
  onIdentifyFan,
  onOpenModelSettings,
}) => {
  const [expanded, setExpanded] = useState(false);
  const pct = clamp(Math.round(runtime.pwm), 0, 100);
  const r = 36;
  const circ = 2 * Math.PI * r;
  const arcLen = circ * 0.75;
  const dashOffset = arcLen - (pct / 100) * arcLen;
  const gradId = `holo-arc-${fan.id.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div
      className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#1b192b]/72 px-4 py-3.5 shadow-[0_12px_32px_rgba(6,5,16,0.45)] backdrop-blur-xl transition hover:border-[#8ce8ff]/35"
    >
      {/* Top uppercase header */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Fan className="h-3.5 w-3.5 shrink-0 text-[#8ce8ff]/80" />
          <span className="truncate text-[11px] font-extrabold tracking-wider uppercase text-[#cbd5e1]">
            {fan.name}
          </span>
        </div>
        <button
          onClick={() => setExpanded((v) => !v)}
          title="Ajustar velocidade / curva"
          className="rounded-lg p-1 text-[#94a3b8] transition hover:bg-white/5 hover:text-[#8ce8ff]"
        >
          {expanded ? <X className="h-3.5 w-3.5" /> : <SlidersHorizontal className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Main Clean Row: Fan Left + Bold Radial Arc Gauge Right */}
      <div
        onClick={() => setExpanded((v) => !v)}
        className="flex cursor-pointer items-center justify-between gap-3"
      >
        <FanRenderer
          model={fan.model}
          frameColor={fan.frameColor}
          rpm={runtime.rpm}
          maxRpm={fan.maxRpm}
          argb={argb}
          argbEnabled={argbEnabled}
          size={92}
        />

        <div className="relative flex h-[96px] w-[96px] shrink-0 items-center justify-center">
          <svg viewBox="0 0 92 92" className="h-full w-full -rotate-[225deg]">
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#8ce8ff" />
                <stop offset="100%" stopColor="#ff8cc6" />
              </linearGradient>
            </defs>
            <circle
              cx="46"
              cy="46"
              r={r}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="6.5"
              strokeDasharray={`${arcLen} ${circ}`}
              strokeLinecap="round"
            />
            <circle
              cx="46"
              cy="46"
              r={r}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="6.5"
              strokeDasharray={`${arcLen} ${circ}`}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
              style={{
                transition: 'stroke-dashoffset 0.35s ease',
                filter: 'drop-shadow(0 0 6px rgba(140,232,255,0.45))',
              }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-mono-num text-[17px] font-extrabold leading-none text-white">
              {Math.round(runtime.rpm).toLocaleString('pt-BR')}
            </span>
            <span className="mt-0.5 text-[9px] font-bold tracking-wider text-[#94a3b8]">RPM</span>
            <span className="font-mono-num mt-0.5 text-[10px] font-bold text-[#8ce8ff]">
              {pct}% PWM
            </span>
          </div>
        </div>
      </div>

      {/* Expandable Inline Control Drawer (keeps resting screen ultra-clean!) */}
      {expanded && (
        <div className="mt-3 space-y-2 border-t border-white/[0.08] pt-2.5">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex rounded-lg bg-[#12101f] p-0.5 text-[10px] font-bold">
              {(['curve', 'manual', 'bios'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => onUpdateFan({ ...fan, mode: m })}
                  className="rounded-md px-2 py-0.5 transition"
                  style={{
                    background:
                      fan.mode === m
                        ? 'linear-gradient(135deg, #8ce8ff, #ff8cc6)'
                        : 'transparent',
                    color: fan.mode === m ? '#12101f' : '#94a3b8',
                  }}
                >
                  {m === 'curve' ? 'Curva' : m === 'manual' ? 'Manual' : 'BIOS'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => onIdentifyFan(fan.id)}
                className="flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[10px] font-bold text-[#8ce8ff] hover:bg-white/10"
              >
                <Wind className="h-3 w-3" /> 100%
              </button>
              <button
                onClick={onOpenModelSettings}
                className="rounded-lg bg-white/5 px-2 py-1 text-[10px] font-bold text-[#ff8cc6] hover:bg-white/10"
              >
                Modelo
              </button>
            </div>
          </div>

          {fan.mode === 'manual' && (
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                value={fan.manualSpeed}
                onChange={(e) => onManualSpeedChange(fan, Number(e.target.value))}
                className="kawaii-slider flex-1"
              />
              <span className="font-mono-num w-9 text-right text-[11px] font-extrabold text-[#ff8cc6]">
                {fan.manualSpeed}%
              </span>
            </div>
          )}

          {fan.mode === 'curve' && (
            <select
              value={fan.curveId}
              onChange={(e) => onUpdateFan({ ...fan, curveId: e.target.value })}
              className="w-full rounded-lg bg-[#12101f] px-2 py-1 text-[11px] font-bold text-white border border-white/10 outline-none"
            >
              {curves.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </div>
  );
};

export const HologramDashboard: React.FC<HologramDashboardProps> = ({
  fans,
  runtimes,
  curves,
  sensors,
  cpuLoad,
  gpuLoad,
  computedFanArgb,
  sampleArgb,
  globalArgbEnabled,
  temperature,
  avatarPackId,
  customMascots,
  customMascotBlend,
  hologramScanlines,
  profiles,
  activeProfileId,
  openrgbConnected,
  onToggleScanlines,
  onToggleArgbSync,
  onSelectProfile,
  onResetBiosAll,
  onUpdateFan,
  onManualSpeedChange,
  onIdentifyFan,
  onOpenCurves,
  onOpenAvatarSettings,
  onOpenModelSettings,
}) => {
  const [previewMood, setPreviewMood] = useState<MascotMood | null>(null);

  const pack = AVATAR_PACKS[avatarPackId] || AVATAR_PACKS.kira;
  const liveMood = getMascotMood(temperature);
  const activeMood = previewMood ?? liveMood;
  const moodData = pack.moods[activeMood];

  // Use transparent PNG cutout for true volumetric hologram projection!
  const isCustomImg = !!customMascots[activeMood];
  const holoSrc = customMascots[activeMood] || toHoloCutoutSrc(moodData.img);

  // Distribute fans cleanly like the concept mockup:
  // Left wing: Fan 0 (top), Temperatures card (middle), Fan 2 (bottom)
  // Right wing: Fan 1 (top), Presets card (middle), System Load card (bottom), plus any extra fans smoothly below
  const leftTopFan = fans[0];
  const rightTopFan = fans[1];
  const leftBottomFan = fans[2];
  const extraFans = fans.slice(3);

  const cpuSensor = findPreferredSensor(sensors, 'cpu');
  const gpuSensor = findPreferredSensor(sensors, 'gpu');

  const mainCurve = curves.find((c) => c.type === 'graph') || curves[0];
  const mainCurveSensor = mainCurve ? resolveCurveSensor(mainCurve.sensorId, sensors) : undefined;
  const mainCurveTemp = mainCurveSensor?.value ?? temperature;
  const curveTargetPwm = mainCurve ? evaluateCurve(mainCurve, sensors, curves, {}, {}, 0, false) : 50;

  const buildSmoothWave = (hist: number[]) => {
    const pts = hist.length > 2 ? hist : [44, 46, 45, 48, 47, 46];
    const minV = Math.min(25, ...pts) - 3;
    const maxV = Math.max(85, ...pts) + 3;
    return pts
      .map((v, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * 105;
        const y = 22 - ((v - minV) / Math.max(1, maxV - minV)) * 18;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  // Bottom wide Fan Curve Tuner SVG
  const W = 980;
  const H = 68;
  const tToX = (t: number) => 36 + ((clamp(t, 10, 100) - 10) / 90) * (W - 60);
  const sToY = (s: number) => 52 - (clamp(s, 0, 100) / 100) * 40;
  const sortedPts = mainCurve ? [...mainCurve.points].sort((a, b) => a.temp - b.temp) : [];
  const curveLine = [
    { temp: 10, speed: sortedPts[0]?.speed ?? 20 },
    ...sortedPts,
    { temp: 100, speed: sortedPts[sortedPts.length - 1]?.speed ?? 100 },
  ]
    .map((p) => `${tToX(p.temp)},${sToY(p.speed)}`)
    .join(' ');

  return (
    <div className="mx-auto flex h-full max-w-[1440px] flex-col justify-between gap-4">
      {/* ============ MAIN 3-COLUMN SYMMETRICAL AAA HOLOGRAM STAGE ============ */}
      <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
        {/* LEFT WING (3 cols) */}
        <div className="space-y-3.5 lg:col-span-4 xl:col-span-3">
          {leftTopFan && (
            <CleanHoloFanCard
              fan={leftTopFan}
              runtime={runtimes[leftTopFan.id] || { id: leftTopFan.id, rpm: 0, pwm: 40, targetPwm: 40, identifying: false }}
              argb={computedFanArgb[leftTopFan.id] || sampleArgb}
              argbEnabled={leftTopFan.useGlobalArgb ? globalArgbEnabled : leftTopFan.argb.enabled}
              curves={curves}
              onUpdateFan={onUpdateFan}
              onManualSpeedChange={onManualSpeedChange}
              onIdentifyFan={onIdentifyFan}
              onOpenModelSettings={onOpenModelSettings}
            />
          )}

          {/* TEMPERATURES CARD (matching mockup!) */}
          <div className="rounded-2xl border border-white/[0.09] bg-[#1b192b]/72 px-4 py-3.5 shadow-[0_12px_32px_rgba(6,5,16,0.45)] backdrop-blur-xl">
            <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider uppercase text-[#cbd5e1]">
              <Thermometer className="h-3.5 w-3.5 text-[#8ce8ff]" />
              Temperatures
            </div>
            <div className="space-y-2.5">
              {cpuSensor && (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#e2e8f0]">
                    <Cpu className="h-3.5 w-3.5 text-[#8ce8ff]" />
                    <span>CPU:</span>
                    <span className="font-mono-num font-extrabold text-[#8ce8ff]">
                      {Math.round(cpuSensor.value)}°C
                    </span>
                  </div>
                  <svg width="105" height="24" viewBox="0 0 105 24">
                    <polyline
                      fill="none"
                      stroke="#8ce8ff"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ filter: 'drop-shadow(0 0 4px rgba(140,232,255,0.65))' }}
                      points={buildSmoothWave(cpuSensor.history)}
                    />
                  </svg>
                </div>
              )}

              {gpuSensor && (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#e2e8f0]">
                    <Monitor className="h-3.5 w-3.5 text-[#ff8cc6]" />
                    <span>GPU:</span>
                    <span className="font-mono-num font-extrabold text-[#ff8cc6]">
                      {Math.round(gpuSensor.value)}°C
                    </span>
                  </div>
                  <svg width="105" height="24" viewBox="0 0 105 24">
                    <polyline
                      fill="none"
                      stroke="#ff8cc6"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ filter: 'drop-shadow(0 0 4px rgba(255,140,198,0.65))' }}
                      points={buildSmoothWave(gpuSensor.history)}
                    />
                  </svg>
                </div>
              )}
            </div>
          </div>

          {leftBottomFan && (
            <CleanHoloFanCard
              fan={leftBottomFan}
              runtime={runtimes[leftBottomFan.id] || { id: leftBottomFan.id, rpm: 0, pwm: 40, targetPwm: 40, identifying: false }}
              argb={computedFanArgb[leftBottomFan.id] || sampleArgb}
              argbEnabled={leftBottomFan.useGlobalArgb ? globalArgbEnabled : leftBottomFan.argb.enabled}
              curves={curves}
              onUpdateFan={onUpdateFan}
              onManualSpeedChange={onManualSpeedChange}
              onIdentifyFan={onIdentifyFan}
              onOpenModelSettings={onOpenModelSettings}
            />
          )}
        </div>

        {/* ============ CENTER STAGE: PURE VOLUMETRIC HOLOGRAM PROJECTOR (6 cols) ============ */}
        <div className="group relative flex min-h-[480px] flex-col items-center justify-end lg:col-span-4 xl:col-span-6">
          {/* Deep Volumetric Atmospheric Radial Glow */}
          <div
            className="pointer-events-none absolute top-1/2 left-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[70px] transition-colors duration-700"
            style={{
              background: `radial-gradient(circle, rgba(140,232,255,0.26) 0%, ${moodData.accent}24 45%, transparent 72%)`,
            }}
          />

          {/* Volumetric Upward Hologram Projector Light Cone (Cyan Core + Mood Tint) */}
          <div
            className="pointer-events-none absolute bottom-[58px] left-1/2 h-[410px] w-[360px] -translate-x-1/2 transition-all duration-700"
            style={{
              clipPath: 'polygon(6% 0%, 94% 0%, 74% 100%, 26% 100%)',
              background: `linear-gradient(to top, rgba(140,232,255,0.52) 0%, ${moodData.accent}28 38%, rgba(140,232,255,0.08) 76%, transparent 100%)`,
              filter: 'blur(9px)',
            }}
          />
          {/* Crisp inner bright core beam right above emitter */}
          <div
            className="pointer-events-none absolute bottom-[62px] left-1/2 h-[220px] w-[200px] -translate-x-1/2"
            style={{
              clipPath: 'polygon(14% 0%, 86% 0%, 72% 100%, 28% 100%)',
              background: 'linear-gradient(to top, rgba(215,250,255,0.55) 0%, rgba(140,232,255,0.16) 55%, transparent 100%)',
              filter: 'blur(6px)',
            }}
          />

          {/* BACK LAYER: 3D Sci-Fi Orbital Hologram Rings & Data Ticks (Behind Avatar) */}
          <svg
            viewBox="0 0 420 420"
            className="pointer-events-none absolute top-1/2 left-1/2 h-[390px] w-[390px] -translate-x-1/2 -translate-y-[54%] opacity-70"
          >
            {/* Outer delicate dashed tech orbit */}
            <circle
              cx="210"
              cy="200"
              r="162"
              fill="none"
              stroke="#8ce8ff"
              strokeWidth="1.2"
              strokeDasharray="64 22 14 22"
              opacity="0.55"
              className="holo-orbit-slow"
            />
            {/* Tilted elliptical sci-fi orbital rings */}
            <ellipse
              cx="210"
              cy="210"
              rx="156"
              ry="48"
              fill="none"
              stroke="#8ce8ff"
              strokeWidth="1.4"
              strokeDasharray="90 24 22 24"
              opacity="0.65"
              transform="rotate(-12 210 210)"
            />
            <ellipse
              cx="210"
              cy="218"
              rx="144"
              ry="42"
              fill="none"
              stroke={moodData.accent}
              strokeWidth="1.2"
              strokeDasharray="52 18"
              opacity="0.6"
              transform="rotate(8 210 218)"
            />
            {/* Floating holographic data circles / sparkles */}
            <circle cx="88" cy="112" r="14" fill="none" stroke="#8ce8ff" strokeWidth="1" opacity="0.5" />
            <circle cx="88" cy="112" r="6" fill="#8ce8ff" opacity="0.35" />
            <circle cx="336" cy="148" r="3" fill="#ff8cc6" opacity="0.9" />
            <circle cx="348" cy="245" r="4" fill="#8ce8ff" opacity="0.75" />
            <circle cx="72" cy="252" r="2.5" fill="#ffffff" opacity="0.8" />
          </svg>

          {/* TRUE TRANSPARENT FULL-BODY HOLOGRAPHIC AVATAR (NO DARK BOX!) */}
          <div
            onClick={onOpenAvatarSettings}
            title="Clique para trocar de personagem em Configurações"
            className="holo-avatar-float relative z-10 mb-[36px] flex h-[405px] w-[320px] cursor-pointer items-end justify-center"
          >
            <img
              src={holoSrc}
              alt={pack.name}
              className={`h-full w-full transition-all duration-500 ${
                isCustomImg && customMascotBlend === 'glass-frame'
                  ? 'rounded-3xl border-2 border-[#8ce8ff]/50 object-cover'
                  : 'object-contain'
              }`}
              style={
                isCustomImg && customMascotBlend === 'remove-black'
                  ? {
                      mixBlendMode: 'screen',
                      filter: `contrast(1.18) brightness(1.08) drop-shadow(0 0 12px rgba(140,232,255,0.7))`,
                    }
                  : {
                      filter: hologramScanlines
                        ? `drop-shadow(0 0 8px rgba(140,232,255,0.75)) drop-shadow(0 0 22px ${moodData.accent}88) brightness(1.06) saturate(1.12)`
                        : `drop-shadow(0 0 12px ${moodData.accent}66)`,
                      opacity: hologramScanlines ? 0.91 : 1,
                    }
              }
            />

            {/* Subtle Hologram Scanlines Masked Directly Across Silhouette */}
            {hologramScanlines && (
              <div
                className="holo-scanlines pointer-events-none absolute inset-0 mix-blend-screen opacity-55"
                style={{
                  maskImage: 'radial-gradient(ellipse 68% 84% at 50% 50%, #000 55%, transparent 96%)',
                  WebkitMaskImage: 'radial-gradient(ellipse 68% 84% at 50% 50%, #000 55%, transparent 96%)',
                }}
              />
            )}

            {/* FRONT LAYER: Curved Holographic HUD Ribbon Wrapping IN FRONT of the Character's Waist! */}
            <svg
              viewBox="0 0 340 120"
              className="pointer-events-none absolute bottom-[125px] left-1/2 z-20 w-[335px] -translate-x-1/2 opacity-80"
            >
              <path
                d="M 22 44 Q 170 96 318 44"
                fill="none"
                stroke="#8ce8ff"
                strokeWidth="1.6"
                style={{ filter: 'drop-shadow(0 0 6px #8ce8ff)' }}
              />
              <path
                d="M 42 54 Q 170 100 298 54"
                fill="none"
                stroke={moodData.accent}
                strokeWidth="1.2"
                strokeDasharray="24 10 8 10"
                opacity="0.8"
              />
              {/* Tiny floating translucent HUD glass ticks on left & right */}
              <rect x="34" y="34" width="44" height="22" rx="4" fill="rgba(140,232,255,0.12)" stroke="rgba(140,232,255,0.45)" strokeWidth="0.9" />
              <line x1="40" y1="42" x2="68" y2="42" stroke="#8ce8ff" strokeWidth="1.5" opacity="0.8" />
              <line x1="40" y1="48" x2="60" y2="48" stroke="#ff8cc6" strokeWidth="1.2" opacity="0.7" />

              <rect x="262" y="34" width="44" height="22" rx="4" fill="rgba(255,140,198,0.12)" stroke="rgba(255,140,198,0.45)" strokeWidth="0.9" />
              <line x1="268" y1="42" x2="296" y2="42" stroke="#ff8cc6" strokeWidth="1.5" opacity="0.8" />
              <line x1="268" y1="48" x2="288" y2="48" stroke="#8ce8ff" strokeWidth="1.2" opacity="0.7" />
            </svg>
          </div>

          {/* 3D METALLIC HOLOGRAM PROJECTOR PEDESTAL (Multi-layered matching mockup!) */}
          <div className="relative z-10 -mt-10 flex flex-col items-center">
            {/* Soft floor shadow beneath pedestal */}
            <div className="absolute -bottom-3 h-10 w-72 rounded-[50%] bg-black/65 blur-xl" />

            {/* Lower metallic base ring */}
            <div
              className="relative flex h-16 w-64 items-start justify-center rounded-[50%] border border-white/15 pt-1.5 shadow-2xl"
              style={{
                background: 'linear-gradient(180deg, #3c3a57 0%, #1c1a2e 55%, #12101f 100%)',
                boxShadow: '0 14px 36px rgba(0,0,0,0.75), inset 0 2px 6px rgba(255,255,255,0.18)',
              }}
            >
              {/* Inner recessed emitter plate */}
              <div
                className="relative h-9 w-52 rounded-[50%] border border-[#8ce8ff]/60"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 50%, #ffffff 0%, #c8f7ff 28%, #8ce8ff 62%, rgba(140,232,255,0.2) 100%)',
                  boxShadow: `0 0 32px #8ce8ff, 0 0 60px ${moodData.accent}66`,
                }}
              />
              {/* 5 crisp glowing perimeter indicator lights along the front metallic bevel */}
              <span className="absolute bottom-2.5 left-10 h-1.5 w-1.5 rounded-full bg-[#8ce8ff] shadow-[0_0_6px_#8ce8ff]" />
              <span className="absolute bottom-1.5 left-20 h-1.5 w-1.5 rounded-full bg-[#ff8cc6] shadow-[0_0_6px_#ff8cc6]" />
              <span className="absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_#fff]" />
              <span className="absolute right-20 bottom-1.5 h-1.5 w-1.5 rounded-full bg-[#ff8cc6] shadow-[0_0_6px_#ff8cc6]" />
              <span className="absolute right-10 bottom-2.5 h-1.5 w-1.5 rounded-full bg-[#8ce8ff] shadow-[0_0_6px_#8ce8ff]" />
            </div>
          </div>

          {/* Whisper-subtle Hover-Only Mood Preview Dots (Zero Clutter at Rest!) */}
          <div className="z-20 mt-2 flex items-center gap-1.5 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <span className="text-[10px] font-bold text-[#94a3b8] mr-1">
              {pack.emoji} {pack.name} · {Math.round(temperature)}°C
            </span>
            {(['cold', 'normal', 'gaming', 'hot'] as MascotMood[]).map((m) => (
              <button
                key={m}
                onClick={() => setPreviewMood(previewMood === m ? null : m)}
                className="rounded-lg bg-[#1b192b]/90 px-2 py-0.5 text-[10px] font-bold border transition"
                style={{
                  borderColor: activeMood === m ? pack.moods[m].accent : 'rgba(255,255,255,0.1)',
                  color: activeMood === m ? pack.moods[m].accent : '#94a3b8',
                }}
              >
                {m === 'cold' ? '❄️' : m === 'normal' ? '✨' : m === 'gaming' ? '🎮' : '🔥'}
              </button>
            ))}
          </div>
        </div>

        {/* RIGHT WING (3 cols) */}
        <div className="space-y-3.5 lg:col-span-4 xl:col-span-3">
          {rightTopFan && (
            <CleanHoloFanCard
              fan={rightTopFan}
              runtime={runtimes[rightTopFan.id] || { id: rightTopFan.id, rpm: 0, pwm: 40, targetPwm: 40, identifying: false }}
              argb={computedFanArgb[rightTopFan.id] || sampleArgb}
              argbEnabled={rightTopFan.useGlobalArgb ? globalArgbEnabled : rightTopFan.argb.enabled}
              curves={curves}
              onUpdateFan={onUpdateFan}
              onManualSpeedChange={onManualSpeedChange}
              onIdentifyFan={onIdentifyFan}
              onOpenModelSettings={onOpenModelSettings}
            />
          )}

          {/* PRESETS CARD (2x2 clean grid + Sync ARGB toggle matching mockup!) */}
          <div className="rounded-2xl border border-white/[0.09] bg-[#1b192b]/72 px-4 py-3.5 shadow-[0_12px_32px_rgba(6,5,16,0.45)] backdrop-blur-xl">
            <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider uppercase text-[#cbd5e1]">
              <Sparkles className="h-3.5 w-3.5 text-[#ff8cc6]" />
              Presets
            </div>
            <div className="grid grid-cols-2 gap-2">
              {profiles.slice(0, 3).map((p) => {
                const active = p.id === activeProfileId;
                return (
                  <button
                    key={p.id}
                    onClick={() => onSelectProfile(p.id)}
                    className="rounded-full py-1.5 px-2 text-xs font-bold transition truncate"
                    style={{
                      backgroundColor: active ? 'rgba(140,232,255,0.16)' : 'rgba(255,255,255,0.04)',
                      border: `1px solid ${active ? '#8ce8ff' : 'rgba(255,255,255,0.08)'}`,
                      color: active ? '#8ce8ff' : '#cbd5e1',
                      boxShadow: active ? '0 0 12px rgba(140,232,255,0.22)' : 'none',
                    }}
                  >
                    {p.name.split(' ')[0]}
                  </button>
                );
              })}
              <button
                onClick={onResetBiosAll}
                className="rounded-full border border-white/[0.08] bg-white/[0.04] py-1.5 px-2 text-xs font-bold text-[#cbd5e1] transition hover:border-[#ff8cc6]/50 hover:text-[#ff8cc6]"
              >
                Auto BIOS
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs font-bold text-[#cbd5e1]">
              <span>Sync ARGB</span>
              <button
                onClick={onToggleArgbSync}
                title={openrgbConnected ? 'OpenRGB conectado — clique para abrir Estúdio ARGB' : 'Abrir Estúdio ARGB'}
                className="relative h-5 w-10 rounded-full transition"
                style={{
                  background: openrgbConnected
                    ? 'linear-gradient(135deg, #8ce8ff, #ff8cc6)'
                    : 'rgba(255,255,255,0.14)',
                }}
              >
                <span
                  className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all"
                  style={{ left: openrgbConnected ? '22px' : '2px' }}
                />
              </button>
            </div>
          </div>

          {/* SYSTEM LOAD CARD (matching mockup!) */}
          <div className="rounded-2xl border border-white/[0.09] bg-[#1b192b]/72 px-4 py-3.5 shadow-[0_12px_32px_rgba(6,5,16,0.45)] backdrop-blur-xl">
            <div className="mb-2.5 flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider uppercase text-[#cbd5e1]">
              <Monitor className="h-3.5 w-3.5 text-[#8ce8ff]" />
              System Load
            </div>

            <div className="space-y-2.5">
              <div>
                <div className="mb-1 flex justify-between text-xs font-bold">
                  <span className="text-[#cbd5e1]">CPU Load:</span>
                  <span className="font-mono-num text-[#8ce8ff]">{Math.round(cpuLoad)}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#8ce8ff] to-[#60a5fa] transition-all duration-500"
                    style={{ width: `${clamp(cpuLoad, 2, 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs font-bold">
                  <span className="text-[#cbd5e1]">GPU Load:</span>
                  <span className="font-mono-num text-[#ff8cc6]">{Math.round(gpuLoad)}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#c79eff] to-[#ff8cc6] transition-all duration-500"
                    style={{ width: `${clamp(gpuLoad, 2, 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs font-bold text-[#cbd5e1]">
                <span>Hologram Scan</span>
                <button
                  onClick={onToggleScanlines}
                  className="relative h-5 w-10 rounded-full transition"
                  style={{
                    background: hologramScanlines
                      ? 'linear-gradient(135deg, #8ce8ff, #38bdf8)'
                      : 'rgba(255,255,255,0.14)',
                  }}
                >
                  <span
                    className="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all"
                    style={{ left: hologramScanlines ? '22px' : '2px' }}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Extra real fans strip (if user has 4+ detected fans, e.g., RTX 5060 GPU card!) */}
      {extraFans.length > 0 && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {extraFans.map((fan) => (
            <CleanHoloFanCard
              key={fan.id}
              fan={fan}
              runtime={runtimes[fan.id] || { id: fan.id, rpm: 0, pwm: 40, targetPwm: 40, identifying: false }}
              argb={computedFanArgb[fan.id] || sampleArgb}
              argbEnabled={fan.useGlobalArgb ? globalArgbEnabled : fan.argb.enabled}
              curves={curves}
              onUpdateFan={onUpdateFan}
              onManualSpeedChange={onManualSpeedChange}
              onIdentifyFan={onIdentifyFan}
              onOpenModelSettings={onOpenModelSettings}
            />
          ))}
        </div>
      )}

      {/* ============ BOTTOM FULL-WIDTH FAN CURVE TUNER (matching mockup!) ============ */}
      {mainCurve && (
        <div
          onClick={onOpenCurves}
          title="Clique para editar os pontos da curva"
          className="cursor-pointer rounded-2xl border border-white/[0.09] bg-[#1b192b]/72 px-5 py-3 shadow-[0_12px_32px_rgba(6,5,16,0.45)] backdrop-blur-xl transition hover:border-[#8ce8ff]/40"
        >
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider uppercase text-[#cbd5e1]">
              <Activity className="h-3.5 w-3.5 text-[#ff8cc6]" />
              Fan Curve Tuner
            </span>
            <span className="font-mono-num text-xs font-bold text-[#94a3b8]">
              Alvo Atual:{' '}
              <strong className="text-[#8ce8ff]">{Math.round(curveTargetPwm)}%</strong> em{' '}
              <strong className="text-[#ff8cc6]">{Math.round(mainCurveTemp)}°C</strong>
            </span>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="h-16 w-full">
            <defs>
              <linearGradient id="holoTunerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ff8cc6" />
                <stop offset="48%" stopColor="#c79eff" />
                <stop offset="100%" stopColor="#8ce8ff" />
              </linearGradient>
              <linearGradient id="holoTunerArea" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#8ce8ff" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#8ce8ff" stopOpacity="0" />
              </linearGradient>
            </defs>

            {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((t) => (
              <g key={t}>
                <line
                  x1={tToX(t)}
                  y1={8}
                  x2={tToX(t)}
                  y2={52}
                  stroke="rgba(255,255,255,0.06)"
                />
                <text x={tToX(t)} y={64} textAnchor="middle" fill="#64748b" fontSize="9.5" fontWeight="700">
                  {t}
                </text>
              </g>
            ))}

            <polygon
              points={`${tToX(10)},52 ${curveLine} ${tToX(100)},52`}
              fill="url(#holoTunerArea)"
            />

            <polyline
              points={curveLine}
              fill="none"
              stroke="url(#holoTunerGrad)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ filter: 'drop-shadow(0 0 6px rgba(140,232,255,0.5))' }}
            />

            {sortedPts.map((p, idx) => (
              <circle
                key={idx}
                cx={tToX(p.temp)}
                cy={sToY(p.speed)}
                r="5"
                fill="#161322"
                stroke={idx === 0 ? '#ff8cc6' : '#8ce8ff'}
                strokeWidth="2.5"
              />
            ))}

            {/* Glowing Live Temperature Ring */}
            <circle cx={tToX(mainCurveTemp)} cy={sToY(curveTargetPwm)} r="10" fill="#c79eff" opacity="0.25" />
            <circle
              cx={tToX(mainCurveTemp)}
              cy={sToY(curveTargetPwm)}
              r="5"
              fill="#ffffff"
              stroke="#c79eff"
              strokeWidth="2.5"
            />
          </svg>
        </div>
      )}
    </div>
  );
};
