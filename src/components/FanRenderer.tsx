import React, { useId } from 'react';
import { ComputedArgbColors, FanModelId, FrameColorId } from '../types';

interface FanRendererProps {
  model: FanModelId;
  frameColor: FrameColorId;
  rpm: number;
  maxRpm?: number;
  argb: ComputedArgbColors;
  argbEnabled?: boolean;
  size?: number;
  className?: string;
}

function getFramePalette(frameColor: FrameColorId) {
  switch (frameColor) {
    case 'white':
      return {
        outer: '#f5f4fb',
        outerStroke: '#d8d3ea',
        inner: '#e5e2f2',
        housing: '#1d192b',
        bladeBase: '#f4f2fc',
        bladeStroke: '#dad5ee',
        metal: '#cbd2e2',
        pad: '#d8d5e5',
      };
    case 'pastel-pink':
      return {
        outer: '#ffe3f1',
        outerStroke: '#f7b2d4',
        inner: '#ffd0e8',
        housing: '#271b33',
        bladeBase: '#fff0f8',
        bladeStroke: '#f5bdd9',
        metal: '#f8d2e7',
        pad: '#f9a8d4',
      };
    case 'classic-brown':
      return {
        outer: '#d9c5aa',
        outerStroke: '#b79e7d',
        inner: '#c7b090',
        housing: '#231b18',
        bladeBase: '#63372c',
        bladeStroke: '#4c281f',
        metal: '#8c624d',
        pad: '#563126',
      };
    case 'black':
    default:
      return {
        outer: '#262335',
        outerStroke: '#433d5c',
        inner: '#1c1929',
        housing: '#100d19',
        bladeBase: '#332f47',
        bladeStroke: '#4f486b',
        metal: '#7c7696',
        pad: '#181524',
      };
  }
}

