import React, { useState } from 'react';
import {
  Activity,
  Link2,
  Palette,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import {
  ComputedArgbColors,
  FanConfig,
  FanCurve,
  FanModelId,
  FanRuntime,
  FrameColorId,
} from '../types';
import { FAN_MODEL_CATALOG } from '../data/defaults';
import { FanRenderer } from './FanRenderer';
import { HardwareControlInfo } from '../window';

interface FanCardProps {
  fan: FanConfig;
  runtime: FanRuntime;
  curves: FanCurve[];
  argbColors: ComputedArgbColors;
  argbEnabled: boolean;
  hardwareControls: HardwareControlInfo[];
  useSimulation: boolean;
  isAdmin: boolean;
  onUpdateFan: (updated: FanConfig) => void;
  onManualSpeedChange: (fan: FanConfig, speed: number) => void;
  onIdentifyFan: (fanId: string) => void;
  onOpenArgbForFan: (fanId: string) => void;
}

const FRAME_COLORS: { id: FrameColorId; label: string; swatch: string }[] = [
  { id: 'white', label: 'Branco', swatch: '#f5f4fb' },
  { id: 'black', label: 'Preto', swatch: '#262335' },
  { id: 'pastel-pink', label: 'Sakura', swatch: '#ffd0e8' },
  { id: 'classic-brown', label: 'Noctua', swatch: '#c7b090' },
];

export const FanCard: React.FC<FanCardProps> = ({
  fan,
  runtime,
  curves,
  argbColors,
  argbEnabled,
  hardwareControls,
  useSimulation,
  isAdmin,
  onUpdateFan,
  onManualSpeedChange,
  onIdentifyFan,
  onOpenArgbForFan,
}) => {
  const [editingModel, setEditingModel] = useState(false);
  const modelInfo = FAN_MODEL_CATALOG[fan.model] || FAN_MODEL_CATALOG['aigo-inf32t'];
  const assignedCurve = curves.find((c) => c.id === fan.curveId);
  const boundCtrl = hardwareControls.find((c) => c.id === fan.hardwareControlId);

  return (
    <div className="kawaii-card relative flex flex-col justify-between rounded-3xl p-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h4 className="font-display truncate text-sm font-bold text-[var(--text-primary)]">
              {fan.name}
            </h4>
            {runtime.identifying && (
              <span className="animate-pulse rounded-full bg-[var(--accent-pink)] px-2 py-0.5 text-[10px] font-extrabold text-[#161322]">
                100% TESTE
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
            <span
              className="font-mono-num inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold"
              style={{
                backgroundColor: boundCtrl && !useSimulation
                  ? 'rgba(142, 245, 203, 0.16)'
                  : 'var(--bg-elevated)',
                color: boundCtrl && !useSimulation
                  ? 'var(--accent-mint)'
                  : 'var(--accent-lavender)',
              }}
              title={boundCtrl ? `Conectado a ${boundCtrl.hardware} — ${boundCtrl.name}` : 'Clique na engrenagem para escolher o conector PWM físico'}
            >
              <Link2 className="h-2.5 w-2.5" />
              {boundCtrl && !useSimulation
                ? `${boundCtrl.category === 'gpu' ? 'GPU' : 'Placa'} · ${boundCtrl.name}`
                : useSimulation
                  ? `${fan.location} (Sim)`
                  : 'Sem conector PWM'}
            </span>
            <span className="truncate">
              {modelInfo.brand} {modelInfo.name}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => onOpenArgbForFan(fan.id)}
            title="Cor ARGB desta fan"
            className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--bg-elevated)] transition hover:scale-105"
          >
            <span
              className="h-3.5 w-3.5 rounded-full border border-white/60 shadow-sm"
              style={{
                background: argbEnabled
                  ? `linear-gradient(135deg, ${argbColors.hubHex}, ${argbColors.edgeHex})`
                  : '#3a3550',
              }}
            />
          </button>
          <button
            onClick={() => setEditingModel((v) => !v)}
            title="Configurar modelo e conector PWM real"
            className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition hover:text-[var(--accent-pink)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Visual Animated Fan + Telemetry */}
      <div className="my-2.5 flex items-center justify-between gap-3">
        <button
          onClick={() => setEditingModel(true)}
          title="Clique para trocar o modelo ou conector PWM"
          className="group relative shrink-0 rounded-2xl transition-transform hover:scale-[1.03]"
        >
          <FanRenderer
            model={fan.model}
            frameColor={fan.frameColor}
            rpm={runtime.rpm}
            maxRpm={fan.maxRpm}
            argb={argbColors}
            argbEnabled={argbEnabled}
            size={122}
          />
          <span className="pointer-events-none absolute right-1 bottom-1 rounded-full bg-[#161322]/85 px-2 py-0.5 text-[9px] font-bold text-[var(--accent-pink)] opacity-0 transition group-hover:opacity-100">
            Editar fan
          </span>
        </button>

        {/* RPM + PWM readout */}
        <div className="flex flex-1 flex-col items-end justify-center gap-1.5">
          <div className="text-right">
            <div className="font-mono-num text-2xl font-extrabold leading-none text-[var(--text-primary)]">
              {Math.round(runtime.rpm)}
            </div>
            <div className="mt-0.5 text-[10px] font-bold tracking-wider uppercase text-[var(--text-muted)]">
              {runtime.rpm <= 30 ? 'ZERO RPM 💤' : 'RPM'}
            </div>
          </div>

          <span
            className="font-mono-num rounded-xl px-2.5 py-0.5 text-xs font-extrabold"
            style={{
              backgroundColor: `${argbColors.hubHex}22`,
              color: argbEnabled ? argbColors.hubHex : 'var(--accent-cyan)',
              border: `1px solid ${argbEnabled ? `${argbColors.hubHex}55` : 'var(--border-soft)'}`,
            }}
          >
            {Math.round(runtime.pwm)}% PWM
          </span>

          {/* Mini Action Pills */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => onUpdateFan({ ...fan, paused: !fan.paused })}
              title={fan.paused ? 'Retomar controle' : 'Pausar velocidade atual'}
              className="flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {fan.paused ? <Play className="h-3 w-3 text-[var(--accent-mint)]" /> : <Pause className="h-3 w-3" />}
              {fan.paused ? 'Play' : 'Pausar'}
            </button>
            <button
              onClick={() => onIdentifyFan(fan.id)}
              title="Pulso 100% por 4s para descobrir qual fan física gira"
              className="flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--accent-cyan)]"
            >
              <Wind className="h-3 w-3" />
              Testar
            </button>
          </div>
        </div>
      </div>

      {/* Control Mode Tabs (Curva / Manual / BIOS) */}
      <div className="rounded-2xl bg-[var(--bg-elevated)] p-2.5 border border-[var(--border-soft)]">
        <div className="mb-2 flex items-center justify-between gap-1">
          <div className="flex rounded-xl bg-[var(--bg-surface)] p-0.5 text-[10px] font-bold">
            {(['curve', 'manual', 'bios'] as const).map((m) => (
              <button
                key={m}
                onClick={() => onUpdateFan({ ...fan, mode: m })}
                className="rounded-lg px-2.5 py-1 transition"
                style={{
                  background:
                    fan.mode === m
                      ? 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))'
                      : 'transparent',
                  color: fan.mode === m ? '#161322' : 'var(--text-muted)',
                }}
              >
                {m === 'curve' ? 'Curva' : m === 'manual' ? 'Manual' : 'BIOS'}
              </button>
            ))}
          </div>

          {fan.mode === 'curve' && assignedCurve && (
            <span
              className="flex items-center gap-1 text-[10px] font-bold truncate max-w-[100px]"
              style={{ color: assignedCurve.color }}
            >
              <Activity className="h-3 w-3 shrink-0" />
              {assignedCurve.type.toUpperCase()}
            </span>
          )}
        </div>

        {fan.mode === 'curve' && (
          <select
            value={fan.curveId}
            onChange={(e) => onUpdateFan({ ...fan, curveId: e.target.value })}
            className="w-full rounded-xl bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] border border-[var(--border-soft)] outline-none focus:border-[var(--accent-pink)]"
          >
            {curves.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        {fan.mode === 'manual' && (
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={0}
              max={100}
              value={fan.manualSpeed}
              onChange={(e) => onManualSpeedChange(fan, Number(e.target.value))}
              className="kawaii-slider flex-1"
            />
            <span className="font-mono-num w-10 text-right text-xs font-extrabold text-[var(--accent-pink)]">
              {fan.manualSpeed}%
            </span>
          </div>
        )}

        {fan.mode === 'bios' && (
          <div className="py-1 text-center text-[11px] font-semibold text-[var(--text-muted)]">
            Controle devolvido à BIOS ✨
          </div>
        )}
      </div>

      {/* Inline Customization Popover (Model + Frame + Real PWM Hardware Connector!) */}
      {editingModel && (
        <div className="absolute inset-0 z-30 flex flex-col justify-between overflow-y-auto rounded-3xl bg-[var(--bg-surface)] p-4 border-2 border-[var(--accent-pink)] shadow-2xl">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-display flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 text-[var(--accent-pink)]" />
                Configurar Fan
              </span>
              <button
                onClick={() => setEditingModel(false)}
                className="rounded-lg bg-[var(--bg-elevated)] p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Name */}
            <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Nome
            </label>
            <input
              type="text"
              value={fan.name}
              onChange={(e) => onUpdateFan({ ...fan, name: e.target.value })}
              className="mb-2 w-full rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] border border-[var(--border-soft)] outline-none"
            />

            {/* Real Physical PWM Header Picker! */}
            <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--accent-mint)]">
              Conector Físico PWM (Controle Real)
            </label>
            <select
              value={fan.hardwareControlId || ''}
              onChange={(e) => {
                const ctrlId = e.target.value || undefined;
                const ctrl = hardwareControls.find((c) => c.id === ctrlId);
                onUpdateFan({
                  ...fan,
                  hardwareControlId: ctrlId,
                  hardwareRpmId: ctrl?.matchedRpmId || undefined,
                  location: ctrl ? ctrl.name : fan.location,
                });
              }}
              className="mb-2.5 w-full rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] border border-[var(--accent-mint)]/40 outline-none"
            >
              <option value="">— Nenhum (somente visual / simulação) —</option>
              {hardwareControls.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.category === 'gpu' ? 'GPU' : 'Placa-Mãe'} · {c.name}
                  {typeof c.matchedRpm === 'number' && c.matchedRpm >= 0 ? ` (${c.matchedRpm} RPM)` : ''}
                </option>
              ))}
            </select>
            {!isAdmin && !useSimulation && (
              <p className="mb-2 text-[10px] text-[var(--accent-peach)]">
                Rode como Administrador para listar todos os conectores PWM da placa-mãe.
              </p>
            )}

            {/* Model Picker */}
            <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Modelo Visual ({Object.keys(FAN_MODEL_CATALOG).length} modelos)
            </label>
            <div className="mb-2 grid max-h-36 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
              {(Object.keys(FAN_MODEL_CATALOG) as FanModelId[]).map((mId) => {
                const info = FAN_MODEL_CATALOG[mId];
                const active = fan.model === mId;
                return (
                  <button
                    key={mId}
                    onClick={() =>
                      onUpdateFan({
                        ...fan,
                        model: mId,
                        frameColor: info.defaultFrame,
                      })
                    }
                    className="rounded-xl px-2 py-1 text-left transition"
                    style={{
                      backgroundColor: active ? 'rgba(255, 140, 198, 0.2)' : 'var(--bg-elevated)',
                      border: `1px solid ${active ? 'var(--accent-pink)' : 'var(--border-soft)'}`,
                    }}
                  >
                    <div className="text-[10px] font-extrabold text-[var(--text-primary)] truncate">
                      {info.brand} {info.name}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Frame Color */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {FRAME_COLORS.map((fc) => (
                  <button
                    key={fc.id}
                    onClick={() => onUpdateFan({ ...fan, frameColor: fc.id })}
                    title={fc.label}
                    className="h-5 w-5 rounded-full border-2 transition hover:scale-110"
                    style={{
                      backgroundColor: fc.swatch,
                      borderColor: fan.frameColor === fc.id ? 'var(--accent-pink)' : 'rgba(255,255,255,0.2)',
                    }}
                  />
                ))}
              </div>
              <div className="flex gap-1">
                {([120, 140] as const).map((sz) => (
                  <button
                    key={sz}
                    onClick={() => onUpdateFan({ ...fan, sizeMm: sz })}
                    className="rounded-lg px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: fan.sizeMm === sz ? 'var(--accent-lavender)' : 'var(--bg-elevated)',
                      color: fan.sizeMm === sz ? '#161322' : 'var(--text-muted)',
                    }}
                  >
                    {sz}mm
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex gap-2">
            <button
              onClick={() => {
                setEditingModel(false);
                onOpenArgbForFan(fan.id);
              }}
              className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[var(--bg-elevated)] py-1.5 text-xs font-bold text-[var(--accent-cyan)]"
            >
              <Palette className="h-3.5 w-3.5" /> ARGB
            </button>
            <button
              onClick={() => setEditingModel(false)}
              className="flex-1 rounded-xl py-1.5 text-xs font-extrabold text-[#161322]"
              style={{
                background: 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))',
              }}
            >
              Pronto ✨
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
