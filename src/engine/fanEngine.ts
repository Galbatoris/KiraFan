import {
  ArgbSettings,
  AvatarPackId,
  ComputedArgbColors,
  FanCurve,
  MascotMood,
  RGB,
  TempSensor,
} from '../types';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hslToRgb(h: number, s: number, l: number): RGB {
  const hh = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0,
    g1 = 0,
    b1 = 0;
  if (hh < 60) [r1, g1, b1] = [c, x, 0];
  else if (hh < 120) [r1, g1, b1] = [x, c, 0];
  else if (hh < 180) [r1, g1, b1] = [0, c, x];
  else if (hh < 240) [r1, g1, b1] = [0, x, c];
  else if (hh < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  const tt = clamp(t, 0, 1);
  return {
    r: Math.round(a.r + (b.r - a.r) * tt),
    g: Math.round(a.g + (b.g - a.g) * tt),
    b: Math.round(a.b + (b.b - a.b) * tt),
  };
}

export function scaleBrightness(c: RGB, brightnessPct: number): RGB {
  const f = clamp(brightnessPct / 100, 0, 1);
  return {
    r: Math.round(c.r * f),
    g: Math.round(c.g * f),
    b: Math.round(c.b * f),
  };
}

/**
 * Pick the best CPU or GPU temperature sensor strictly within its category (never cross-contaminates CPU/GPU!)
 */
export function findPreferredSensor(
  sensors: TempSensor[],
  category: 'cpu' | 'gpu' | 'motherboard' | 'storage'
): TempSensor | undefined {
  const list = sensors.filter((s) => s.category === category);
  if (list.length === 0) return undefined;
  if (category === 'cpu') {
    return list.find((s) => /tctl|tdie|package|core/i.test(s.name)) || list[0];
  }
  if (category === 'gpu') {
    return list.find((s) => /^gpu core$|\bcore\b/i.test(s.name)) || list[0];
  }
  return list[0];
}

/**
 * Resolve a curve's sensorId cleanly across both Demo and Real PC hardware
 * (so default 'sim-cpu-pkg' / 'sim-gpu-core' curves automatically map to real CPU / GPU sensors!).
 */
export function resolveCurveSensor(sensorId: string, sensors: TempSensor[]): TempSensor | undefined {
  if (sensors.length === 0) return undefined;
  const exact = sensors.find((s) => s.id === sensorId);
  if (exact) return exact;
  if (sensorId === 'sim-gpu-core' || sensorId === 'sim-gpu-hot' || /gpu/i.test(sensorId)) {
    return findPreferredSensor(sensors, 'gpu') || findPreferredSensor(sensors, 'cpu') || sensors[0];
  }
  if (sensorId === 'sim-cpu-pkg' || /cpu/i.test(sensorId)) {
    return findPreferredSensor(sensors, 'cpu') || findPreferredSensor(sensors, 'gpu') || sensors[0];
  }
  return findPreferredSensor(sensors, 'cpu') || findPreferredSensor(sensors, 'gpu') || sensors[0];
}

/**
 * Evaluate a FanControl-style curve given current sensor temperatures and previous effective temperatures (for hysteresis)
 */
export function evaluateCurve(
  curve: FanCurve,
  sensors: TempSensor[],
  allCurves: FanCurve[],
  fanPwmMap: Record<string, number>,
  hysteresisMemory: Record<string, number>,
  depth = 0,
  mutateMemory = true
): number {
  if (depth > 5) return 50;

  if (curve.type === 'flat') {
    return clamp(curve.flatSpeed, 0, 100);
  }

  if (curve.type === 'sync') {
    if (curve.syncFanId && typeof fanPwmMap[curve.syncFanId] === 'number') {
      return clamp(fanPwmMap[curve.syncFanId], 0, 100);
    }
    return 50;
  }

  if (curve.type === 'mix') {
    const subValues = curve.mixCurveIds
      .map((cid) => allCurves.find((c) => c.id === cid))
      .filter((c): c is FanCurve => !!c && c.id !== curve.id)
      .map((c) =>
        evaluateCurve(c, sensors, allCurves, fanPwmMap, hysteresisMemory, depth + 1, mutateMemory)
      );
    if (subValues.length === 0) return 45;
    if (curve.mixMode === 'avg') {
      return clamp(subValues.reduce((a, b) => a + b, 0) / subValues.length, 0, 100);
    }
    return clamp(Math.max(...subValues), 0, 100);
  }

  const sensor = resolveCurveSensor(curve.sensorId, sensors);
  const rawTemp = sensor ? sensor.value : 45;

  // Apply FanControl-style hysteresis
  const prevTemp = hysteresisMemory[curve.id];
  let effectiveTemp = rawTemp;
  if (typeof prevTemp === 'number' && curve.hysteresis > 0) {
    if (rawTemp < prevTemp && prevTemp - rawTemp < curve.hysteresis) {
      effectiveTemp = prevTemp;
    } else if (mutateMemory) {
      hysteresisMemory[curve.id] = rawTemp;
    }
  } else if (mutateMemory) {
    hysteresisMemory[curve.id] = rawTemp;
  }

  if (curve.type === 'linear') {
    if (effectiveTemp <= curve.minTemp) return clamp(curve.minSpeed, 0, 100);
    if (effectiveTemp >= curve.maxTemp) return clamp(curve.maxSpeed, 0, 100);
    const ratio = (effectiveTemp - curve.minTemp) / Math.max(1, curve.maxTemp - curve.minTemp);
    return clamp(curve.minSpeed + ratio * (curve.maxSpeed - curve.minSpeed), 0, 100);
  }

  // Graph curve
  const pts = [...curve.points].sort((a, b) => a.temp - b.temp);
  if (pts.length === 0) return 50;
  if (effectiveTemp <= pts[0].temp) return clamp(pts[0].speed, 0, 100);
  if (effectiveTemp >= pts[pts.length - 1].temp) return clamp(pts[pts.length - 1].speed, 0, 100);

  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    if (effectiveTemp >= p1.temp && effectiveTemp <= p2.temp) {
      const span = Math.max(0.1, p2.temp - p1.temp);
      const t = (effectiveTemp - p1.temp) / span;
      return clamp(p1.speed + t * (p2.speed - p1.speed), 0, 100);
    }
  }

  return 50;
}

