import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Gamepad2,
  Heart,
  Keyboard,
  Play,
  ShieldCheck,
  Skull,
  Sparkles,
  Square,
  Swords,
  Zap,
} from 'lucide-react';
import { LoLLiveState } from '../window';

export type GameSyncProfileId = 'resident-evil' | 'lol' | 'valorant';

interface GameSyncStudioProps {
  openrgbConnected: boolean;
  onTriggerGameColor: (hex: string, label: string, flashHex?: string) => void;
  onRestoreNormalArgb: () => void;
}

type ScreenHudZone = 'bottom-left' | 'bottom-right' | 'top-left' | 'edges';

export const GameSyncStudio: React.FC<GameSyncStudioProps> = ({
  openrgbConnected,
  onTriggerGameColor,
  onRestoreNormalArgb,
}) => {
  const [selectedGame, setSelectedGame] = useState<GameSyncProfileId>('resident-evil');
  const [lolActive, setLolActive] = useState(false);
  const [lolState, setLolState] = useState<LoLLiveState>({ inMatch: false });

  // Safe Screen HUD Watcher (works for Resident Evil Requiem, Valorant, ANY game — zero anti-cheat risk!)
  const [screenWatchActive, setScreenWatchActive] = useState(false);
  const [hudZone, setHudZone] = useState<ScreenHudZone>('bottom-left');
  const [detectedStatus, setDetectedStatus] = useState<string>('Aguardando ativação...');
  const [activeHex, setActiveHex] = useState<string>('#22e58a');
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const lastColorKeyRef = useRef<string>('');

  // Interactive Keyboard Skill Cooldown Simulator (Q W E R D F — e.g. Fiora Ult R!)
  const [ultReady, setUltReady] = useState(true);
  const [ultCooldownPct, setUltCooldownPct] = useState(100);
  const [ultCdSeconds, setUltCdSeconds] = useState(8);
  const ultIntervalRef = useRef<number | null>(null);
  const hudZoneRef = useRef(hudZone);
  const selectedGameRef = useRef(selectedGame);
  const onTriggerRef = useRef(onTriggerGameColor);

  useEffect(() => {
    hudZoneRef.current = hudZone;
  }, [hudZone]);

  useEffect(() => {
    selectedGameRef.current = selectedGame;
  }, [selectedGame]);

  useEffect(() => {
    onTriggerRef.current = onTriggerGameColor;
  }, [onTriggerGameColor]);

  // League of Legends official Live Client Data API listener
  useEffect(() => {
    if (!lolActive || !window.kirafan) return;
    window.kirafan.lolWatcherStart();
    const unsub = window.kirafan.onLoLUpdate((st) => {
      setLolState(st);
      if (!st.inMatch) {
        setDetectedStatus('LoL não detectado em partida (aguardando início da partida na porta 2999...)');
        return;
      }

      if (st.isDead) {
        if (lastColorKeyRef.current !== 'lol-dead') {
          lastColorKeyRef.current = 'lol-dead';
          setActiveHex('#050508');
          setDetectedStatus(`💀 ${st.champion} morreu! LEDs apagados (renasce em ${st.respawnTimer || 0}s)`);
          onTriggerRef.current('#000000', 'LoL: Morto (LEDs apagados)');
        }
        return;
      }

      if (st.celebration) {
        setActiveHex('#ffd84d');
        setDetectedStatus(`🏆 ${st.champion}: ${st.celebration}! Flash Dourado!`);
        onTriggerRef.current('#ffd84d', `LoL: ${st.celebration}!`, '#ffffff');
        lastColorKeyRef.current = 'lol-kill';
        return;
      }

      const hp = st.hpPct ?? 100;
      const key = st.tookDamage
        ? 'lol-dmg'
        : hp > 60
          ? 'lol-fine'
          : hp > 30
            ? 'lol-caution'
            : 'lol-danger';

      if (lastColorKeyRef.current !== key) {
        lastColorKeyRef.current = key;
        if (key === 'lol-dmg') {
          setActiveHex('#ff1e42');
          setDetectedStatus(`🩸 ${st.champion} tomou dano! (${hp}% HP)`);
          onTriggerRef.current('#ff1e42', `LoL: Dano (${hp}% HP)`);
        } else if (key === 'lol-fine') {
          setActiveHex('#22e58a');
          setDetectedStatus(`💚 ${st.champion} saudável (${hp}% HP)${st.rUnlocked ? ' · Ult R liberada!' : ''}`);
          onTriggerRef.current('#22e58a', `LoL: HP Verde (${hp}%)`);
        } else if (key === 'lol-caution') {
          setActiveHex('#ffaa33');
          setDetectedStatus(`🧡 ${st.champion} em atenção (${hp}% HP)`);
          onTriggerRef.current('#ffaa33', `LoL: HP Atenção (${hp}%)`);
        } else {
          setActiveHex('#ff2442');
          setDetectedStatus(`❤️ ${st.champion} HP CRÍTICO! (${hp}% HP)`);
          onTriggerRef.current('#ff2442', `LoL: HP Crítico (${hp}%)`);
        }
      }
    });

    return () => {
      unsub();
      window.kirafan?.lolWatcherStop();
    };
  }, [lolActive]);

  // Stop Screen Capture Watcher cleanly
  const stopScreenWatcher = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScreenWatchActive(false);
    setDetectedStatus('Monitor de tela pausado.');
  };

  useEffect(() => {
    return () => {
      stopScreenWatcher();
      if (ultIntervalRef.current) {
        window.clearInterval(ultIntervalRef.current);
        ultIntervalRef.current = null;
      }
    };
  }, []);

  // Safe Screen HUD Color Watcher (Resident Evil HP / Valorant Ult / Damage Vignette!)
  const startScreenWatcher = async () => {
    if (!window.kirafan) {
      setDetectedStatus('Disponível no App Desktop.');
      return;
    }
    stopScreenWatcher();
    try {
      const sourceId = await window.kirafan.getScreenSourceId();
      if (!sourceId) {
        setDetectedStatus('Não foi possível acessar a captura de tela.');
        return;
      }

      const stream = await (navigator.mediaDevices as any).getUserMedia({
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: 'desktop',
            chromeMediaSourceId: sourceId,
            maxWidth: 320,
            maxHeight: 180,
            maxFrameRate: 4,
          },
        },
      });

      streamRef.current = stream;
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 54;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      setScreenWatchActive(true);
      setDetectedStatus('Monitorando HUD da tela em tempo real (100% seguro contra anti-cheat)...');

      timerRef.current = window.setInterval(() => {
        if (!ctx || video.readyState < 2) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Select region based on current hudZone
        const curZone = hudZoneRef.current;
        let sx = 0,
          sy = 34,
          sw = 32,
          sh = 20;
        if (curZone === 'bottom-right') {
          sx = 64;
          sy = 34;
        } else if (curZone === 'top-left') {
          sx = 0;
          sy = 0;
        } else if (curZone === 'edges') {
          sx = 0;
          sy = 0;
          sw = 96;
          sh = 54;
        }

        const data = ctx.getImageData(sx, sy, sw, sh).data;
        let redVotes = 0;
        let greenVotes = 0;
        let goldVotes = 0;
        let brightSum = 0;
        const pixels = data.length / 4;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          brightSum += (r + g + b) / 3;

          if (r > 150 && g < 75 && b < 75) redVotes++;
          else if (g > 135 && r < 95 && b < 110) greenVotes++;
          else if (r > 180 && g > 140 && b < 85) goldVotes++;
        }

        const avgBright = brightSum / Math.max(1, pixels);
        const redPct = (redVotes / pixels) * 100;
        const greenPct = (greenVotes / pixels) * 100;
        const goldPct = (goldVotes / pixels) * 100;

        let stateKey = 'neutral';
        if (avgBright < 12) {
          stateKey = 'dead';
        } else if (selectedGameRef.current === 'valorant' && goldPct > 6) {
          stateKey = 'ult-gold';
        } else if (redPct > 7) {
          stateKey = 'danger-red';
        } else if (goldPct > 5) {
          stateKey = 'caution-orange';
        } else if (greenPct > 4) {
          stateKey = 'fine-green';
        }

        if (stateKey !== 'neutral' && stateKey !== lastColorKeyRef.current) {
          lastColorKeyRef.current = stateKey;
          if (stateKey === 'dead') {
            setActiveHex('#000000');
            setDetectedStatus('💀 Tela escura / Morte detectada — LEDs apagados até renascer!');
            onTriggerRef.current('#000000', 'Game Sync: Morte (LEDs OFF)');
          } else if (stateKey === 'ult-gold') {
            setActiveHex('#ffd84d');
            setDetectedStatus('✨ Ult Dourada detectada (Dourado)!');
            onTriggerRef.current('#ffd84d', 'Valorant: Ult Dourada!');
          } else if (stateKey === 'danger-red') {
            setActiveHex('#ff1e3c');
            setDetectedStatus('🩸 Dano / HP Vermelho (Danger) detectado!');
            onTriggerRef.current('#ff1e3c', 'Game Sync: Dano / Perigo!');
          } else if (stateKey === 'caution-orange') {
            setActiveHex('#ffaa33');
            setDetectedStatus('🧡 HP Atenção (Caution / Laranja) detectado!');
            onTriggerRef.current('#ffaa33', 'Game Sync: Atenção!');
          } else if (stateKey === 'fine-green') {
            setActiveHex('#22e58a');
            setDetectedStatus('💚 HP Saudável (Fine / Verde) detectado!');
            onTriggerRef.current('#22e58a', 'Game Sync: HP Verde!');
          }
        }
      }, 650);
    } catch (err: any) {
      setDetectedStatus(`Erro ao iniciar monitor de tela: ${err?.message || err}`);
    }
  };

  // Trigger Simulated Ult Cooldown (Fiora R demo!)
  const triggerUltCooldown = () => {
    if (ultIntervalRef.current) window.clearInterval(ultIntervalRef.current);
    setUltReady(false);
    setUltCooldownPct(0);
    onTriggerGameColor('#ffd84d', 'Ult ativada! ✨');

    const totalMs = ultCdSeconds * 1000;
    const start = Date.now();
    ultIntervalRef.current = window.setInterval(() => {
      const pct = Math.min(100, ((Date.now() - start) / totalMs) * 100);
      setUltCooldownPct(pct);
      if (pct >= 100) {
        if (ultIntervalRef.current) window.clearInterval(ultIntervalRef.current);
        setUltReady(true);
        onTriggerGameColor('#8ce8ff', 'Ult R pronta! ❄️✨');
      }
    }, 100);
  };

  const simulateEvent = (hex: string, label: string, flash?: string) => {
    setActiveHex(hex);
    setDetectedStatus(label);
    onTriggerGameColor(hex, label, flash);
  };

  return (
    <div className="space-y-4">
      {/* Top Game Selector Bar */}
      <div className="kawaii-card rounded-3xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <Gamepad2 className="h-5 w-5 text-[var(--accent-pink)]" />
              Game Sync Reativo ✨ (LEDs que reagem ao jogo)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Muda a cor das fans e LEDs quando você toma dano, morre, fica com HP baixo ou ulta — enviando só quando o estado muda (sem pisca-pisca!).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-2.5 py-1 text-[10px] font-extrabold"
              style={{
                backgroundColor: openrgbConnected ? 'rgba(142,245,203,0.18)' : 'rgba(255,182,148,0.16)',
                color: openrgbConnected ? 'var(--accent-mint)' : 'var(--accent-peach)',
              }}
            >
              {openrgbConnected ? '⚡ OpenRGB Pronto' : 'Preview Visual (Conecte OpenRGB p/ PC real)'}
            </span>
            <button
              onClick={onRestoreNormalArgb}
              className="rounded-xl bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Voltar Cor Normal
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {[
            {
              id: 'resident-evil' as const,
              title: 'Resident Evil (HP & Morte)',
              subtitle: 'Verde (Fine) → Laranja → Vermelho (Dano) → Apaga ao morrer',
              badge: 'Monitor HUD Seguro',
              icon: Heart,
              accent: '#22e58a',
            },
            {
              id: 'lol' as const,
              title: 'League of Legends (API Oficial)',
              subtitle: 'Lê HP, Dano, Morte, Respawn e Kills direto da Riot API local',
              badge: 'API Oficial 2999',
              icon: Swords,
              accent: '#8ce8ff',
            },
            {
              id: 'valorant' as const,
              title: 'Valorant (Chamber Ult & Dano)',
              subtitle: 'Dourado na Ult + Flash no disparo + Vermelho ao tomar dano',
              badge: '100% Vanguard-Safe',
              icon: Zap,
              accent: '#ffd84d',
            },
          ].map((g) => {
            const Icon = g.icon;
            const active = selectedGame === g.id;
            return (
              <button
                key={g.id}
                onClick={() => setSelectedGame(g.id)}
                className="flex flex-col rounded-2xl p-3.5 text-left transition"
                style={{
                  backgroundColor: active ? `${g.accent}1a` : 'var(--bg-elevated)',
                  border: `1.5px solid ${active ? g.accent : 'transparent'}`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                    <Icon className="h-4 w-4" style={{ color: g.accent }} />
                    {g.title}
                  </span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[9px] font-extrabold"
                    style={{ backgroundColor: `${g.accent}25`, color: g.accent }}
                  >
                    {g.badge}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">{g.subtitle}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Status + Active Game Controls */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Live Trigger / Watcher Panel */}
        <div className="kawaii-card rounded-3xl p-5 lg:col-span-7">
          {/* Live LED State Indicator */}
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-elevated)] p-3.5 border border-[var(--border-soft)]">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="h-10 w-10 shrink-0 rounded-2xl border-2 border-white/40 transition-colors duration-300"
                style={{
                  backgroundColor: activeHex,
                  boxShadow: activeHex === '#000000' ? 'none' : `0 0 22px ${activeHex}99`,
                }}
              />
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Estado Atual dos LEDs no Jogo
                </div>
                <div className="truncate text-xs font-extrabold text-[var(--text-primary)]">
                  {detectedStatus}
                </div>
              </div>
            </div>
          </div>

          {selectedGame === 'lol' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Conexão Oficial Riot Live Client API (LoL)
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Conecta automaticamente em <code className="font-mono-num">127.0.0.1:2999</code> assim que você entra em uma partida!
                  </p>
                </div>
                <button
                  onClick={() => setLolActive((v) => !v)}
                  className="flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition"
                  style={{
                    background: lolActive
                      ? 'rgba(255, 122, 138, 0.22)'
                      : 'linear-gradient(135deg, var(--accent-cyan), var(--accent-lavender))',
                    color: lolActive ? 'var(--accent-hot)' : '#161322',
                  }}
                >
                  {lolActive ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {lolActive ? 'Parar Monitor LoL' : 'Ativar Monitor LoL'}
                </button>
              </div>

              {lolState.inMatch && (
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[var(--bg-elevated)] p-3 text-center">
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Campeão</div>
                    <div className="text-xs font-extrabold text-[var(--accent-pink)]">{lolState.champion}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Vida Atual</div>
                    <div className="font-mono-num text-xs font-extrabold text-[var(--accent-mint)]">
                      {lolState.isDead ? 'MORTO 💀' : `${lolState.hpPct}%`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Ult (R)</div>
                    <div className="text-xs font-extrabold text-[var(--accent-cyan)]">
                      {lolState.rUnlocked ? 'Desbloqueada ✨' : `Nível ${lolState.level}`}
                    </div>
                  </div>
                </div>
              )}

              <div className="text-[11px] font-bold text-[var(--text-muted)]">Testar reações do LoL agora:</div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => simulateEvent('#22e58a', '💚 Fiora saudável (100% HP)')}
                  className="rounded-xl bg-[#22e58a]/20 px-3 py-1.5 text-xs font-bold text-[#22e58a]"
                >
                  💚 HP Cheio
                </button>
                <button
                  onClick={() => simulateEvent('#ff1e42', '🩸 Tomou dano pesado! (25% HP)')}
                  className="rounded-xl bg-[#ff1e42]/20 px-3 py-1.5 text-xs font-bold text-[#ff5c77]"
                >
                  🩸 Tomou Dano
                </button>
                <button
                  onClick={() => simulateEvent('#000000', '💀 Morreu — LEDs apagados até renascer')}
                  className="rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
                >
                  💀 Morreu (Apagar)
                </button>
                <button
                  onClick={() => simulateEvent('#ffd84d', '🏆 Abate / Pentakill! Flash Dourado!', '#ffffff')}
                  className="rounded-xl bg-[#ffd84d]/20 px-3 py-1.5 text-xs font-bold text-[#ffd84d]"
                >
                  🏆 Kill / Pentakill
                </button>
              </div>
            </div>
          )}

          {(selectedGame === 'resident-evil' || selectedGame === 'valorant') && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    {selectedGame === 'resident-evil'
                      ? 'Monitor de HP & Morte (Resident Evil Requiem / Jogos Single-Player)'
                      : 'Monitor Seguro de Tela — Valorant (100% compatível com Vanguard)'}
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Usa captura de tela passiva (igual ao OBS Studio) para ler a cor do seu HUD de HP ou aura dourada da Ult — sem injetar nada no jogo!
                  </p>
                </div>
                <button
                  onClick={() => (screenWatchActive ? stopScreenWatcher() : startScreenWatcher())}
                  className="flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition"
                  style={{
                    background: screenWatchActive
                      ? 'rgba(255, 122, 138, 0.22)'
                      : 'linear-gradient(135deg, var(--accent-pink), var(--accent-lavender))',
                    color: screenWatchActive ? 'var(--accent-hot)' : '#161322',
                  }}
                >
                  {screenWatchActive ? <Square className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {screenWatchActive ? 'Parar Monitor' : 'Ativar Monitor de Tela'}
                </button>
              </div>

              {/* HUD Region Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[var(--text-muted)] mr-1">Região do HUD:</span>
                {(
                  [
                    { id: 'bottom-left', label: 'Inferior Esquerdo (HP)' },
                    { id: 'bottom-right', label: 'Inferior Direito' },
                    { id: 'top-left', label: 'Superior Esquerdo' },
                    { id: 'edges', label: 'Tela Toda (Dano/Ult)' },
                  ] as const
                ).map((z) => (
                  <button
                    key={z.id}
                    onClick={() => setHudZone(z.id)}
                    className="rounded-xl px-2.5 py-1 text-[10px] font-bold transition"
                    style={{
                      backgroundColor: hudZone === z.id ? 'var(--accent-lavender)' : 'var(--bg-elevated)',
                      color: hudZone === z.id ? '#161322' : 'var(--text-secondary)',
                    }}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              {/* Instant Preview Test Buttons */}
              <div className="text-[11px] font-bold text-[var(--text-muted)]">
                Testar efeitos nas suas fans agora:
              </div>
              {selectedGame === 'resident-evil' ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => simulateEvent('#22e58a', '💚 FINE — HP Verde (Saudável)')}
                    className="rounded-xl bg-[#22e58a]/20 px-3 py-1.5 text-xs font-bold text-[#22e58a]"
                  >
                    💚 FINE (Verde)
                  </button>
                  <button
                    onClick={() => simulateEvent('#ffaa33', '🧡 CAUTION — Levou dano (Laranja)')}
                    className="rounded-xl bg-[#ffaa33]/20 px-3 py-1.5 text-xs font-bold text-[#ffaa33]"
                  >
                    🧡 CAUTION (Laranja)
                  </button>
                  <button
                    onClick={() => simulateEvent('#ff1e3c', '❤️ DANGER — HP Crítico Vermelho!')}
                    className="rounded-xl bg-[#ff1e3c]/20 px-3 py-1.5 text-xs font-bold text-[#ff5c77]"
                  >
                    ❤️ DANGER (Vermelho)
                  </button>
                  <button
                    onClick={() => simulateEvent('#000000', '💀 YOU ARE DEAD — LEDs apagados até renascer')}
                    className="flex items-center gap-1 rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
                  >
                    <Skull className="h-3.5 w-3.5" /> Morreu (Apagar)
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => simulateEvent('#ffd84d', '✨ Chamber: TOUR DE FORCE! LEDs Dourados!')}
                    className="rounded-xl bg-[#ffd84d]/20 px-3 py-1.5 text-xs font-bold text-[#ffd84d]"
                  >
                    ✨ Ult Chamber (Dourado)
                  </button>
                  <button
                    onClick={() => simulateEvent('#ffd84d', '⚡ Disparo da Ult! Flash Branco → Dourado!', '#ffffff')}
                    className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    ⚡ Tiro da Ult (Flash!)
                  </button>
                  <button
                    onClick={() => simulateEvent('#ff1e3c', '🩸 Tomou dano no round!')}
                    className="rounded-xl bg-[#ff1e3c]/20 px-3 py-1.5 text-xs font-bold text-[#ff5c77]"
                  >
                    🩸 Tomou Dano
                  </button>
                  <button
                    onClick={() => simulateEvent('#000000', '💀 Eliminado no round — LEDs apagados')}
                    className="rounded-xl bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)]"
                  >
                    💀 Eliminado
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Per-Key Keyboard Cooldown Visualizer + Honest Machenike K500 / Aula Guide */}
        <div className="kawaii-card flex flex-col justify-between rounded-3xl p-5 lg:col-span-5">
          <div>
            <h4 className="font-display mb-2 flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Keyboard className="h-4 w-4 text-[var(--accent-cyan)]" />
              Efeito por Tecla (Ex: Ult R da Fiora no LoL)
            </h4>

            {/* Interactive Visual Keyboard Row (Q W E R) */}
            <div className="mb-3 rounded-2xl bg-[var(--bg-base)] p-3.5 border border-[var(--border-soft)]">
              <div className="mb-2 flex items-center justify-between text-[10px] font-bold text-[var(--text-muted)]">
                <span>Preview ao vivo (clique no R para testar cooldown!)</span>
                <span className="font-mono-num text-[var(--accent-cyan)]">
                  {ultReady ? 'ULT PRONTA ✨' : `Recarregando ${Math.round(ultCooldownPct)}%`}
                </span>
              </div>

              <div className="flex items-center justify-center gap-2.5">
                {(['Q', 'W', 'E'] as const).map((k) => (
                  <div
                    key={k}
                    className="font-display flex h-12 w-12 items-center justify-center rounded-xl border text-sm font-bold"
                    style={{
                      backgroundColor: '#1f1a33',
                      borderColor: 'rgba(255,140,198,0.45)',
                      color: '#ff9ed2',
                      boxShadow: '0 0 12px rgba(255,140,198,0.22)',
                    }}
                  >
                    {k}
                  </div>
                ))}

                {/* Interactive R Ult Key! */}
                <button
                  onClick={triggerUltCooldown}
                  title="Clique para simular usar a Ult R e ver a tecla apagando e voltando a acender!"
                  className="font-display relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border-2 text-base font-extrabold transition-all hover:scale-105"
                  style={{
                    backgroundColor: '#141022',
                    borderColor: ultReady ? '#8ce8ff' : 'rgba(140,232,255,0.25)',
                    color: ultReady ? '#ffffff' : `rgba(140,232,255,${0.25 + (ultCooldownPct / 100) * 0.75})`,
                    boxShadow: ultReady
                      ? '0 0 22px rgba(140, 232, 255, 0.9), inset 0 0 12px rgba(255,255,255,0.4)'
                      : `0 0 ${Math.round((ultCooldownPct / 100) * 16)}px rgba(140,232,255,0.5)`,
                  }}
                >
                  {/* Rising recharge glow bar */}
                  <div
                    className="pointer-events-none absolute right-0 bottom-0 left-0 transition-all duration-100"
                    style={{
                      height: `${ultCooldownPct}%`,
                      background: 'linear-gradient(to top, rgba(140,232,255,0.55), rgba(255,255,255,0.3))',
                    }}
                  />
                  <span className="relative z-10">R</span>
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px]">
                <span className="text-[var(--text-muted)]">Tempo de teste: {ultCdSeconds}s</span>
                <input
                  type="range"
                  min={3}
                  max={20}
                  value={ultCdSeconds}
                  onChange={(e) => setUltCdSeconds(Number(e.target.value))}
                  className="kawaii-slider w-28"
                />
                <button
                  onClick={triggerUltCooldown}
                  className="flex items-center gap-1 rounded-lg bg-[var(--accent-cyan)]/20 px-2 py-1 font-bold text-[var(--accent-cyan)]"
                >
                  <Sparkles className="h-3 w-3" /> Usar Ult R
                </button>
              </div>
            </div>

            {/* Honest Keyboard RGB Compatibility Guide */}
            <div className="rounded-2xl bg-[var(--bg-elevated)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)] border border-[var(--border-soft)]">
              <div className="mb-1 flex items-center gap-1.5 font-extrabold text-[var(--accent-pink)]">
                <ShieldCheck className="h-3.5 w-3.5" /> Compatibilidade de Teclados RGB (Tecla por Tecla)
              </div>
              <ul className="list-disc space-y-1 pl-4 text-[10.5px]">
                <li>
                  <strong>Teclados com firmware fechado:</strong> muitos teclados mecânicos de entrada/custom não aceitam controle tecla-por-tecla via OpenRGB/USB em tempo real.
                </li>
                <li>
                  <strong>Teclados compatíveis com OpenRGB / QMK Direct Mode:</strong> permitem controlar teclas individuais (ex: acender a tecla <strong>R</strong> quando a Ult volta) em modelos como <em>Keychron Q/V/K Pro, Razer Chroma, Corsair, Logitech G, HyperX Alloy e Wooting</em>.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