function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const rad = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(rad)).toFixed(1)},${(cy + r * Math.sin(rad)).toFixed(1)}`);
  }
  return pts.join(' ');
}

export const FanRenderer: React.FC<FanRendererProps> = ({
  model,
  frameColor,
  rpm,
  maxRpm = 2100,
  argb,
  argbEnabled = true,
  size = 148,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const pal = getFramePalette(frameColor);

  const isSpinning = rpm > 30;
  const spinDurationSec = isSpinning
    ? Math.max(0.11, Math.min(2.8, 460 / Math.max(120, rpm)))
    : 0;
  const speedRatio = Math.min(1, rpm / Math.max(1000, maxRpm));

  const glowOn = argbEnabled && model !== 'noctua-a12';
  const hubColor = glowOn ? argb.hubHex : pal.metal;
  const edgeColor = glowOn ? argb.edgeHex : pal.outerStroke;
  const bladeGlow = glowOn ? argb.bladeHex : pal.bladeBase;

  const bladeCount =
    model === 'noctua-a12' || model === 'corsair-ql' || model === 'aigo-inf32t' || model === 'aigo-ar12pro'
      ? 9
      : 7;

  const isInfinityFrame = model === 'lianli-sl-inf' || model === 'aigo-inf32t' || model === 'lianli-tl-lcd';
  const isFullFrostedBlade =
    model === 'thermalright-c12' ||
    model === 'deepcool-fc120' ||
    model === 'risemode-crystal' ||
    model === 'aigo-ar12pro' ||
    model === 'coolermaster-halo2';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Ambient ARGB backlight halo */}
      {glowOn && (
        <div
          className="pointer-events-none absolute inset-2 rounded-3xl blur-xl transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle, ${hubColor}55 0%, ${edgeColor}33 55%, transparent 78%)`,
            opacity: 0.45 + speedRatio * 0.35,
          }}
        />
      )}

      <svg
        viewBox="0 0 200 200"
        width={size}
        height={size}
        className="relative z-10 overflow-visible"
      >
        <defs>
          <filter id={`glow-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <radialGradient id={`housing-grad-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={glowOn ? hubColor : '#221d33'} stopOpacity={glowOn ? 0.32 : 0.4} />
            <stop offset="65%" stopColor={pal.housing} stopOpacity="0.96" />
            <stop offset="100%" stopColor="#0d0a16" stopOpacity="1" />
          </radialGradient>

          <radialGradient id={`blade-grad-${uid}`} cx="30%" cy="50%" r="75%">
            <stop
              offset="0%"
              stopColor={model === 'noctua-a12' ? pal.bladeBase : glowOn ? hubColor : pal.bladeBase}
              stopOpacity={isFullFrostedBlade ? 0.94 : model === 'noctua-a12' ? 1 : 0.78}
            />
            <stop
              offset="55%"
              stopColor={model === 'noctua-a12' ? pal.bladeBase : glowOn ? bladeGlow : pal.bladeBase}
              stopOpacity={isFullFrostedBlade ? 0.82 : model === 'noctua-a12' ? 0.95 : 0.65}
            />
            <stop
              offset="100%"
              stopColor={model === 'noctua-a12' ? pal.bladeStroke : pal.bladeBase}
              stopOpacity={model === 'noctua-a12' ? 1 : 0.85}
            />
          </radialGradient>

          <linearGradient id={`inf-side-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={edgeColor} stopOpacity="0.45" />
            <stop offset="25%" stopColor={edgeColor} stopOpacity="1" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="75%" stopColor={hubColor} stopOpacity="1" />
            <stop offset="100%" stopColor={hubColor} stopOpacity="0.45" />
          </linearGradient>

          <radialGradient id={`inf-mirror-bg-${uid}`} cx="42%" cy="38%" r="60%">
            <stop offset="0%" stopColor="#1b152b" />
            <stop offset="65%" stopColor="#090711" />
            <stop offset="100%" stopColor="#030208" />
          </radialGradient>

          <linearGradient id={`glass-sheen-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.42" />
            <stop offset="35%" stopColor="#ffffff" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* ============ OUTER FRAME ============ */}
        {isInfinityFrame ? (
          <g>
            {/* Chamfered Octagonal Frame (Aigo DarkFlash INF 32T / Lian Li SL-INF / TL LCD) */}
            <polygon
              points={
                model === 'aigo-inf32t'
                  ? '28,8 172,8 192,28 192,172 172,192 28,192 8,172 8,28'
                  : '34,8 166,8 192,34 192,166 166,192 34,192 8,166 8,34'
              }
              fill={pal.outer}
              stroke={pal.outerStroke}
              strokeWidth="2.5"
            />
            <polygon
              points="40,15 160,15 185,40 185,160 160,185 40,185 15,160 15,40"
              fill={pal.inner}
              opacity="0.7"
            />

            {/* 4 Side Infinity Mirror ARGB Light Bars */}
            {[
              { x: 46, y: 12, w: 108, h: model === 'lianli-tl-lcd' ? 6 : 8, horiz: true },
              { x: 46, y: model === 'lianli-tl-lcd' ? 182 : 180, w: 108, h: model === 'lianli-tl-lcd' ? 6 : 8, horiz: true },
              { x: 12, y: 46, w: model === 'lianli-tl-lcd' ? 6 : 8, h: 108, horiz: false },
              { x: model === 'lianli-tl-lcd' ? 182 : 180, y: 46, w: model === 'lianli-tl-lcd' ? 6 : 8, h: 108, horiz: false },
            ].map((bar, idx) => (
              <g key={idx}>
                <rect
                  x={bar.x}
                  y={bar.y}
                  width={bar.w}
                  height={bar.h}
                  rx="3.5"
                  fill="#0e0b18"
                  stroke={pal.metal}
                  strokeWidth="1"
                />
                {glowOn && (
                  <>
                    <rect
                      x={bar.x + 1.5}
                      y={bar.y + 1.5}
                      width={bar.w - 3}
                      height={bar.h - 3}
                      rx="2"
                      fill="none"
                      stroke={edgeColor}
                      strokeWidth="1.9"
                      filter={`url(#glow-${uid})`}
                    />
                    <rect
                      x={bar.x + (bar.horiz ? 9 : 2.8)}
                      y={bar.y + (bar.horiz ? 2.8 : 9)}
                      width={bar.w - (bar.horiz ? 18 : 5.6)}
                      height={bar.h - (bar.horiz ? 5.6 : 18)}
                      rx="1"
                      fill={idx % 2 === 0 ? edgeColor : hubColor}
                      opacity="0.8"
                    />
                  </>
                )}
              </g>
            ))}

            {/* Corner mounting pads */}
            {[
              [24, 24],
              [176, 24],
              [24, 176],
              [176, 176],
            ].map(([cx, cy], idx) => (
              <g key={idx}>
                <circle cx={cx} cy={cy} r="7.5" fill={pal.pad} stroke={pal.metal} strokeWidth="1.2" />
                <circle cx={cx} cy={cy} r="3.8" fill="#181426" />
              </g>
            ))}

            {/* Inner Shroud + Perimeter ARGB Rim */}
            <circle cx="100" cy="100" r="76" fill={`url(#housing-grad-${uid})`} stroke={pal.metal} strokeWidth="2.4" />
            {glowOn && (
              <circle
                cx="100"
                cy="100"
                r="74.5"
                fill="none"
                stroke={model === 'aigo-inf32t' ? `url(#inf-side-${uid})` : edgeColor}
                strokeWidth={model === 'aigo-inf32t' ? '3.4' : '2.4'}
                strokeDasharray={model === 'lianli-sl-inf' ? '60 12 60 12 60 12 60 12' : undefined}
                filter={`url(#glow-${uid})`}
                opacity="0.95"
              />
            )}
          </g>
        ) : (
          <g>
            <rect
              x="10"
              y="10"
              width="180"
              height="180"
              rx={model === 'sakura-argb' ? 38 : model === 'deepcool-fc120' ? 16 : 26}
              fill={pal.outer}
              stroke={pal.outerStroke}
              strokeWidth="2.5"
            />

            {/* Corner pads / screws */}
            {[
              [27, 27],
              [173, 27],
              [27, 173],
              [173, 173],
            ].map(([cx, cy], idx) => (
              <g key={idx}>
                {model === 'noctua-a12' || model === 'deepcool-fc120' || model === 'thermalright-c12' ? (
                  <rect x={cx - 10} y={cy - 10} width="20" height="20" rx="5" fill={pal.pad} />
                ) : (
                  <circle cx={cx} cy={cy} r="8.5" fill={pal.pad} opacity="0.85" />
                )}
                {model === 'sakura-argb' ? (
                  <path
                    d={`M${cx} ${cy - 4.5} L${cx + 1.4} ${cy - 1.4} L${cx + 4.5} ${cy} L${cx + 1.4} ${cy + 1.4} L${cx} ${cy + 4.5} L${cx - 1.4} ${cy + 1.4} L${cx - 4.5} ${cy} L${cx - 1.4} ${cy - 1.4} Z`}
                    fill={glowOn ? hubColor : '#ff8cc6'}
                  />
                ) : (
                  <circle cx={cx} cy={cy} r="4.2" fill="#181426" />
                )}
              </g>
            ))}

            <circle cx="100" cy="100" r="78" fill={`url(#housing-grad-${uid})`} stroke={pal.inner} strokeWidth="3" />

            {/* Model-Specific Glowing Rings */}
            {(model === 'corsair-ql' || model === 'aigo-ar12pro' || model === 'coolermaster-halo2') && glowOn && (
              <>
                <circle
                  cx="100"
                  cy="100"
                  r="77"
                  fill="none"
                  stroke={edgeColor}
                  strokeWidth={model === 'aigo-ar12pro' ? '6.5' : '5.5'}
                  filter={`url(#glow-${uid})`}
                  opacity="0.95"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="70.5"
                  fill="none"
                  stroke={hubColor}
                  strokeWidth="2.4"
                  strokeDasharray={model === 'corsair-ql' ? '10 4' : undefined}
                  opacity="0.88"
                />
              </>
            )}

            {model === 'nzxt-f120' && glowOn && (
              <circle
                cx="100"
                cy="100"
                r="75.5"
                fill="none"
                stroke={edgeColor}
                strokeWidth="7.5"
                filter={`url(#glow-${uid})`}
                opacity="0.95"
              />
            )}

            {model === 'risemode-crystal' && glowOn && (
              <circle
                cx="100"
                cy="100"
                r="76"
                fill="none"
                stroke={`url(#inf-side-${uid})`}
                strokeWidth="6.5"
                strokeDasharray="14 3"
                filter={`url(#glow-${uid})`}
              />
            )}

            {model === 'sakura-argb' && glowOn && (
              <circle
                cx="100"
                cy="100"
                r="76"
                fill="none"
                stroke={`url(#inf-side-${uid})`}
                strokeWidth="4.5"
                filter={`url(#glow-${uid})`}
              />
            )}
          </g>
        )}

        {/* ============ SPINNING ROTOR BLADES ============ */}
        <g
          className={isSpinning ? 'fan-rotor-spin' : ''}
          style={{
            transformOrigin: '100px 100px',
            animationDuration: isSpinning ? `${spinDurationSec}s` : '0s',
          }}
        >
          {isSpinning && speedRatio > 0.35 && (
            <circle
              cx="100"
              cy="100"
              r="67"
              fill={glowOn ? bladeGlow : pal.bladeBase}
              opacity={speedRatio * 0.16}
            />
          )}

          {Array.from({ length: bladeCount }).map((_, i) => {
            const angle = (360 / bladeCount) * i;
            return (
              <g key={i} transform={`rotate(${angle} 100 100)`}>
                <path
                  d={
                    model === 'noctua-a12'
                      ? 'M 100 72 C 118 68, 146 58, 166 76 C 173 84, 170 98, 158 104 C 138 96, 120 92, 100 92 Z'
                      : 'M 100 74 C 122 66, 152 60, 169 80 C 174 88, 168 101, 154 105 C 136 95, 118 93, 100 94 Z'
                  }
                  fill={`url(#blade-grad-${uid})`}
                  stroke={model === 'noctua-a12' ? pal.bladeStroke : glowOn ? '#ffffff66' : pal.bladeStroke}
                  strokeWidth="1.1"
                />
                <path
                  d="M 108 77 C 126 71, 148 69, 162 82"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                  opacity={model === 'noctua-a12' ? 0.12 : 0.36}
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {(isFullFrostedBlade || model === 'corsair-ql') && glowOn && (
            <circle
              cx="100"
              cy="100"
              r="29"
              fill="none"
              stroke={hubColor}
              strokeWidth="3.5"
              filter={`url(#glow-${uid})`}
            />
          )}
        </g>

        {/* ============ CENTER HUB (MODEL SIGNATURE) ============ */}
        {model === 'aigo-inf32t' ? (
          /* Aigo DarkFlash INF 32T: Iconic Hexagonal Geometric Infinity Mirror Center Hub! */
          <g>
            <circle cx="100" cy="100" r="32" fill={pal.outer} stroke={pal.metal} strokeWidth="2" />
            <circle cx="100" cy="100" r="28.5" fill={`url(#inf-mirror-bg-${uid})`} />
            {glowOn ? (
              <>
                <polygon
                  points={hexPoints(100, 100, 24.5)}
                  fill="none"
                  stroke={hubColor}
                  strokeWidth="2.4"
                  filter={`url(#glow-${uid})`}
                />
                <polygon
                  points={hexPoints(100, 100, 18.5)}
                  fill="none"
                  stroke={edgeColor}
                  strokeWidth="1.9"
                  opacity="0.85"
                />
                <polygon
                  points={hexPoints(100, 100, 13)}
                  fill="none"
                  stroke={hubColor}
                  strokeWidth="1.5"
                  opacity="0.65"
                />
                <polygon
                  points={hexPoints(100, 100, 7.8)}
                  fill="none"
                  stroke={edgeColor}
                  strokeWidth="1.1"
                  opacity="0.45"
                />
                <circle cx="100" cy="100" r="2.4" fill="#ffffff" opacity="0.8" />
              </>
            ) : (
              <polygon points={hexPoints(100, 100, 19)} fill="none" stroke="#36304c" strokeWidth="1.5" />
            )}
            <circle cx="100" cy="100" r="28" fill={`url(#glass-sheen-${uid})`} />
          </g>
        ) : model === 'lianli-sl-inf' ? (
          /* Lian Li Uni Fan SL-INF: Concentric Circular Infinity Mirror Center */
          <g>
            <circle cx="100" cy="100" r="31" fill={pal.outer} stroke={pal.metal} strokeWidth="2" />
            <circle cx="100" cy="100" r="27.5" fill={`url(#inf-mirror-bg-${uid})`} />
            {glowOn ? (
              <>
                <circle cx="100" cy="100" r="25" fill="none" stroke={hubColor} strokeWidth="2.4" filter={`url(#glow-${uid})`} />
                <circle cx="100" cy="100" r="19.5" fill="none" stroke={edgeColor} strokeWidth="1.9" opacity="0.82" />
                <circle cx="100" cy="100" r="14.2" fill="none" stroke={hubColor} strokeWidth="1.5" opacity="0.62" />
                <circle cx="100" cy="100" r="9.4" fill="none" stroke={edgeColor} strokeWidth="1.2" opacity="0.44" />
                <circle cx="100" cy="100" r="5.2" fill="none" stroke={hubColor} strokeWidth="1" opacity="0.28" />
                <circle cx="100" cy="100" r="2.2" fill="#ffffff" opacity="0.7" />
              </>
            ) : (
              <circle cx="100" cy="100" r="18" fill="none" stroke="#36304c" strokeWidth="1.5" />
            )}
            <circle cx="100" cy="100" r="27" fill={`url(#glass-sheen-${uid})`} />
          </g>
        ) : model === 'lianli-tl-lcd' ? (
          /* Lian Li Uni Fan TL LCD: Live Circular Mini-LCD showing actual RPM! */
          <g>
            <circle cx="100" cy="100" r="34" fill={pal.outer} stroke={glowOn ? hubColor : pal.metal} strokeWidth="2.5" />
            <circle cx="100" cy="100" r="30.5" fill="#0d0a18" />
            {glowOn && (
              <circle
                cx="100"
                cy="100"
                r="28.5"
                fill="none"
                stroke={edgeColor}
                strokeWidth="1.8"
                strokeDasharray="130 45"
                filter={`url(#glow-${uid})`}
              />
            )}
            <text
              x="100"
              y="102"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="14"
              fontWeight="800"
              fontFamily="JetBrains Mono, monospace"
            >
              {Math.round(rpm)}
            </text>
            <text
              x="100"
              y="114"
              textAnchor="middle"
              fill={glowOn ? hubColor : '#a89ac4'}
              fontSize="7.5"
              fontWeight="700"
            >
              RPM
            </text>
            <circle cx="100" cy="100" r="30" fill={`url(#glass-sheen-${uid})`} />
          </g>
        ) : model === 'sakura-argb' ? (
          <g>
            <circle cx="100" cy="100" r="28" fill="#231934" stroke={hubColor} strokeWidth="2.5" />
            {[0, 72, 144, 216, 288].map((deg) => (
              <path
                key={deg}
                transform={`rotate(${deg} 100 100)`}
                d="M 100 96 C 93 87, 94 78, 100 76 C 106 78, 107 87, 100 96 Z"
                fill={glowOn ? hubColor : '#ff9ed2'}
                filter={glowOn ? `url(#glow-${uid})` : undefined}
                opacity="0.95"
              />
            ))}
            <circle cx="100" cy="100" r="6" fill="#fff7d6" />
          </g>
        ) : model === 'deepcool-fc120' ? (
          /* DeepCool Iconic Teal/ARGB Matrix Dot Center */
          <g>
            <circle cx="100" cy="100" r="27" fill="#181524" stroke={glowOn ? hubColor : pal.metal} strokeWidth="2.2" />
            {[
              [-7, -7],
              [0, -7],
              [7, -7],
              [-7, 0],
              [7, 0],
              [-7, 7],
              [0, 7],
              [7, 7],
            ].map(([dx, dy], idx) => (
              <rect
                key={idx}
                x={98 + dx}
                y={98 + dy}
                width="4"
                height="4"
                rx="1"
                fill={glowOn ? (idx % 2 === 0 ? hubColor : edgeColor) : '#2bc491'}
              />
            ))}
          </g>
        ) : model === 'noctua-a12' ? (
          <g>
            <circle cx="100" cy="100" r="27" fill={pal.bladeStroke} stroke={pal.metal} strokeWidth="2" />
            <circle cx="100" cy="100" r="14" fill="#c79e72" opacity="0.85" />
            <circle cx="100" cy="100" r="6" fill="#4c281f" />
          </g>
        ) : (
          <g>
            <circle
              cx="100"
              cy="100"
              r="26"
              fill={pal.outer}
              stroke={glowOn ? hubColor : pal.metal}
              strokeWidth="2.2"
            />
            <circle cx="100" cy="100" r="18" fill="#181426" />
            {glowOn && (
              <circle
                cx="100"
                cy="100"
                r="14"
                fill="none"
                stroke={hubColor}
                strokeWidth="2.5"
                filter={`url(#glow-${uid})`}
              />
            )}
            <circle cx="100" cy="100" r="5" fill={glowOn ? edgeColor : pal.metal} opacity="0.85" />
          </g>
        )}
      </svg>
    </div>
  );
};