/**
 * Determine Kira-chan's mascot mood from temperature
 */
export function getMascotMood(temp: number): MascotMood {
  if (temp < 45) return 'cold';
  if (temp < 64) return 'normal';
  if (temp < 78) return 'gaming';
  return 'hot';
}

export interface TempReactiveBandInfo {
  mood: MascotMood;
  label: string;
  range: string;
  hubRgb: RGB;
  edgeRgb: RGB;
  hex: string;
}

export const TEMP_REACTIVE_BANDS: Record<MascotMood, TempReactiveBandInfo> = {
  cold: {
    mood: 'cold',
    label: 'Frio',
    range: '< 45°C',
    hubRgb: { r: 0, g: 200, b: 255 },
    edgeRgb: { r: 90, g: 230, b: 255 },
    hex: '#00c8ff',
  },
  normal: {
    mood: 'normal',
    label: 'Suave',
    range: '45–63°C',
    hubRgb: { r: 255, g: 56, b: 168 },
    edgeRgb: { r: 255, g: 132, b: 210 },
    hex: '#ff38a8',
  },
  gaming: {
    mood: 'gaming',
    label: 'Game',
    range: '64–77°C',
    hubRgb: { r: 255, g: 118, b: 0 },
    edgeRgb: { r: 255, g: 175, b: 36 },
    hex: '#ff7600',
  },
  hot: {
    mood: 'hot',
    label: 'Hot',
    range: '78°C+',
    hubRgb: { r: 255, g: 16, b: 38 },
    edgeRgb: { r: 255, g: 72, b: 64 },
    hex: '#ff1026',
  },
};

