import React, { useMemo, useState } from 'react';
import { Flame, Sliders, Snowflake, Sparkles, UserCog } from 'lucide-react';
import { AvatarPackId, CustomMascotImages, MascotMood } from '../types';
import { AVATAR_PACKS, getMascotMood } from '../engine/fanEngine';

interface MascotWidgetProps {
  temperature: number;
  avatarPackId: AvatarPackId;
  customMascots: CustomMascotImages;
  simulationMode: boolean;
  simLoad: number;
  onChangeSimLoad: (val: number) => void;
  onOpenAvatarSettings: () => void;
}

export const MascotWidget: React.FC<MascotWidgetProps> = ({
  temperature,
  avatarPackId,
  customMascots,
  simulationMode,
  simLoad,
  onChangeSimLoad,
  onOpenAvatarSettings,
}) => {
  const [previewMood, setPreviewMood] = useState<MascotMood | null>(null);

  const pack = AVATAR_PACKS[avatarPackId] || AVATAR_PACKS.kira;
  const liveMood = getMascotMood(temperature);
  const activeMood = previewMood ?? liveMood;
  const moodData = pack.moods[activeMood];

  const quote = useMemo(() => {
    const idx = Math.floor(temperature / 5) % moodData.quotes.length;
    return moodData.quotes[idx];
  }, [avatarPackId, activeMood, Math.floor(temperature / 5)]);

  const imgSrc = customMascots[activeMood] || moodData.img;

  return (
    <div className="kawaii-card relative overflow-hidden rounded-3xl p-3.5">
      {/* Subtle mood ambient glow */}
      <div
        className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full blur-3xl transition-colors duration-500"
        style={{ backgroundColor: `${moodData.accent}35` }}
      />

      {/* Minimal Top Row: Mood Badge + Subtle Link to Settings -> Avatars */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide truncate"
            style={{
              backgroundColor: `${moodData.accent}24`,
              color: moodData.accent,
              border: `1px solid ${moodData.accent}55`,
            }}
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            {moodData.label}
          </span>
          {previewMood && (
            <button
              onClick={() => setPreviewMood(null)}
              className="text-[10px] font-bold text-[var(--accent-pink)] underline hover:opacity-80 shrink-0"
            >
              Ao vivo
            </button>
          )}
        </div>

        <button
          onClick={onOpenAvatarSettings}
          title="Trocar personagem em Configurações"
          className="flex items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)] transition hover:text-[var(--accent-pink)] shrink-0"
        >
          <UserCog className="h-3 w-3" />
          <span>{pack.emoji}</span>
        </button>
      </div>

      {/* CLEAN FULL-BODY MASCOT SHOWCASE */}
      <div
        className="relative mx-auto w-full overflow-hidden rounded-2xl border-2 transition-all duration-500"
        style={{
          aspectRatio: '3 / 4',
          maxHeight: '355px',
          borderColor: `${moodData.accent}99`,
          boxShadow: `0 0 28px ${moodData.accent}33`,
          backgroundColor: '#1B162C',
        }}
      >
        <img
          src={imgSrc}
          alt={`${pack.name} - ${moodData.label}`}
          className="h-full w-full object-contain transition-all duration-500"
        />

        {/* Floating Live Temperature Pill */}
        <div
          className="font-mono-num absolute top-2.5 right-2.5 rounded-full border-2 border-[#1B162C] px-2.5 py-0.5 text-xs font-extrabold text-[#161322] shadow-lg"
          style={{ backgroundColor: moodData.accent }}
        >
          {Math.round(temperature)}°C
        </div>
      </div>

      {/* Speech Bubble */}
      <div className="mt-2.5 rounded-2xl bg-[var(--bg-elevated)] px-3 py-2 text-[11px] leading-snug text-[var(--text-secondary)] border border-[var(--border-soft)] text-center">
        “{quote}”
      </div>

      {/* Compact Mood Quick Preview Strip */}
      <div className="mt-2 grid grid-cols-4 gap-1">
        {(['cold', 'normal', 'gaming', 'hot'] as MascotMood[]).map((m) => {
          const isCurrent = activeMood === m;
          const mAccent = pack.moods[m].accent;
          return (
            <button
              key={m}
              onClick={() => setPreviewMood(previewMood === m ? null : m)}
              className="flex flex-col items-center rounded-xl py-1 px-1 text-[10px] font-bold transition"
              style={{
                backgroundColor: isCurrent ? `${mAccent}24` : 'var(--bg-elevated)',
                border: `1px solid ${isCurrent ? mAccent : 'transparent'}`,
                color: isCurrent ? mAccent : 'var(--text-muted)',
              }}
            >
              <span>
                {m === 'cold' ? '❄️ Frio' : m === 'normal' ? '✨ Suave' : m === 'gaming' ? '🎮 Game' : '🔥 Hot'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Thermal Test Slider (only in Demo Mode) */}
      {simulationMode && (
        <div className="mt-2.5 rounded-2xl bg-[var(--bg-elevated)] p-2.5 border border-[var(--border-soft)]">
          <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
            <span className="flex items-center gap-1 text-[var(--text-secondary)]">
              <Sliders className="h-3 w-3 text-[var(--accent-pink)]" />
              Testar Temperatura
            </span>
            <span className="font-mono-num text-[var(--accent-cyan)]">{simLoad}%</span>
          </div>
          <div className="flex items-center gap-2">
            <Snowflake className="h-3 w-3 text-[var(--accent-cyan)] shrink-0" />
            <input
              type="range"
              min={0}
              max={100}
              value={simLoad}
              onChange={(e) => onChangeSimLoad(Number(e.target.value))}
              className="kawaii-slider w-full"
            />
            <Flame className="h-3 w-3 text-[var(--accent-hot)] shrink-0" />
          </div>
        </div>
      )}
    </div>
  );
};
