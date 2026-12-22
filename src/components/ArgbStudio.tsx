import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Link2,
  Palette,
  Power,
  RefreshCw,
  Send,
  Sparkles,
  Unlink,
  Zap,
} from 'lucide-react';
import {
  ArgbEffectId,
  ArgbSettings,
  ComputedArgbColors,
  FanConfig,
  FanRuntime,
  OpenRGBDevice,
} from '../types';
import { KAWAII_ARGB_PALETTES } from '../data/defaults';
import { getMascotMood, TEMP_REACTIVE_BANDS } from '../engine/fanEngine';
import { FanRenderer } from './FanRenderer';

interface ArgbStudioProps {
  fans: FanConfig[];
  runtimes: Record<string, FanRuntime>;
  globalArgb: ArgbSettings;
  computedFanArgb: Record<string, ComputedArgbColors>;
  focusedFanId: string | null;
  onSelectFocusFan: (fanId: string | null) => void;
  onSyncAllFansToGlobal: () => void;
  onUpdateGlobalArgb: (next: ArgbSettings) => void;
  onUpdateFan: (fan: FanConfig) => void;
  mascotTemp: number;
  mascotSensorName: string;
  mascotTempSensorId: string;
  onChangeTempSensor: (sensorId: string) => void;
  openrgbConnected: boolean;
  openrgbDevices: OpenRGBDevice[];
  openrgbError: string | null;
  enabledOpenRgbDeviceIds: Record<number, boolean>;
  zoneColors: Record<string, string>; // key: `${devId}:${zoneId}` -> hex
  onToggleOpenRgbDevice: (deviceId: number, enabled: boolean) => void;
  onChangeZoneColor: (deviceId: number, zoneId: number, hex: string) => void;
  onApplyArgbToHardware: () => void;
  onResizeZone: (deviceId: number, zoneId: number, newSize: number) => void;
  onConnectOpenRgb: (host: string, port: number) => void;
  onDisconnectOpenRgb: () => void;
}

const EFFECTS: { id: ArgbEffectId; label: string; desc: string; icon: string }[] = [
  { id: 'solid', label: 'Cor Sólida', desc: 'Cor fixa estável (ou individual por zona)', icon: '✨' },
  { id: 'dual-split', label: 'Dual Split (2 Cores)', desc: 'Cor 1 no Header 1 / IO Cover + Cor 2 no Header 2 / PCB', icon: '💎' },
  { id: 'breathing', label: 'Respiração Hardware', desc: 'Pulso luminoso nativo 60 FPS na placa-mãe e RAM', icon: '🫧' },
  { id: 'rainbow', label: 'Rainbow Hardware', desc: 'Arco-íris nativo 60 FPS sem piscar o SMBus', icon: '🌈' },
  { id: 'aurora', label: 'Aurora / Água / Onda', desc: 'Efeito fluido nativo (Water / Wave / Chase Fade)', icon: '🌌' },
  { id: 'temp-reactive', label: 'Reativo à Temp', desc: 'Azul (<45°) → Rosa (45–63°) → Laranja (64–77°) → Vermelho (78°+)', icon: '🌡️' },
];