export function getTempReactiveBand(temp: number, prevBand?: MascotMood | null): MascotMood {
  // Immediate upward transitions + 1.5°C downward hysteresis to prevent SMBus flicker near thresholds
  if (prevBand === 'hot') {
    if (temp >= 76.5) return 'hot';
  }
  if (temp >= 78) return 'hot';

  if (prevBand === 'gaming') {
    if (temp >= 62.5) return 'gaming';
  }
  if (temp >= 64) return 'gaming';

  if (prevBand === 'normal') {
    if (temp >= 43.5) return 'normal';
  }
  if (temp >= 45) return 'normal';

  return 'cold';
}

export interface AvatarMoodEntry {
  label: string;
  accent: string;
  img: string;
  overheatOverlay?: boolean;
  quotes: string[];
}

export interface AvatarPackMeta {
  id: AvatarPackId;
  name: string;
  emoji: string;
  styleTag: string;
  moods: Record<MascotMood, AvatarMoodEntry>;
}

export const AVATAR_PACKS: Record<AvatarPackId, AvatarPackMeta> = {
  kira: {
    id: 'kira',
    name: 'Kira-chan',
    emoji: '🌸',
    styleTag: 'Pastel Gamer',
    moods: {
      cold: {
        label: 'Fresquinho ❄️',
        accent: '#8ce8ff',
        img: './mascots/mascot_cold.jpg',
        quotes: [
          'Brrr~ Tudo geladinho! Fans quase em silêncio total ❄️',
          'Temperatura perfeita pra relaxar ouvindo lo-fi~ 💙',
        ],
      },
      normal: {
        label: 'Suave 🌸',
        accent: '#ff8cc6',
        img: './mascots/mascot_normal.jpg',
        quotes: [
          'Tudo rodando lisinho e lindo! ✨🌸',
          'Sensores felizes, Kira feliz! Bora jogar o que hoje? ✌️',
        ],
      },
      gaming: {
        label: 'Modo Gamer 🎮',
        accent: '#c79eff',
        img: './mascots/mascot_gaming.jpg',
        quotes: [
          'Partida intensa detectada! Subindo o fluxo de ar! 🎮⚡',
          'FPS lá em cima e temperaturas sob controle! 💜',
        ],
      },
      hot: {
        label: 'Pegando Fogo 🔥',
        accent: '#ff7a8a',
        img: './mascots/mascot_hot.jpg',
        quotes: [
          'AAA!! Tá muito quente aqui! Ventilação máxima! 🔥💦',
          'Socorrooo, tô derretendo! Deixa eu me abanar!! 🥵',
        ],
      },
    },
  },
  capy: {
    id: 'capy',
    name: 'Capy-Sensei',
    emoji: '🍊',
    styleTag: 'Capivara Zen',
    moods: {
      cold: {
        label: 'Onsen Zen ♨️',
        accent: '#7ee8fa',
        img: './mascots/capy_cold.jpg',
        quotes: [
          'Paz absoluta no ofurô... PC geladinho, zero estresse 🍊❄️',
          'A tangerina na cabeça tá até gelada. Só tranquilidade~',
        ],
      },
      normal: {
        label: 'De Boa 🧋',
        accent: '#ffc478',
        img: './mascots/capy_normal.jpg',
        quotes: [
          'Tomando um chazinho de bolha enquanto o PC roda macio 🧋😎',
          'Sem pressa, sem calor. Só na elegância capivara 🍊✨',
        ],
      },
      gaming: {
        label: 'Tryhard 🎧',
        accent: '#9cf6f6',
        img: './mascots/capy_gaming.jpg',
        quotes: [
          'Coloquei o headset! Agora o pai tá focado na ranked! 🎧⚡',
          'Patas no teclado, fans subindo o giro! Bora carregar! 🍊🎮',
        ],
      },
      hot: {
        label: 'Derretendo 🧊',
        accent: '#ff7b7b',
        img: './mascots/capy_hot.jpg',
        quotes: [
          'Virei uma poça de capivara... liga o ventilador no talo!! 🧊💦',
          'A tangerina tá quase virando chá quente aqui em cima! 🔥🍊',
        ],
      },
    },
  },
  yumi: {
    id: 'yumi',
    name: 'Yumi',
    emoji: '🍓',
    styleTag: 'Maid Kawaii',
    moods: {
      cold: {
        label: 'Chocolate Quente ☕',
        accent: '#94f0e8',
        img: './mascots/yumi_cold.jpg',
        quotes: [
          'Que friozinho gostoso! Preparei um chocolate quente pra nós~ ☕❄️',
          'PC super gelado! Posso ficar enroladinha na manta de ursinho~ 🧸',
        ],
      },
      normal: {
        label: 'Café Doce 🍓',
        accent: '#ff8fb1',
        img: './mascots/yumi_normal.jpg',
        quotes: [
          'Bem-vindo de volta! Seu PC está doce e equilibrado como um parfait 🍓✨',
          'Tudo limpinho e fresquinho no café da Yumi~ 💖',
        ],
      },
      gaming: {
        label: 'Portátil Pro 🕹️',
        accent: '#78f5c8',
        img: './mascots/yumi_gaming.jpg',
        quotes: [
          'Shhh! Tô quase passando do chefão! Acelerando as fans! 🕹️✨',
          'Modo jogatina ativado! Deixa que eu cuido do resfriamento~ 💚',
        ],
      },
      hot: {
        label: 'Sorvete Derreteu 🍦',
        accent: '#ff7a8a',
        img: './mascots/yumi_hot.jpg',
        quotes: [
          'Ai não!! Meus sorvetes estão derretendo com esse calor!! 🍦💦',
          'Abri até a geladeira pra refrescar! Sobe essas fans agora! ❄️🔥',
        ],
      },
    },
  },
  vexia: {
    id: 'vexia',
    name: 'Vexia',
    emoji: '🕷️',
    styleTag: 'Durona Elegante',
    moods: {
      cold: {
        label: 'Gelo Sombrio ☂️',
        accent: '#b794f6',
        img: './mascots/vexia_cold.jpg',
        quotes: [
          'Frio, silencioso e sob meu controle absoluto. Exatamente como eu gosto.',
          'Nenhuma turbulência no sistema. Aproveite a calmaria enquanto dura~ ☂️',
        ],
      },
      normal: {
        label: 'No Controle 🕸️',
        accent: '#e066a6',
        img: './mascots/vexia_normal.jpg',
        quotes: [
          'Cada rotação ligada nos meus fios. Relaxe, está tudo impecável.',
          'Escute... as fans obedecem ao menor toque. 🕸️✨',
        ],
      },
      gaming: {
        label: 'Hora do Show 🔫',
        accent: '#d96bff',
        img: './mascots/vexia_gaming.jpg',
        quotes: [
          'Finalmente ficou interessante. Liberando potência nas ventoinhas. ⚡',
          'Boom. Foco total — não vou deixar esse hardware esquentar.',
        ],
      },
      hot: {
        label: 'Chama Carmesim 🔥',
        accent: '#ff5277',
        img: './mascots/vexia_hot.jpg',
        quotes: [
          'Calor interessante... vamos esfriar isso antes que passe do limite.',
          'Temperatura alta? Sem pânico. Rotação máxima ativada agora. 🔥',
        ],
      },
    },
  },
  kageha: {
    id: 'kageha',
    name: 'Kageha',
    emoji: '⚔️',
    styleTag: 'Rebelde Cyber',
    moods: {
      cold: {
        label: 'Zero Absoluto 🧊',
        accent: '#5eead4',
        img: './mascots/kageha_cold.jpg',
        quotes: [
          'Tsc... gelado demais. Esse PC nem tá suando ainda. 🧊',
          'Modo stealth ligado. Nem dá pra ouvir as fans rodando.',
        ],
      },
      normal: {
        label: 'Pronta pro Duelo ⚔️',
        accent: '#38d9f5',
        img: './mascots/kageha_normal.jpg',
        quotes: [
          'Ei, vai ficar só olhando a área de trabalho ou vamos pra uma raid? 😏',
          'Equipamento pronto e estável. Só esperando o próximo boss! ⚔️',
        ],
      },
      gaming: {
        label: 'Combate Total ⚡',
        accent: '#facc15',
        img: './mascots/kageha_gaming.jpg',
        quotes: [
          'ISSO SIM É VELOCIDADE!! Aumenta o giro dessas fans agora! ⚡⚔️',
          'Sem lag, sem throttling — bora amassar esse jogo!!',
        ],
      },
      hot: {
        label: 'Overdrive 🔥',
        accent: '#ff5c5c',
        img: './mascots/kageha_hot.jpg',
        quotes: [
          'HAHA! O PC entrou em Overdrive! Taca 100% nas fans e segura o impacto! 🔥⚡',
          'Tá fervendo aqui! Fluxo de ar no máximo, sem recuar!!',
        ],
      },
    },
  },
  ren: {
    id: 'ren',
    name: 'Ren',
    emoji: '❄️',
    styleTag: 'Príncipe Cyber',
    moods: {
      cold: {
        label: 'Café & Gelo ☕',
        accent: '#8ce8ff',
        img: './mascots/ren_cold.jpg',
        quotes: [
          'Café quente, sistema gelado. Silêncio impecável por aqui.',
          'Temperatura lá embaixo — pode relaxar que eu seguro o turno.',
        ],
      },
      normal: {
        label: 'No Estilo 😎',
        accent: '#7dd3fc',
        img: './mascots/ren_normal.jpg',
        quotes: [
          'Tudo operando com precisão cirúrgica. Sem esforço.',
          'Sensores estáveis, estilo intacto. Qual é a missão de hoje?',
        ],
      },
      gaming: {
        label: 'Tático ⚡',
        accent: '#60a5fa',
        img: './mascots/ren_gaming.jpg',
        quotes: [
          'Modo tático ativado. Elevando o fluxo de ar para manter o desempenho no topo.',
          'Interessante... finalmente um jogo à altura. Fans em aceleração.',
        ],
      },
      hot: {
        label: 'Chama Azul 🔥',
        accent: '#f43f5e',
        img: './mascots/ren_hot.jpg',
        quotes: [
          'Ficou quente por aqui. Liberando rotação máxima nas ventoinhas agora.',
          'Sem alarme — vou esfriar esse hardware em segundos.',
        ],
      },
    },
  },
  kuro: {
    id: 'kuro',
    name: 'Kuro',
    emoji: '🔥',
    styleTag: 'Rebelde Sombrio',
    moods: {
      cold: {
        label: 'Frio Total 🧊',
        accent: '#94a3b8',
        img: './mascots/kuro_cold.jpg',
        quotes: [
          'Frio demais... esse PC ainda nem acordou de verdade.',
          'Silêncio absoluto. Só esperando a próxima batalha começar.',
        ],
      },
      normal: {
        label: 'De Boa 🎧',
        accent: '#f87171',
        img: './mascots/kuro_normal.jpg',
        quotes: [
          'Tudo tranquilo no sistema. Vai abrir um jogo pesado ou vai ficar só olhando?',
          'Temperatura sob controle. Fala aí, o que a gente vai destruir hoje?',
        ],
      },
      gaming: {
        label: 'Caçada ⚔️',
        accent: '#ef4444',
        img: './mascots/kuro_gaming.jpg',
        quotes: [
          'Agora sim ficou divertido! Sobe o giro dessas fans e bora pra cima!',
          'Desempenho no limite! Não vou deixar o calor derrubar seu FPS.',
        ],
      },
      hot: {
        label: 'Fúria Rubra 🔥',
        accent: '#ff3b5c',
        img: './mascots/kuro_hot.jpg',
        quotes: [
          'AÍ SIM!! O PC tá pegando fogo! Ventilação em 100% — aguenta o tranco!',
          'Calor infernal detectado! Ativando exaustão máxima agora mesmo!',
        ],
      },
    },
  },
};

