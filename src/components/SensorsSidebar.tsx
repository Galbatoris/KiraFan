import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Cpu, HardDrive, Monitor, Thermometer } from 'lucide-react';
import { TempSensor } from '../types';

interface SensorsSidebarProps {
  sensors: TempSensor[];
  selectedSensorId?: string;
  onSelectSensor?: (id: string) => void;
}

function getTempColor(temp: number): string {
  if (temp < 45) return '#8ce8ff';
  if (temp < 64) return '#8ef5cb';
  if (temp < 78) return '#ffb694';
  return '#ff7a8a';
}

function getFriendlyLabel(s: TempSensor): string {
  if (s.category === 'cpu') return 'CPU';
  if (s.category === 'gpu') {
    if (s.name.toLowerCase().includes('hot')) return 'GPU Hotspot';
    return 'GPU';
  }
  if (s.category === 'storage') return 'SSD';
  if (s.category === 'cooler') return 'Watercooler';
  if (s.category === 'motherboard') return 'Placa-Mãe';
  return s.name;
}

function CategoryIcon({ cat }: { cat: TempSensor['category'] }) {
  switch (cat) {
    case 'cpu':
      return <Cpu className="h-3.5 w-3.5 text-[var(--accent-pink)]" />;
    case 'gpu':
      return <Monitor className="h-3.5 w-3.5 text-[var(--accent-cyan)]" />;
    case 'storage':
      return <HardDrive className="h-3.5 w-3.5 text-[var(--accent-lavender)]" />;
    default:
      return <Thermometer className="h-3.5 w-3.5 text-[var(--accent-mint)]" />;
  }
}

export const SensorsSidebar: React.FC<SensorsSidebarProps> = ({
  sensors,
  selectedSensorId,
  onSelectSensor,
}) => {
  const [showExtra, setShowExtra] = useState(false);

  // Pick ONLY the cleanest essential sensors (CPU, GPU, GPU Hotspot, Placa-Mãe / SSD) so there is zero Nuvoton clutter!
  const { primarySensors, extraSensors } = useMemo(() => {
    const primary: TempSensor[] = [];
    const usedIds = new Set<string>();

    const pick = (pred: (s: TempSensor) => boolean) => {
      const found = sensors.find((s) => !usedIds.has(s.id) && pred(s));
      if (found) {
        primary.push(found);
        usedIds.add(found.id);
      }
    };

    // 1. Main CPU temp
    pick((s) => s.category === 'cpu' && /tctl|package|core/i.test(s.name));
    if (!primary.some((s) => s.category === 'cpu')) pick((s) => s.category === 'cpu');

    // 2. Main GPU core temp
    pick((s) => s.category === 'gpu' && /core/i.test(s.name));
    if (!primary.some((s) => s.category === 'gpu')) pick((s) => s.category === 'gpu');

    // 3. GPU Hotspot
    pick((s) => s.category === 'gpu' && /hot/i.test(s.name));

    // 4. Highest realistic motherboard / SSD / coolant temp (ignoring unused < 20°C Nuvoton pins)
    const moboOrStorage = sensors
      .filter((s) => !usedIds.has(s.id) && (s.category === 'storage' || s.category === 'cooler' || (s.category === 'motherboard' && s.value >= 22)))
      .sort((a, b) => b.value - a.value)[0];
    if (moboOrStorage) {
      primary.push(moboOrStorage);
      usedIds.add(moboOrStorage.id);
    }

    const extra = sensors.filter((s) => !usedIds.has(s.id));
    return { primarySensors: primary, extraSensors: extra };
  }, [sensors]);

  return (
    <div className="kawaii-card rounded-3xl p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="font-display text-xs font-bold text-[var(--text-primary)]">
          🌡️ Temperaturas Principais
        </span>
        {extraSensors.length > 0 && (
          <button
            onClick={() => setShowExtra((v) => !v)}
            className="flex items-center gap-0.5 text-[10px] font-bold text-[var(--text-muted)] hover:text-[var(--accent-pink)]"
          >
            {showExtra ? 'Ocultar extras' : `+${extraSensors.length} placa`}
            {showExtra ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        )}
      </div>

      {/* Compact 2x2 Grid of Essential Temps */}
      <div className="grid grid-cols-2 gap-2">
        {primarySensors.map((s) => {
          const color = getTempColor(s.value);
          const isSel = selectedSensorId === s.id;
          return (
            <button
              key={s.id}
              onClick={() => onSelectSensor?.(s.id)}
              title={`${s.name} (${s.hardware}) — clique para vincular à Kira-chan`}
              className="flex flex-col justify-between rounded-2xl p-2.5 text-left transition"
              style={{
                backgroundColor: isSel ? 'rgba(255, 140, 198, 0.16)' : 'var(--bg-elevated)',
                border: `1px solid ${isSel ? 'var(--accent-pink)' : 'transparent'}`,
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-[10px] font-extrabold text-[var(--text-secondary)] truncate">
                  <CategoryIcon cat={s.category} />
                  {getFriendlyLabel(s)}
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="font-mono-num text-lg font-extrabold leading-none" style={{ color }}>
                  {Math.round(s.value)}°C
                </span>
                <span className="max-w-[62px] truncate text-[9px] text-[var(--text-muted)]">
                  {s.hardware.replace(/NVIDIA GeForce |AMD |with Radeon Graphics/gi, '')}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Collapsible Extra / Motherboard (Nuvoton) Sensors */}
      {showExtra && extraSensors.length > 0 && (
        <div className="mt-2.5 space-y-1.5 border-t border-[var(--border-soft)] pt-2.5 max-h-44 overflow-y-auto pr-1">
          <div className="text-[10px] text-[var(--text-muted)] mb-1">
            Sensores internos da placa-mãe (chip SuperIO / Nuvoton):
          </div>
          {extraSensors.map((s) => {
            const color = getTempColor(s.value);
            return (
              <button
                key={s.id}
                onClick={() => onSelectSensor?.(s.id)}
                className="flex w-full items-center justify-between rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-left text-[11px]"
              >
                <span className="truncate font-bold text-[var(--text-secondary)]">
                  {s.name} <span className="font-normal text-[var(--text-muted)]">({s.hardware})</span>
                </span>
                <span className="font-mono-num ml-2 font-extrabold" style={{ color }}>
                  {Math.round(s.value)}°C
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