export const ArgbStudio: React.FC<ArgbStudioProps> = ({
  fans,
  runtimes,
  globalArgb,
  computedFanArgb,
  focusedFanId,
  onSelectFocusFan,
  onSyncAllFansToGlobal,
  onUpdateGlobalArgb,
  onUpdateFan,
  mascotTemp,
  mascotSensorName,
  mascotTempSensorId,
  onChangeTempSensor,
  openrgbConnected,
  openrgbDevices,
  openrgbError,
  enabledOpenRgbDeviceIds,
  zoneColors,
  onToggleOpenRgbDevice,
  onChangeZoneColor,
  onApplyArgbToHardware,
  onResizeZone,
  onConnectOpenRgb,
  onDisconnectOpenRgb,
}) => {
  const [host, setHost] = useState('127.0.0.1');
  const [port, setPort] = useState(6742);
  const [connecting, setConnecting] = useState(false);

  const selectedFan = focusedFanId ? fans.find((f) => f.id === focusedFanId) || null : null;
  const activeSettings: ArgbSettings =
    selectedFan && !selectedFan.useGlobalArgb ? selectedFan.argb : globalArgb;

  const applySettings = (patch: Partial<ArgbSettings>) => {
    if (selectedFan) {
      onUpdateFan({
        ...selectedFan,
        useGlobalArgb: false,
        argb: { ...selectedFan.argb, ...patch },
      });
    } else {
      onUpdateGlobalArgb({ ...globalArgb, ...patch });
    }
  };

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await onConnectOpenRgb(host, port);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Visual Preview of Your Real Fans */}
      {fans.length > 0 && (
        <div className="kawaii-card rounded-3xl p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                <Palette className="h-4 w-4 text-[var(--accent-pink)]" />
                Preview Visual das Suas Fans
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Escolha a cor abaixo e clique em <strong>Aplicar no PC</strong> para enviar de forma estável (sem piscar).
              </p>
            </div>
            <button
              onClick={onSyncAllFansToGlobal}
              className="rounded-xl px-3 py-1.5 text-xs font-extrabold transition"
              style={{
                background: !selectedFan
                  ? 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))'
                  : 'var(--bg-elevated)',
                color: !selectedFan ? '#161322' : 'var(--text-secondary)',
              }}
            >
              ✨ Sincronizar Todas ({fans.length})
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {fans.map((f) => {
              const rt = runtimes[f.id] || { rpm: 1100, pwm: 50 };
              const colors = computedFanArgb[f.id] || {
                hubHex: '#ff8cc6',
                edgeHex: '#8ce8ff',
                bladeHex: '#c79eff',
                hubRgb: { r: 255, g: 140, b: 198 },
                edgeRgb: { r: 140, g: 232, b: 255 },
              };
              const isSel = focusedFanId === f.id;
              const enabled = f.useGlobalArgb ? globalArgb.enabled : f.argb.enabled;
              return (
                <button
                  key={f.id}
                  onClick={() => onSelectFocusFan(isSel ? null : f.id)}
                  className="flex flex-col items-center rounded-2xl p-2.5 transition"
                  style={{
                    backgroundColor: isSel ? 'rgba(255, 140, 198, 0.16)' : 'var(--bg-elevated)',
                    border: `1.5px solid ${isSel ? 'var(--accent-pink)' : 'transparent'}`,
                  }}
                >
                  <FanRenderer
                    model={f.model}
                    frameColor={f.frameColor}
                    rpm={rt.rpm}
                    maxRpm={f.maxRpm}
                    argb={colors}
                    argbEnabled={enabled}
                    size={88}
                  />
                  <span className="mt-1.5 w-full truncate text-center text-[11px] font-extrabold text-[var(--text-primary)]">
                    {f.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Controls + Real Hardware Per-Zone OpenRGB Panel */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Color Picker & Palettes */}
        <div className="kawaii-card rounded-3xl p-5 lg:col-span-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-base font-bold text-[var(--text-primary)]">
                {selectedFan ? `Cor Visual: ${selectedFan.name}` : 'Cor Global das Fans & LEDs'}
              </h4>
            </div>

            <button
              onClick={() => applySettings({ enabled: !activeSettings.enabled })}
              className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition"
              style={{
                backgroundColor: activeSettings.enabled ? 'rgba(142, 245, 203, 0.2)' : 'var(--bg-elevated)',
                color: activeSettings.enabled ? 'var(--accent-mint)' : 'var(--text-muted)',
                border: `1px solid ${activeSettings.enabled ? 'var(--accent-mint)' : 'var(--border-soft)'}`,
              }}
            >
              <Power className="h-3.5 w-3.5" />
              {activeSettings.enabled ? 'LEDs Ligados' : 'LEDs Desligados'}
            </button>
          </div>

          {/* Paletas */}
          <div className="mb-4">
            <label className="mb-2 block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Paletas Kawaii Prontas ✨
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {KAWAII_ARGB_PALETTES.map((pal) => (
                <button
                  key={pal.name}
                  onClick={() =>
                    applySettings({
                      enabled: true,
                      effect: pal.effect,
                      primaryColor: pal.primary,
                      secondaryColor: pal.secondary,
                    })
                  }
                  className="flex items-center gap-2 rounded-2xl bg-[var(--bg-elevated)] px-2.5 py-2 text-left border border-[var(--border-soft)] transition hover:border-[var(--accent-pink)]"
                >
                  <span
                    className="h-5 w-5 shrink-0 rounded-full border border-white/60 shadow-sm"
                    style={{ background: `linear-gradient(135deg, ${pal.primary}, ${pal.secondary})` }}
                  />
                  <span className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                    {pal.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Dual Color Pickers + Brightness */}
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">Cor Principal</div>
                <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                  {activeSettings.primaryColor.toUpperCase()}
                </div>
              </div>
              <input
                type="color"
                value={activeSettings.primaryColor}
                onChange={(e) => applySettings({ primaryColor: e.target.value })}
                className="h-9 w-12 cursor-pointer rounded-xl border-0 bg-transparent"
              />
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">Cor Secundária / Borda</div>
                <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                  {activeSettings.secondaryColor.toUpperCase()}
                </div>
              </div>
              <input
                type="color"
                value={activeSettings.secondaryColor}
                onChange={(e) => applySettings({ secondaryColor: e.target.value })}
                className="h-9 w-12 cursor-pointer rounded-xl border-0 bg-transparent"
              />
            </div>
          </div>

          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <div className="mb-1.5 flex justify-between text-xs font-bold">
                <span>Brilho dos LEDs</span>
                <span className="font-mono-num text-[var(--accent-pink)]">{activeSettings.brightness}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={activeSettings.brightness}
                onChange={(e) => applySettings({ brightness: Number(e.target.value) })}
                className="kawaii-slider w-full"
              />
            </div>

            <div className="rounded-2xl bg-[var(--bg-elevated)] px-3.5 py-2.5">
              <div className="mb-1.5 flex justify-between text-xs font-bold">
                <span>Velocidade do Efeito</span>
                <span className="font-mono-num text-[var(--accent-cyan)]">{activeSettings.speed}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={activeSettings.speed}
                onChange={(e) => applySettings({ speed: Number(e.target.value) })}
                className="kawaii-slider w-full"
              />
            </div>
          </div>

          {/* Effect Mode (Visual + Safe Static Hardware) */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {EFFECTS.map((ef) => {
              const active = activeSettings.effect === ef.id;
              return (
                <button
                  key={ef.id}
                  onClick={() => applySettings({ effect: ef.id })}
                  className="rounded-2xl p-2 text-left transition"
                  style={{
                    backgroundColor: active ? 'rgba(255, 140, 198, 0.16)' : 'var(--bg-elevated)',
                    border: `1.5px solid ${active ? 'var(--accent-pink)' : 'transparent'}`,
                  }}
                >
                  <div className="text-[11px] font-extrabold text-[var(--text-primary)]">
                    {ef.icon} {ef.label}
                  </div>
                  <div className="mt-0.5 text-[9.5px] leading-snug text-[var(--text-muted)]">
                    {ef.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Temperature-Reactive Band Status & Sensor Selector */}
          {activeSettings.effect === 'temp-reactive' && (() => {
            const currentBand = getMascotMood(mascotTemp);
            const bandInfo = TEMP_REACTIVE_BANDS[currentBand];
            return (
              <div className="mt-3 rounded-2xl border border-white/10 bg-[var(--bg-elevated)] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full shadow-md"
                      style={{
                        backgroundColor: bandInfo.hex,
                        boxShadow: `0 0 10px ${bandInfo.hex}`,
                      }}
                    />
                    <span className="text-[11px] font-extrabold text-[var(--text-primary)]">
                      Agora: {Math.round(mascotTemp)}°C ({mascotSensorName}) · {bandInfo.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {([
                      { id: 'max', label: 'Máx CPU/GPU' },
                      { id: 'cpu', label: 'CPU' },
                      { id: 'gpu', label: 'GPU' },
                    ] as const).map((opt) => {
                      const isSel = mascotTempSensorId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => onChangeTempSensor(opt.id)}
                          className="rounded-lg px-2 py-0.5 text-[10px] font-extrabold transition"
                          style={{
                            backgroundColor: isSel ? 'rgba(140, 232, 255, 0.2)' : 'var(--bg-surface)',
                            color: isSel ? '#8ce8ff' : 'var(--text-muted)',
                            border: `1px solid ${isSel ? 'rgba(140, 232, 255, 0.5)' : 'transparent'}`,
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['cold', 'normal', 'gaming', 'hot'] as const).map((m) => {
                    const b = TEMP_REACTIVE_BANDS[m];
                    const isNow = currentBand === m;
                    return (
                      <div
                        key={m}
                        className="flex flex-col items-center rounded-xl px-1.5 py-1.5 text-center transition"
                        style={{
                          backgroundColor: isNow ? `${b.hex}24` : 'var(--bg-surface)',
                          border: `1.5px solid ${isNow ? b.hex : 'transparent'}`,
                        }}
                      >
                        <span
                          className="mb-1 h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: b.hex, boxShadow: isNow ? `0 0 8px ${b.hex}` : 'none' }}
                        />
                        <span className="text-[10px] font-extrabold text-[var(--text-primary)]">{b.label}</span>
                        <span className="font-mono-num text-[9px] text-[var(--text-muted)]">{b.range}</span>
                      </div>
                    );
                  })}
                </div>
                {selectedFan && (
                  <p className="mt-2 text-[10px] text-[var(--accent-peach)]">
                    Dica: você está editando apenas <strong>{selectedFan.name}</strong>. Clique em{' '}
                    <button onClick={onSyncAllFansToGlobal} className="underline font-extrabold">
                      Sincronizar Todas
                    </button>{' '}
                    para aplicar nos LEDs reais do PC via OpenRGB.
                  </p>
                )}
              </div>
            );
          })()}
        </div>

        {/* Right: Real Hardware OpenRGB Per-Zone Controller (Zero Flicker!) */}
        <div className="kawaii-card flex flex-col justify-between rounded-3xl p-5 lg:col-span-6">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h4 className="font-display flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
                <Zap className="h-4 w-4 text-[var(--accent-cyan)]" />
                Zonas ARGB Reais do PC (OpenRGB)
              </h4>
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                style={{
                  backgroundColor: openrgbConnected
                    ? 'rgba(142, 245, 203, 0.2)'
                    : 'rgba(255, 182, 148, 0.18)',
                  color: openrgbConnected ? 'var(--accent-mint)' : 'var(--accent-peach)',
                }}
              >
                {openrgbConnected ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Conectado
                  </>
                ) : (
                  'Desconectado'
                )}
              </span>
            </div>

            {/* SMBus Safety Warning */}
            <div className="mb-3 flex items-start gap-2 rounded-2xl bg-[var(--accent-peach)]/12 px-3 py-2 text-[11px] text-[var(--accent-peach)] border border-[var(--accent-peach)]/30">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <strong>Importante:</strong> feche softwares concorrentes de RGB da placa-mãe (Polychrome,
                Armoury Crate, Mystic Light, GCC) antes de usar o OpenRGB para evitar conflito na memória RAM.
              </span>
            </div>

            {/* Connection Row */}
            <div className="mb-3 flex gap-2">
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="127.0.0.1"
                className="font-mono-num flex-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] border border-[var(--border-soft)] outline-none"
              />
              <input
                type="number"
                value={port}
                onChange={(e) => setPort(Number(e.target.value))}
                className="font-mono-num w-20 rounded-xl bg-[var(--bg-elevated)] px-2.5 py-2 text-xs font-bold text-[var(--text-primary)] border border-[var(--border-soft)] outline-none"
              />
              {openrgbConnected ? (
                <button
                  onClick={onDisconnectOpenRgb}
                  className="flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-bold text-[var(--accent-hot)]"
                >
                  <Unlink className="h-3.5 w-3.5" /> Sair
                </button>
              ) : (
                <button
                  onClick={handleConnect}
                  disabled={connecting}
                  className="flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-extrabold text-[#161322] transition hover:opacity-90"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-cyan), var(--accent-lavender))',
                  }}
                >
                  {connecting ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  Conectar
                </button>
              )}
            </div>

            {openrgbError && (
              <div className="mb-3 rounded-2xl bg-[var(--accent-hot)]/15 px-3 py-2 text-[11px] font-semibold text-[var(--accent-hot)] border border-[var(--accent-hot)]/30">
                {openrgbError}
              </div>
            )}

            {/* Detected Devices & REAL Zones (Addressable RGB 1, 2, IO Cover, PCH Heatsink, RAM) */}
            {openrgbConnected ? (
              <div className="space-y-3">
                <button
                  onClick={onApplyArgbToHardware}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold text-[#161322] shadow-lg transition hover:opacity-90"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-pink), var(--accent-cyan))',
                  }}
                >
                  <Send className="h-4 w-4" />
                  Aplicar Efeito e Cores no PC ✨
                </button>

                <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {openrgbDevices.map((dev) => {
                    const isRam = dev.type === 'DRAM' || /ram|dram|ddr|vengeance|trident|fury|xpg|t-force/i.test(dev.name);
                    const isEnabled = enabledOpenRgbDeviceIds[dev.id] ?? !isRam;

                    return (
                      <div
                        key={dev.id}
                        className="rounded-2xl bg-[var(--bg-elevated)] p-3 border border-[var(--border-soft)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex cursor-pointer items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={isEnabled}
                              onChange={(e) => onToggleOpenRgbDevice(dev.id, e.target.checked)}
                              className="accent-[var(--accent-pink)]"
                            />
                            <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--accent-cyan)]" />
                            <span className="truncate text-xs font-extrabold text-[var(--text-primary)]">
                              {dev.name}
                            </span>
                          </label>
                          <span className="font-mono-num shrink-0 rounded-lg bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-mint)]">
                            {dev.type} · {dev.ledCount} LEDs
                          </span>
                        </div>

                        {isRam && !isEnabled && (
                          <p className="mt-1 text-[10px] text-[var(--accent-peach)]">
                            RAM desmarcada por segurança (marque se quiser aplicar cor estática na RAM via OpenRGB).
                          </p>
                        )}

                        {/* Individual Zones (IO Cover, PCH Heatsink, Addressable RGB 1, Addressable RGB 2...) */}
                        {isEnabled && dev.zones.length > 0 && (
                          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {dev.zones.map((z) => {
                              const zKey = `${dev.id}:${z.id}`;
                              const zHex = zoneColors[zKey] || globalArgb.primaryColor;
                              return (
                                <div
                                  key={z.id}
                                  className="flex items-center justify-between rounded-xl bg-[var(--bg-surface)] px-2.5 py-1.5 border border-[var(--border-soft)]"
                                >
                                  <div className="min-w-0 pr-2">
                                    <div className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                                      {z.name || `Zona #${z.id + 1}`}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-[9px] text-[var(--text-muted)]">
                                      <span>{z.ledCount} LEDs</span>
                                      {z.ledCount === 0 && (
                                        <button
                                          onClick={() => onResizeZone(dev.id, z.id, 32)}
                                          className="rounded bg-[var(--accent-cyan)]/20 px-1.5 py-0.5 font-extrabold text-[var(--accent-cyan)] hover:opacity-80"
                                        >
                                          Ativar 32 LEDs
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <input
                                    type="color"
                                    value={zHex}
                                    onChange={(e) => onChangeZoneColor(dev.id, z.id, e.target.value)}
                                    className="h-6 w-8 cursor-pointer rounded-md border-0 bg-transparent shrink-0"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[var(--bg-elevated)] p-3.5 border border-[var(--border-soft)]">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-[var(--accent-pink)]">
                  <Sparkles className="h-3.5 w-3.5" /> Motor ARGB Integrado (OpenRGB Embutido)
                </div>
                <p className="mb-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  O motor <strong>OpenRGB</strong> já vem integrado na instalação do KiraFan! Clique abaixo
                  para detectar e controlar automaticamente os canais ARGB da sua placa-mãe, fans, memórias
                  RAM e periféricos compatíveis.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={async () => {
                      const res = await window.kirafan?.openrgbLaunchExe();
                      if (res?.ok) {
                        setTimeout(() => handleConnect(), 3200);
                      }
                    }}
                    className="rounded-xl px-3.5 py-2 text-[11px] font-extrabold text-[#161322] transition hover:opacity-90"
                    style={{
                      background: 'linear-gradient(135deg, var(--accent-cyan), var(--accent-lavender))',
                    }}
                  >
                    ⚡ Iniciar Motor ARGB + Conectar Automático
                  </button>
                  <button
                    onClick={() => window.kirafan?.openrgbOpenDownload()}
                    className="rounded-xl bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-muted)] border border-[var(--border-soft)] hover:text-[var(--text-primary)]"
                  >
                    Site Oficial OpenRGB
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
