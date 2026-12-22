import React, { useRef, useState } from 'react';
import { Activity, Copy, Layers, Plus, Trash2, Sparkles } from 'lucide-react';
import { CurvePoint, CurveType, FanConfig, FanCurve, TempSensor } from '../types';
import { clamp, evaluateCurve, resolveCurveSensor } from '../engine/fanEngine';

interface CurveEditorProps {
  curves: FanCurve[];
  fans: FanConfig[];
  sensors: TempSensor[];
  fanPwmMap: Record<string, number>;
  hysteresisMemory: Record<string, number>;
  onUpdateCurves: (curves: FanCurve[]) => void;
}

const CURVE_COLORS = ['#ff8cc6', '#8ce8ff', '#c79eff', '#8ef5cb', '#ffb694', '#ffd875'];

const GRAPH_W = 540;
const GRAPH_H = 260;
const PAD_L = 44;
const PAD_R = 18;
const PAD_T = 18;
const PAD_B = 34;
const MIN_T = 20;
const MAX_T = 100;

function tempToX(temp: number): number {
  return PAD_L + ((clamp(temp, MIN_T, MAX_T) - MIN_T) / (MAX_T - MIN_T)) * (GRAPH_W - PAD_L - PAD_R);
}

function speedToY(speed: number): number {
  return PAD_T + ((100 - clamp(speed, 0, 100)) / 100) * (GRAPH_H - PAD_T - PAD_B);
}

function xToTemp(x: number): number {
  const ratio = (x - PAD_L) / (GRAPH_W - PAD_L - PAD_R);
  return Math.round(clamp(MIN_T + ratio * (MAX_T - MIN_T), MIN_T, MAX_T));
}

function yToSpeed(y: number): number {
  const ratio = 1 - (y - PAD_T) / (GRAPH_H - PAD_T - PAD_B);
  return Math.round(clamp(ratio * 100, 0, 100));
}

