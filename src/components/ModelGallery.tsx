import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { ComputedArgbColors, FanConfig, FanModelId } from '../types';
import { FAN_MODEL_CATALOG } from '../data/defaults';
import { FanRenderer } from './FanRenderer';

interface ModelGalleryProps {
  fans: FanConfig[];
  sampleArgb: ComputedArgbColors;
  onApplyModelToAll: (model: FanModelId) => void;
}

export const ModelGallery: React.FC<ModelGalleryProps> = ({
  fans,
  sampleArgb,
  onApplyModelToAll,
}) => {
  const models = Object.keys(FAN_MODEL_CATALOG) as FanModelId[];

  return (
    <div className="space-y-4">
      <div className="kawaii-card rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display flex items-center gap-2 text-lg font-bold text-[var(--text-primary)]">
              <Sparkles className="h-5 w-5 text-[var(--accent-pink)]" />
              Galeria de Modelos de Fans
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Escolha seu modelo favorito para aplicar em todas as fans de uma vez, ou clique em cada fan no
              painel principal para misturar modelos e cores de frame!
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {models.map((mId) => {
          const info = FAN_MODEL_CATALOG[mId];
          const countUsing = fans.filter((f) => f.model === mId).length;
          return (
            <div key={mId} className="kawaii-card flex flex-col items-center rounded-3xl p-5 text-center">
              <div className="mb-2 flex w-full items-center justify-between">
                <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-lavender)]">
                  {info.brand}
                </span>
                <span className="rounded-full bg-[var(--accent-pink)]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[var(--accent-pink)]">
                  {info.badge}
                </span>
              </div>

              <div className="my-2">
                <FanRenderer
                  model={mId}
                  frameColor={info.defaultFrame}
                  rpm={1350}
                  maxRpm={2100}
                  argb={sampleArgb}
                  argbEnabled={info.hasArgb}
                  size={156}
                />
              </div>

              <h4 className="font-display text-base font-bold text-[var(--text-primary)]">{info.name}</h4>
              <p className="mt-1 mb-4 text-xs leading-relaxed text-[var(--text-muted)]">
                {info.description}
              </p>

              <button
                onClick={() => onApplyModelToAll(mId)}
                className="mt-auto flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-xs font-extrabold transition hover:opacity-90"
                style={{
                  background:
                    fans.length > 0 && countUsing === fans.length
                      ? 'rgba(142, 245, 203, 0.22)'
                      : 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))',
                  color: fans.length > 0 && countUsing === fans.length ? 'var(--accent-mint)' : '#161322',
                }}
              >
                {fans.length > 0 && countUsing === fans.length ? (
                  <>
                    <Check className="h-4 w-4" /> Aplicado em todas ({countUsing})
                  </>
                ) : (
                  `Aplicar em todas as fans${countUsing > 0 ? ` (${countUsing} usando)` : ''}`
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