export const MASCOT_META = AVATAR_PACKS.kira.moods;

/**
 * Compute live ARGB colors for UI fan preview & OpenRGB hardware streaming
 */
export function computeArgbColors(
  settings: ArgbSettings,
  timeSec: number,
  currentTemp: number,
  fanIndexOffset = 0
): ComputedArgbColors {
  if (!settings.enabled || settings.brightness <= 0) {
    const off = { r: 18, g: 16, b: 28 };
    return {
      hubHex: '#12101c',
      edgeHex: '#12101c',
      bladeHex: '#12101c',
      hubRgb: off,
      edgeRgb: off,
    };
  }

  const spd = 0.25 + (settings.speed / 100) * 2.2;
  const pRgb = hexToRgb(settings.primaryColor);
  const sRgb = hexToRgb(settings.secondaryColor);
  let hub: RGB = pRgb;
  let edge: RGB = sRgb;

  switch (settings.effect) {
    case 'solid':
      hub = pRgb;
      edge = pRgb;
      break;

    case 'dual-split':
      hub = pRgb;
      edge = sRgb;
      break;

    case 'breathing': {
      const wave = 0.28 + 0.72 * ((Math.sin(timeSec * spd * 1.6 + fanIndexOffset * 0.4) + 1) / 2);
      hub = scaleBrightness(pRgb, wave * 100);
      edge = scaleBrightness(sRgb, wave * 100);
      break;
    }

    case 'rainbow': {
      const h1 = (timeSec * spd * 55 + fanIndexOffset * 32) % 360;
      const h2 = (h1 + 52) % 360;
      hub = hslToRgb(h1, 0.88, 0.68); // pastel vibrant rainbow!
      edge = hslToRgb(h2, 0.88, 0.68);
      break;
    }

    case 'aurora': {
      // Dreamy pastel sakura -> lavender -> baby cyan -> mint wave
      const palette: RGB[] = [
        { r: 255, g: 140, b: 198 }, // sakura
        { r: 199, g: 158, b: 255 }, // lavender
        { r: 140, g: 232, b: 255 }, // baby cyan
        { r: 142, g: 245, b: 203 }, // mint
      ];
      const pos = (timeSec * spd * 0.45 + fanIndexOffset * 0.35) % palette.length;
      const idx = Math.floor(pos);
      const next = (idx + 1) % palette.length;
      const frac = pos - idx;
      hub = lerpRgb(palette[idx], palette[next], frac);
      edge = lerpRgb(palette[next], palette[(next + 1) % palette.length], frac);
      break;
    }

    case 'temp-reactive': {
      // Unmistakable, vivid colors synced 1:1 with the 4 temperature bands:
      // <45°C Ice Blue -> 45-63°C Sakura Pink -> 64-77°C Gamer Orange -> >=78°C Alert Red
      const band = TEMP_REACTIVE_BANDS[getMascotMood(currentTemp)];
      hub = band.hubRgb;
      edge = band.edgeRgb;
      break;
    }
  }

  const finalHub = scaleBrightness(hub, settings.brightness);
  const finalEdge = scaleBrightness(edge, settings.brightness);
  const blade = lerpRgb(finalHub, finalEdge, 0.5);

  return {
    hubHex: rgbToHex(finalHub),
    edgeHex: rgbToHex(finalEdge),
    bladeHex: rgbToHex(blade),
    hubRgb: finalHub,
    edgeRgb: finalEdge,
  };
}

/**
 * Generate an array of per-LED RGB values for OpenRGB device streaming
 */
export function buildOpenRgbLedFrame(
  ledCount: number,
  settings: ArgbSettings,
  timeSec: number,
  currentTemp: number
): RGB[] {
  const count = Math.max(1, Math.min(ledCount, 240));
  const out: RGB[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const computed = computeArgbColors(settings, timeSec, currentTemp, i * 0.18);
    // Alternate hub / edge for dual-split
    out[i] =
      settings.effect === 'dual-split' && i >= Math.floor(count / 2)
        ? computed.edgeRgb
        : computed.hubRgb;
  }
  return out;
}