export const CurveEditor: React.FC<CurveEditorProps> = ({
  curves,
  fans,
  sensors,
  fanPwmMap,
  hysteresisMemory,
  onUpdateCurves,
}) => {
  const [selectedId, setSelectedId] = useState<string>(curves[0]?.id || '');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const justDraggedRef = useRef<boolean>(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const selected = curves.find((c) => c.id === selectedId) || curves[0];

  const updateSelected = (patch: Partial<FanCurve>) => {
    if (!selected) return;
    onUpdateCurves(curves.map((c) => (c.id === selected.id ? { ...c, ...patch } : c)));
  };

  const addCurve = (type: CurveType = 'graph') => {
    const id = `curve-${Date.now()}`;
    const color = CURVE_COLORS[curves.length % CURVE_COLORS.length];
    const newCurve: FanCurve = {
      id,
      name:
        type === 'mix'
          ? 'Nova Curva Mix'
          : type === 'flat'
            ? 'Velocidade Fixa'
            : type === 'linear'
              ? 'Curva Linear'
              : `Nova Curva #${curves.length + 1}`,
      color,
      type,
      sensorId: sensors[0]?.id || 'sim-cpu-pkg',
      points: [
        { temp: 30, speed: 25 },
        { temp: 55, speed: 50 },
        { temp: 75, speed: 85 },
        { temp: 85, speed: 100 },
      ],
      minTemp: 35,
      maxTemp: 82,
      minSpeed: 25,
      maxSpeed: 100,
      flatSpeed: 50,
      hysteresis: 2,
      mixMode: 'max',
      mixCurveIds: curves.slice(0, 2).map((c) => c.id),
      syncFanId: fans[0]?.id,
    };
    onUpdateCurves([...curves, newCurve]);
    setSelectedId(id);
  };

  const duplicateCurve = (c: FanCurve) => {
    const copy: FanCurve = {
      ...c,
      id: `curve-${Date.now()}`,
      name: `${c.name} (Cópia)`,
      points: c.points.map((p) => ({ ...p })),
      mixCurveIds: [...c.mixCurveIds],
    };
    onUpdateCurves([...curves, copy]);
    setSelectedId(copy.id);
  };

  const deleteCurve = (id: string) => {
    if (curves.length <= 1) return;
    const remaining = curves
      .filter((c) => c.id !== id)
      .map((c) => ({
        ...c,
        mixCurveIds: c.mixCurveIds.filter((mid) => mid !== id),
      }));
    onUpdateCurves(remaining);
    if (selectedId === id) setSelectedId(remaining[0].id);
  };

  const getSvgCoords = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return { x: 0, y: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * GRAPH_W;
    const y = ((e.clientY - rect.top) / rect.height) * GRAPH_H;
    return { x, y };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIdx === null || !selected || selected.type !== 'graph') return;
    justDraggedRef.current = true;
    const { x, y } = getSvgCoords(e);
    const temp = xToTemp(x);
    const speed = yToSpeed(y);
    const nextPts = selected.points.map((pt, i) => (i === dragIdx ? { temp, speed } : pt));
    updateSelected({ points: nextPts });
  };

  const handleSvgPointerUp = () => {
    if (dragIdx !== null && selected) {
      const sorted = [...selected.points].sort((a, b) => a.temp - b.temp);
      updateSelected({ points: sorted });
    }
    setDragIdx(null);
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
    if (!selected || selected.type !== 'graph' || dragIdx !== null) return;
    if ((e.target as SVGElement).dataset.point === 'true') return;
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / rect.width) * GRAPH_W;
    const y = ((e.clientY - rect.top) / rect.height) * GRAPH_H;
    if (x < PAD_L || x > GRAPH_W - PAD_R || y < PAD_T || y > GRAPH_H - PAD_B) return;
    const newPt: CurvePoint = { temp: xToTemp(x), speed: yToSpeed(y) };
    const nextPts = [...selected.points, newPt].sort((a, b) => a.temp - b.temp);
    updateSelected({ points: nextPts });
  };

  const removePoint = (idx: number) => {
    if (!selected || selected.points.length <= 2) return;
    updateSelected({ points: selected.points.filter((_, i) => i !== idx) });
  };

  if (!selected) return null;

  const currentOutput = evaluateCurve(selected, sensors, curves, fanPwmMap, hysteresisMemory, 0, false);
  const activeSensor = resolveCurveSensor(selected.sensorId, sensors);
  const activeTemp = activeSensor?.value ?? 45;

  // Build polyline points for graph / linear / flat
  const displayPoints: CurvePoint[] =
    selected.type === 'graph'
      ? [...selected.points].sort((a, b) => a.temp - b.temp)
      : selected.type === 'linear'
        ? [
            { temp: selected.minTemp, speed: selected.minSpeed },
            { temp: selected.maxTemp, speed: selected.maxSpeed },
          ]
        : [
            { temp: MIN_T, speed: selected.flatSpeed },
            { temp: MAX_T, speed: selected.flatSpeed },
          ];

  const extendedLine = [
    { temp: MIN_T, speed: displayPoints[0]?.speed ?? 40 },
    ...displayPoints,
    { temp: MAX_T, speed: displayPoints[displayPoints.length - 1]?.speed ?? 100 },
  ];

  const polylineStr = extendedLine.map((p) => `${tempToX(p.temp)},${speedToY(p.speed)}`).join(' ');
  const areaStr = `${tempToX(MIN_T)},${speedToY(0)} ${polylineStr} ${tempToX(MAX_T)},${speedToY(0)}`;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Left list of curves */}
      <div className="kawaii-card rounded-3xl p-4 lg:col-span-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
            <Activity className="h-4 w-4 text-[var(--accent-pink)]" />
            Curvas de Ventilação
          </h3>
          <button
            onClick={() => addCurve('graph')}
            className="flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-extrabold text-[#161322] transition hover:opacity-90"
            style={{ background: 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))' }}
          >
            <Plus className="h-3.5 w-3.5" /> Nova
          </button>
        </div>

        <div className="space-y-2">
          {curves.map((c) => {
            const val = evaluateCurve(c, sensors, curves, fanPwmMap, hysteresisMemory, 0, false);
            const active = c.id === selected.id;
            return (
              <div
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className="flex cursor-pointer items-center justify-between rounded-2xl p-3 transition"
                style={{
                  backgroundColor: active ? `${c.color}20` : 'var(--bg-elevated)',
                  border: `1.5px solid ${active ? c.color : 'transparent'}`,
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="truncate text-xs font-extrabold text-[var(--text-primary)]">
                      {c.name}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                    {c.type === 'graph'
                      ? 'Gráfico Interativo'
                      : c.type === 'linear'
                        ? 'Linear'
                        : c.type === 'flat'
                          ? 'Fixa'
                          : c.type === 'mix'
                            ? `Mix (${c.mixMode.toUpperCase()})`
                            : 'Sincronizada'}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-sm font-extrabold" style={{ color: c.color }}>
                    {Math.round(val)}%
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      duplicateCurve(c);
                    }}
                    title="Duplicar curva"
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {curves.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCurve(c.id);
                      }}
                      title="Excluir curva"
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--accent-hot)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            onClick={() => addCurve('mix')}
            className="flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--accent-lavender)] hover:opacity-90"
          >
            <Layers className="h-3.5 w-3.5" /> + Curva Mix (CPU+GPU)
          </button>
          <button
            onClick={() => addCurve('flat')}
            className="flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--accent-mint)] hover:opacity-90"
          >
            + Fixa (Bomba)
          </button>
        </div>
      </div>

      {/* Right Editor Panel */}
      <div className="kawaii-card rounded-3xl p-5 lg:col-span-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
            <input
              type="text"
              value={selected.name}
              onChange={(e) => updateSelected({ name: e.target.value })}
              className="font-display w-full max-w-xs rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-base font-bold text-[var(--text-primary)] border border-[var(--border-soft)] outline-none focus:border-[var(--accent-pink)]"
            />
            <div className="flex gap-1">
              {CURVE_COLORS.map((col) => (
                <button
                  key={col}
                  onClick={() => updateSelected({ color: col })}
                  className="h-5 w-5 rounded-full border-2 transition hover:scale-110"
                  style={{
                    backgroundColor: col,
                    borderColor: selected.color === col ? '#ffffff' : 'transparent',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[var(--text-muted)]">Saída atual:</span>
            <span
              className="font-mono-num rounded-xl px-3 py-1 text-sm font-extrabold text-[#161322]"
              style={{ backgroundColor: selected.color }}
            >
              {Math.round(currentOutput)}% PWM
            </span>
          </div>
        </div>

        {/* Curve Type & Sensor Row */}
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--text-muted)]">
              Tipo de Curva
            </label>
            <select
              value={selected.type}
              onChange={(e) => updateSelected({ type: e.target.value as CurveType })}
              className="w-full rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] border border-[var(--border-soft)] outline-none"
            >
              <option value="graph">Gráfico Interativo (Pontos)</option>
              <option value="linear">Linear (Min → Max)</option>
              <option value="flat">Velocidade Fixa (%)</option>
              <option value="mix">Mix (Combinar Curvas)</option>
              <option value="sync">Sync (Espelhar Fan)</option>
            </select>
          </div>

          {(selected.type === 'graph' || selected.type === 'linear') && (
            <>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Sensor de Temperatura
                </label>
                <select
                  value={activeSensor?.id || selected.sensorId}
                  onChange={(e) => updateSelected({ sensorId: e.target.value })}
                  className="w-full rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] border border-[var(--border-soft)] outline-none"
                >
                  {sensors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({Math.round(s.value)}°C)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex justify-between text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  <span>Histerese (Anti-oscilação)</span>
                  <span className="font-mono-num text-[var(--accent-pink)]">{selected.hysteresis}°C</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={8}
                  value={selected.hysteresis}
                  onChange={(e) => updateSelected({ hysteresis: Number(e.target.value) })}
                  className="kawaii-slider mt-2 w-full"
                />
              </div>
            </>
          )}
        </div>

        {/* Interactive Graph SVG (for graph, linear, flat) */}
        {(selected.type === 'graph' || selected.type === 'linear' || selected.type === 'flat') && (
          <div className="rounded-2xl bg-[var(--bg-base)] p-3 border border-[var(--border-soft)]">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`}
              className="w-full h-auto cursor-crosshair select-none"
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerLeave={handleSvgPointerUp}
              onClick={handleSvgClick}
            >
              <defs>
                <linearGradient id="curveFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={selected.color} stopOpacity="0.35" />
                  <stop offset="100%" stopColor={selected.color} stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid (0% - 100%) */}
              {[0, 25, 50, 75, 100].map((spd) => {
                const y = speedToY(spd);
                return (
                  <g key={spd}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={GRAPH_W - PAD_R}
                      y2={y}
                      stroke="rgba(199,158,255,0.14)"
                      strokeDasharray={spd === 0 ? undefined : '4 4'}
                    />
                    <text x={PAD_L - 8} y={y + 4} textAnchor="end" fill="#8f80ad" fontSize="10" fontWeight="700">
                      {spd}%
                    </text>
                  </g>
                );
              })}

              {/* Vertical Grid (20°C - 100°C) */}
              {[20, 30, 40, 50, 60, 70, 80, 90, 100].map((t) => {
                const x = tempToX(t);
                return (
                  <g key={t}>
                    <line
                      x1={x}
                      y1={PAD_T}
                      x2={x}
                      y2={GRAPH_H - PAD_B}
                      stroke="rgba(199,158,255,0.12)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={x}
                      y={GRAPH_H - 12}
                      textAnchor="middle"
                      fill="#8f80ad"
                      fontSize="10"
                      fontWeight="700"
                    >
                      {t}°C
                    </text>
                  </g>
                );
              })}

              {/* Area under curve */}
              <polygon points={areaStr} fill="url(#curveFill)" />

              {/* Curve line */}
              <polyline
                points={polylineStr}
                fill="none"
                stroke={selected.color}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Live Sensor Temperature Crosshair */}
              {selected.type !== 'flat' && (
                <g>
                  <line
                    x1={tempToX(activeTemp)}
                    y1={PAD_T}
                    x2={tempToX(activeTemp)}
                    y2={GRAPH_H - PAD_B}
                    stroke="#ffffff55"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={tempToX(activeTemp)}
                    cy={speedToY(currentOutput)}
                    r="9"
                    fill={selected.color}
                    opacity="0.28"
                  />
                  <circle
                    cx={tempToX(activeTemp)}
                    cy={speedToY(currentOutput)}
                    r="4.5"
                    fill="#ffffff"
                    stroke={selected.color}
                    strokeWidth="2.5"
                  />
                </g>
              )}

              {/* Draggable Points (Graph mode) */}
              {selected.type === 'graph' &&
                selected.points.map((pt, idx) => (
                  <g
                    key={idx}
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      justDraggedRef.current = false;
                      try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch {}
                      setDragIdx(idx);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      removePoint(idx);
                    }}
                  >
                    <circle
                      data-point="true"
                      cx={tempToX(pt.temp)}
                      cy={speedToY(pt.speed)}
                      r="8"
                      fill="#161322"
                      stroke={selected.color}
                      strokeWidth="3"
                    />
                    <text
                      data-point="true"
                      x={tempToX(pt.temp)}
                      y={speedToY(pt.speed) - 12}
                      textAnchor="middle"
                      fill="#fdf6ff"
                      fontSize="9.5"
                      fontWeight="700"
                    >
                      {pt.temp}°/{pt.speed}%
                    </text>
                  </g>
                ))}
            </svg>

            {selected.type === 'graph' && (
              <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span className="flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-pink)]" />
                  Arraste os pontos, clique no gráfico para adicionar ou dê duplo-clique em um ponto para remover.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Controls for Linear / Flat / Mix / Sync */}
        {selected.type === 'linear' && (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Temp Mín (°C)', key: 'minTemp' as const, min: 20, max: 80 },
              { label: 'Temp Máx (°C)', key: 'maxTemp' as const, min: 40, max: 100 },
              { label: 'PWM Mín (%)', key: 'minSpeed' as const, min: 0, max: 100 },
              { label: 'PWM Máx (%)', key: 'maxSpeed' as const, min: 0, max: 100 },
            ].map((item) => (
              <div key={item.key} className="rounded-2xl bg-[var(--bg-elevated)] p-2.5">
                <div className="mb-1 flex justify-between text-[10px] font-bold text-[var(--text-muted)]">
                  <span>{item.label}</span>
                  <span className="font-mono-num text-[var(--text-primary)]">{selected[item.key]}</span>
                </div>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  value={selected[item.key]}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (item.key === 'minTemp') {
                      updateSelected({ minTemp: v, maxTemp: Math.max(selected.maxTemp, v + 5) });
                    } else if (item.key === 'maxTemp') {
                      updateSelected({ maxTemp: Math.max(v, selected.minTemp + 5) });
                    } else {
                      updateSelected({ [item.key]: v });
                    }
                  }}
                  className="kawaii-slider w-full"
                />
              </div>
            ))}
          </div>
        )}

        {selected.type === 'flat' && (
          <div className="mt-3 rounded-2xl bg-[var(--bg-elevated)] p-4">
            <div className="mb-2 flex justify-between text-xs font-bold">
              <span>Velocidade Fixa Contínua</span>
              <span className="font-mono-num text-[var(--accent-mint)]">{selected.flatSpeed}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={selected.flatSpeed}
              onChange={(e) => updateSelected({ flatSpeed: Number(e.target.value) })}
              className="kawaii-slider w-full"
            />
          </div>
        )}

        {selected.type === 'mix' && (
          <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Combine múltiplas curvas (ideal para fans de gabinete responderem à CPU e GPU!)
              </span>
              <div className="flex gap-1 rounded-xl bg-[var(--bg-surface)] p-1 text-xs font-bold">
                {(['max', 'avg'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => updateSelected({ mixMode: m })}
                    className="rounded-lg px-2.5 py-1"
                    style={{
                      backgroundColor: selected.mixMode === m ? 'var(--accent-lavender)' : 'transparent',
                      color: selected.mixMode === m ? '#161322' : 'var(--text-muted)',
                    }}
                  >
                    {m === 'max' ? 'Maior (MAX)' : 'Média (AVG)'}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {curves
                .filter((c) => c.id !== selected.id)
                .map((c) => {
                  const checked = selected.mixCurveIds.includes(c.id);
                  return (
                    <label
                      key={c.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-soft)]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? selected.mixCurveIds.filter((id) => id !== c.id)
                            : [...selected.mixCurveIds, c.id];
                          updateSelected({ mixCurveIds: next });
                        }}
                        className="accent-[var(--accent-pink)]"
                      />
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                      <span className="text-xs font-bold text-[var(--text-primary)]">{c.name}</span>
                    </label>
                  );
                })}
            </div>
          </div>
        )}

        {selected.type === 'sync' && (
          <div className="rounded-2xl bg-[var(--bg-elevated)] p-4">
            <label className="mb-2 block text-xs font-bold text-[var(--text-primary)]">
              Espelhar velocidade (PWM %) da Fan:
            </label>
            <select
              value={selected.syncFanId || fans[0]?.id || ''}
              onChange={(e) => updateSelected({ syncFanId: e.target.value })}
              className="w-full rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] border border-[var(--border-soft)]"
            >
              {fans.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.location})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
};
