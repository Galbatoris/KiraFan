import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Eye,
  EyeOff,
  Fan,
  LayoutGrid,
  Minus,
  Moon,
  Palette,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sparkles,
  Square,
  Sun,
  X,
} from 'lucide-react';
import {
  AppConfig,
  ArgbSettings,
  BridgeStatus,
  ComputedArgbColors,
  FanConfig,
  FanCurve,
  FanModelId,
  FanRuntime,
  MascotMood,
  OpenRGBDevice,
  TempSensor,
} from './types';
import {
  DEFAULT_APP_CONFIG,
  DEFAULT_GLOBAL_ARGB,
  FAN_MODEL_CATALOG,
  INITIAL_SIM_SENSORS,
} from './data/defaults';
import {
  clamp,
  computeArgbColors,
  evaluateCurve,
  findPreferredSensor,
  getMascotMood,
  getTempReactiveBand,
  hexToRgb,
  scaleBrightness,
  TEMP_REACTIVE_BANDS,
} from './engine/fanEngine';
import { MascotWidget } from './components/MascotWidget';
import { SensorsSidebar } from './components/SensorsSidebar';
import { FanCard } from './components/FanCard';
import { CurveEditor } from './components/CurveEditor';
import { ArgbStudio } from './components/ArgbStudio';
import { HologramDashboard } from './components/HologramDashboard';
import { SceneHeroDashboard } from './components/SceneHeroDashboard';
import { SettingsSubTab, SettingsView } from './components/SettingsView';
import { BridgeAckPayload, HardwareControlInfo, TelemetryPayload, UpdateStatusPayload } from './window';

type TabId = 'dashboard' | 'curves' | 'argb' | 'settings';

const STORAGE_KEY = 'kirafan_config_v3';

function getFriendlyHardwareFanName(ctrl: HardwareControlInfo): string {
  if (ctrl.category === 'gpu') {
    const gpuClean = ctrl.hardware.replace(/NVIDIA GeForce |AMD Radeon /i, '');
    return `GPU ${gpuClean} (${ctrl.name})`;
  }
  const idx = ctrl.index ?? 0;
  if (idx === 0 || /#1\b/.test(ctrl.name)) return `Fan Placa-Mãe #1 (CPU/Sistema)`;
  return `Fan Placa-Mãe #${idx + 1} (${ctrl.name})`;
}

function normalizeMascotSensorId(id?: string): string {
  if (!id || id === 'max' || id === 'cpu' || id === 'gpu') return id || 'max';
  // Reset stale motherboard/LPC SuperIO pin selections back to 'max' (CPU/GPU peak)
  if (/\/lpc\/|nct|it8|motherboard|mainboard|temperature/i.test(id)) return 'max';
  return id;
}

export default function App() {
  const [config, setConfig] = useState<AppConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_APP_CONFIG,
          ...parsed,
          mascotTempSensorId: normalizeMascotSensorId(parsed.mascotTempSensorId),
        };
      }
    } catch {}
    return DEFAULT_APP_CONFIG;
  });

  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('avatars');
  const [focusedArgbFanId, setFocusedArgbFanId] = useState<string | null>(null);
  const [showZeroRpmHeaders, setShowZeroRpmHeaders] = useState<boolean>(false);

  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>({
    available: false,
    running: false,
    isAdmin: false,
    error: null,
  });

  const [hasRealTelemetry, setHasRealTelemetry] = useState(false);
  const [realSensors, setRealSensors] = useState<TempSensor[]>([]);
  const [realFanRpms, setRealFanRpms] = useState<Record<string, number>>({});
  const [realCpuLoad, setRealCpuLoad] = useState<number>(28);
  const [realGpuLoad, setRealGpuLoad] = useState<number>(16);
  const [hardwareControls, setHardwareControls] = useState<HardwareControlInfo[]>([]);
  const [simSensors, setSimSensors] = useState<TempSensor[]>(INITIAL_SIM_SENSORS);
  const [simLoad, setSimLoad] = useState<number>(36);

  const [runtimes, setRuntimes] = useState<Record<string, FanRuntime>>({});
  const [identifyingIds, setIdentifyingIds] = useState<Record<string, number>>({});
  const [animTime, setAnimTime] = useState<number>(0);

  // OpenRGB state (Safe static-first, ZERO 85ms flooding!)
  const [openrgbConnected, setOpenrgbConnected] = useState(false);
  const [openrgbDevices, setOpenrgbDevices] = useState<OpenRGBDevice[]>([]);
  const [openrgbError, setOpenrgbError] = useState<string | null>(null);
  const [enabledOpenRgbDeviceIds, setEnabledOpenRgbDeviceIds] = useState<Record<number, boolean>>({});
  const [zoneColors, setZoneColors] = useState<Record<string, string>>({});
  const [gameOverrideHex, setGameOverrideHex] = useState<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusPayload | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const configLoadedRef = useRef<boolean>(false);
  const hysteresisMemRef = useRef<Record<string, number>>({});
  const lastSentPwmRef = useRef<Record<string, number>>({});
  const runtimesRef = useRef<Record<string, FanRuntime>>({});

  const isElectron = typeof window !== 'undefined' && !!window.kirafan;
  const activeProfile =
    config.profiles.find((p) => p.id === config.activeProfileId) || config.profiles[0];

  const useSimulation = config.simulationMode || !hasRealTelemetry || realSensors.length === 0;
  const activeSensors = useSimulation ? simSensors : realSensors;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3600);
  };

  // Build REAL fan cards strictly from detected PC hardware (ZERO fake watercoolers/pumps!)
  const realHardwareFans: FanConfig[] = useMemo(() => {
    if (hardwareControls.length === 0) return [];
    const prefs = config.hardwareFanPrefs || {};

    return hardwareControls
      .filter((ctrl) => ctrl.controllable)
      .map((ctrl) => {
        const saved = prefs[ctrl.id] || {};
        const isGpu = ctrl.category === 'gpu';
        const defaultCurve = isGpu
          ? activeProfile.curves.find((c) => /gpu/i.test(c.name))?.id || activeProfile.curves[0]?.id || ''
          : activeProfile.curves[0]?.id || '';

        return {
          id: ctrl.id,
          name: saved.name || getFriendlyHardwareFanName(ctrl),
          location: ctrl.name,
          hardwareControlId: ctrl.id,
          hardwareRpmId: ctrl.matchedRpmId || undefined,
          model: saved.model || (isGpu ? 'nzxt-f120' : 'aigo-inf32t'),
          frameColor: saved.frameColor || 'white',
          sizeMm: saved.sizeMm || 120,
          maxRpm: isGpu ? 2800 : 2100,
          mode: saved.mode || 'bios', // Safe default: BIOS until user changes Manual or Curve!
          curveId: saved.curveId || defaultCurve,
          manualSpeed: typeof saved.manualSpeed === 'number' ? saved.manualSpeed : Math.max(30, Math.round(ctrl.value || 45)),
          paused: !!saved.paused,
          useGlobalArgb: saved.useGlobalArgb ?? true,
          argb: saved.argb || { ...DEFAULT_GLOBAL_ARGB },
        };
      });
  }, [hardwareControls, config.hardwareFanPrefs, activeProfile.curves]);

  // Separate active spinning real fans vs empty 0-RPM motherboard headers
  const { visibleFans, hiddenZeroRpmCount } = useMemo(() => {
    if (useSimulation) {
      return { visibleFans: activeProfile.fans, hiddenZeroRpmCount: 0 };
    }
    const active = realHardwareFans.filter((fan) => {
      const ctrl = hardwareControls.find((c) => c.id === fan.hardwareControlId);
      if (!ctrl) return true;
      if (ctrl.category === 'gpu') return true;
      const rpm = fan.hardwareRpmId ? (realFanRpms[fan.hardwareRpmId] ?? ctrl.matchedRpm ?? 0) : (ctrl.matchedRpm ?? 0);
      if (rpm > 0) return true;
      // Also show if user explicitly configured it out of BIOS mode
      if (fan.mode !== 'bios') return true;
      return false;
    });

    // If ALL motherboard headers report 0 RPM (e.g. fans on DC hub or non-admin), show them all!
    if (showZeroRpmHeaders || active.length === 0) {
      return { visibleFans: realHardwareFans, hiddenZeroRpmCount: 0 };
    }
    return {
      visibleFans: active,
      hiddenZeroRpmCount: Math.max(0, realHardwareFans.length - active.length),
    };
  }, [useSimulation, activeProfile.fans, realHardwareFans, hardwareControls, realFanRpms, showZeroRpmHeaders]);

  // Subscribe to Electron Hardware Bridge & OpenRGB
  useEffect(() => {
    if (!window.kirafan) {
      configLoadedRef.current = true;
      return;
    }
    window.kirafan
      .loadConfig()
      .then((loaded) => {
        if (loaded && loaded.profiles && loaded.profiles.length > 0) {
          setConfig((prev) => ({
            ...prev,
            ...loaded,
            mascotTempSensorId: normalizeMascotSensorId(loaded.mascotTempSensorId),
          }));
        }
      })
      .finally(() => {
        configLoadedRef.current = true;
      });
    window.kirafan.getBridgeStatus().then((st) => setBridgeStatus(st));
    window.kirafan.getUpdateState?.().then((st) => {
      if (st) setUpdateStatus(st);
    });
    window.kirafan.openrgbStatus().then((st) => {
      setOpenrgbConnected(st.connected);
      setOpenrgbDevices(st.devices || []);
    });

    const unsubStatus = window.kirafan.onBridgeStatus((st) => setBridgeStatus(st));
    const unsubUpdate = window.kirafan.onUpdateStatus?.((st) => {
      setUpdateStatus(st);
      if (st.state === 'available') {
        setUpdateBannerDismissed(false);
      }
    });
    const unsubAck = window.kirafan.onBridgeAck((ack: BridgeAckPayload) => {
      if (!ack.ok && ack.error) {
        showToast(`⚠️ Erro PWM: ${ack.error}`);
      }
    });
    const unsubOpenRgb = window.kirafan.onOpenrgbStatus((st) => {
      setOpenrgbConnected(st.connected);
      setOpenrgbDevices(st.devices || []);
      if (st.error) setOpenrgbError(st.error);
    });
    const unsubTray = window.kirafan.onTrayProfileSelect((profileId) => {
      setConfig((prev) => ({ ...prev, activeProfileId: profileId }));
    });

    const unsubTel = window.kirafan.onTelemetry((tel: TelemetryPayload) => {
      const validTemps = (tel.temperatures || []).filter((t) => {
        if (t.value <= 1 || t.value >= 120) return false;
        if (t.category === 'motherboard' && t.value < 18) return false;
        return true;
      });

      if (validTemps.length > 0 || (tel.controls && tel.controls.length > 0)) {
        setHasRealTelemetry(true);
        setBridgeStatus((prev) => ({
          ...prev,
          running: true,
          isAdmin: tel.isAdmin,
          pawnIoInstalled:
            typeof tel.pawnIoInstalled === 'boolean' ? tel.pawnIoInstalled : prev.pawnIoInstalled,
          pawnIoVersion: tel.pawnIoVersion !== undefined ? tel.pawnIoVersion : prev.pawnIoVersion,
        }));

        if (validTemps.length > 0) {
          // Prioritize keeping CPU, GPU, Motherboard & Storage sensors even on high-core CPUs (18+ core temps)
          const prioritized = [
            ...validTemps.filter((t) => t.category === 'cpu').slice(0, 4),
            ...validTemps.filter((t) => t.category === 'gpu').slice(0, 4),
            ...validTemps.filter((t) => t.category === 'motherboard').slice(0, 8),
            ...validTemps.filter((t) => t.category === 'storage').slice(0, 4),
            ...validTemps
              .filter((t) => !['cpu', 'gpu', 'motherboard', 'storage'].includes(t.category))
              .slice(0, 4),
          ];
          setRealSensors((prev) => {
            const prevMap = new Map(prev.map((s) => [s.id, s]));
            return prioritized.map((t) => {
              const old = prevMap.get(t.id);
              const hist = old ? [...old.history.slice(-23), t.value] : [t.value, t.value];
              return {
                id: t.id,
                name: t.name,
                hardware: t.hardware,
                category: t.category,
                value: t.value,
                history: hist,
              };
            });
          });
        }

        const rpmMap: Record<string, number> = {};
        (tel.fans || []).forEach((f) => {
          rpmMap[f.id] = f.rpm;
        });
        setRealFanRpms(rpmMap);
        setHardwareControls(tel.controls || []);

        if (tel.loads && tel.loads.length > 0) {
          const cpuL = tel.loads.find((l) => l.category === 'cpu');
          const gpuL = tel.loads.find((l) => l.category === 'gpu');
          if (cpuL) setRealCpuLoad(cpuL.value);
          if (gpuL) setRealGpuLoad(gpuL.value);
        }
      }
    });

    return () => {
      unsubStatus();
      unsubUpdate?.();
      unsubAck();
      unsubOpenRgb();
      unsubTray();
      unsubTel();
    };
  }, []);

  // Debounced config persistence (never overwrites disk config before initial load finishes)
  useEffect(() => {
    if (!configLoadedRef.current) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      } catch {}
      window.kirafan?.saveConfig(config);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [config]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', config.theme);
  }, [config.theme]);

  // Simulation physics loop (only active when simulationMode is ON)
  useEffect(() => {
    if (!useSimulation) return;
    const id = setInterval(() => {
      setSimSensors((prev) =>
        prev.map((s) => {
          const baseMap: Record<string, [number, number]> = {
            'sim-cpu-pkg': [34, 88],
            'sim-gpu-core': [32, 84],
            'sim-gpu-hot': [40, 95],
            'sim-vrm': [33, 68],
            'sim-nvme': [32, 56],
            'sim-coolant': [26, 44],
          };
          const [minT, maxT] = baseMap[s.id] || [30, 75];
          const target = minT + (simLoad / 100) * (maxT - minT) + (Math.random() - 0.5) * 1.8;
          const nextVal = Number((s.value + (target - s.value) * 0.28).toFixed(1));
          return { ...s, value: nextVal, history: [...s.history.slice(-23), nextVal] };
        })
      );
    }, 950);
    return () => clearInterval(id);
  }, [simLoad, useSimulation]);

  // Immediate PWM hardware push
  const pushHardwarePwmNow = (fan: FanConfig, pwm: number) => {
    if (useSimulation || !fan.hardwareControlId || !window.kirafan) return;
    const ctrl = hardwareControls.find((c) => c.id === fan.hardwareControlId);
    const minV = ctrl?.minSoftwareValue ?? 0;
    const maxV = ctrl?.maxSoftwareValue ?? 100;
    const clamped = clamp(Math.round(pwm), minV, maxV > minV ? maxV : 100);
    lastSentPwmRef.current[fan.id] = clamped;
    window.kirafan.setFanPwm(fan.hardwareControlId, clamped);
  };

  // Fan Curve Evaluation + Real Hardware PWM Output Loop
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      const prevMap = runtimesRef.current;
      const fanPwmMap: Record<string, number> = {};
      Object.entries(prevMap).forEach(([fid, rt]) => {
        fanPwmMap[fid] = rt.pwm;
      });

      const targetFans = useSimulation ? activeProfile.fans : realHardwareFans;
      const nextRuntimes: Record<string, FanRuntime> = {};

      for (const fan of targetFans) {
        const ctrl = hardwareControls.find((c) => c.id === fan.hardwareControlId);
        const prev = prevMap[fan.id] || {
          id: fan.id,
          rpm: ctrl?.matchedRpm && ctrl.matchedRpm > 0 ? ctrl.matchedRpm : Math.round(fan.maxRpm * 0.45),
          pwm: ctrl ? ctrl.value : 45,
          targetPwm: ctrl ? ctrl.value : 45,
          identifying: false,
        };

        const isIdentifying = !!identifyingIds[fan.id] && identifyingIds[fan.id] > now;
        let targetPwm = prev.pwm;

        if (isIdentifying) {
          targetPwm = 100;
        } else if (fan.paused) {
          targetPwm = prev.pwm;
        } else if (fan.mode === 'manual') {
          targetPwm = fan.manualSpeed;
        } else if (fan.mode === 'bios') {
          targetPwm = ctrl ? ctrl.value : 40;
        } else {
          const curve = activeProfile.curves.find((c) => c.id === fan.curveId);
          if (curve) {
            targetPwm = evaluateCurve(
              curve,
              activeSensors,
              activeProfile.curves,
              fanPwmMap,
              hysteresisMemRef.current
            );
          }
        }

        const smoothPwm =
          fan.mode === 'manual' || isIdentifying || fan.mode === 'bios'
            ? clamp(targetPwm, 0, 100)
            : clamp(prev.pwm + (targetPwm - prev.pwm) * 0.5, 0, 100);
        fanPwmMap[fan.id] = smoothPwm;

        let rpm = 0;
        if (!useSimulation) {
          if (fan.hardwareRpmId && typeof realFanRpms[fan.hardwareRpmId] === 'number') {
            rpm = realFanRpms[fan.hardwareRpmId];
          } else if (ctrl && typeof ctrl.matchedRpm === 'number' && ctrl.matchedRpm >= 0) {
            rpm = ctrl.matchedRpm;
          } else {
            rpm = 0;
          }
        } else {
          const targetRpm =
            smoothPwm < 6
              ? 0
              : Math.round((0.18 + (smoothPwm / 100) * 0.82) * fan.maxRpm + (Math.random() - 0.5) * 18);
          rpm = Math.max(0, Math.round(prev.rpm + (targetRpm - prev.rpm) * 0.35));
        }

        nextRuntimes[fan.id] = {
          id: fan.id,
          rpm,
          pwm: smoothPwm,
          targetPwm,
          identifying: isIdentifying,
        };

        // Push real hardware PWM ONLY when not in BIOS mode (or reset once on BIOS)
        if (!useSimulation && fan.hardwareControlId && window.kirafan) {
          if (fan.mode === 'bios' && !isIdentifying) {
            if (lastSentPwmRef.current[fan.id] !== undefined && lastSentPwmRef.current[fan.id] !== -1) {
              lastSentPwmRef.current[fan.id] = -1;
              window.kirafan.resetFanPwm(fan.hardwareControlId);
            }
          } else {
            const minV = ctrl?.minSoftwareValue ?? 0;
            const maxV = ctrl?.maxSoftwareValue ?? 100;
            const rounded = clamp(Math.round(targetPwm), minV, maxV > minV ? maxV : 100);
            if (lastSentPwmRef.current[fan.id] !== rounded) {
              lastSentPwmRef.current[fan.id] = rounded;
              window.kirafan.setFanPwm(fan.hardwareControlId, rounded);
            }
          }
        }
      }

      runtimesRef.current = nextRuntimes;
      setRuntimes(nextRuntimes);

      if (window.kirafan && activeSensors.length > 0) {
        const cpuS = findPreferredSensor(activeSensors, 'cpu');
        const gpuS = findPreferredSensor(activeSensors, 'gpu');
        window.kirafan.updateTrayInfo({
          cpuTemp: cpuS?.value,
          gpuTemp: gpuS?.value,
        });
      }
    }, 700);

    return () => clearInterval(id);
  }, [activeProfile, activeSensors, identifyingIds, useSimulation, realFanRpms, hardwareControls, realHardwareFans]);

  // Mascot & Temp-Reactive ARGB temperature calculation (defaults to CPU/GPU peak)
  const { mascotTemp, mascotSensorName } = useMemo(() => {
    if (activeSensors.length === 0) return { mascotTemp: 45, mascotSensorName: 'CPU' };
    const cpuSensor = findPreferredSensor(activeSensors, 'cpu');
    const gpuSensor = findPreferredSensor(activeSensors, 'gpu');
    const sensorPref = config.mascotTempSensorId || 'max';

    if (sensorPref === 'cpu' && cpuSensor) {
      return { mascotTemp: cpuSensor.value, mascotSensorName: 'CPU' };
    }
    if (sensorPref === 'gpu' && gpuSensor) {
      return { mascotTemp: gpuSensor.value, mascotSensorName: 'GPU' };
    }
    if (sensorPref === 'max') {
      const cpuGpu = [cpuSensor, gpuSensor].filter((s): s is TempSensor => !!s);
      const pool = cpuGpu.length > 0 ? cpuGpu : activeSensors;
      const hottest = pool.reduce((a, b) => (b.value > a.value ? b : a), pool[0]);
      const shortName = hottest.category === 'cpu' ? 'CPU' : hottest.category === 'gpu' ? 'GPU' : hottest.name;
      return { mascotTemp: hottest.value, mascotSensorName: `Máx (${shortName})` };
    }
    const found = activeSensors.find((s) => s.id === sensorPref);
    if (found) {
      return { mascotTemp: found.value, mascotSensorName: found.name };
    }
    const fallbackPool = [cpuSensor, gpuSensor].filter((s): s is TempSensor => !!s);
    const hottest =
      fallbackPool.length > 0
        ? fallbackPool.reduce((a, b) => (b.value > a.value ? b : a), fallbackPool[0])
        : activeSensors[0];
    return {
      mascotTemp: hottest.value,
      mascotSensorName: hottest.category === 'cpu' ? 'CPU' : hottest.category === 'gpu' ? 'GPU' : hottest.name,
    };
  }, [activeSensors, config.mascotTempSensorId]);

  // UI-ONLY visual ARGB preview animation (NEVER floods OpenRGB hardware!)
  useEffect(() => {
    const start = performance.now();
    const id = setInterval(() => {
      setAnimTime((performance.now() - start) / 1000);
    }, 100);
    return () => clearInterval(id);
  }, []);

  const computedFanArgb = useMemo(() => {
    const map: Record<string, ComputedArgbColors> = {};
    if (gameOverrideHex !== null) {
      const rgb = hexToRgb(gameOverrideHex);
      const overrideComputed: ComputedArgbColors = {
        hubHex: gameOverrideHex,
        edgeHex: gameOverrideHex,
        bladeHex: gameOverrideHex,
        hubRgb: rgb,
        edgeRgb: rgb,
      };
      visibleFans.forEach((fan) => {
        map[fan.id] = overrideComputed;
      });
      return map;
    }
    visibleFans.forEach((fan, idx) => {
      const settings = fan.useGlobalArgb ? activeProfile.globalArgb : fan.argb;
      map[fan.id] = computeArgbColors(settings, animTime, mascotTemp, idx * 0.6);
    });
    return map;
  }, [visibleFans, activeProfile.globalArgb, animTime, mascotTemp, gameOverrideHex]);

  const sampleArgb = useMemo(
    () => computeArgbColors(activeProfile.globalArgb, animTime, mascotTemp, 0),
    [activeProfile.globalArgb, animTime, mascotTemp]
  );

  // Safe, Hardware-Native OpenRGB Effect Apply (Static, Dual-Split, Breathing, Rainbow, Aurora/Water, Temp-Reactive!)
  const applyArgbToOpenRgbHardware = async (options?: {
    customZoneColors?: Record<string, string>;
    silent?: boolean;
    bandOverride?: MascotMood;
    customToast?: string;
  }) => {
    if (!openrgbConnected || !window.kirafan || openrgbDevices.length === 0) return;
    const zMap = options?.customZoneColors || zoneColors;
    const g = activeProfile.globalArgb;
    const brightness = g.enabled ? g.brightness : 0;

    // For temp-reactive, map directly to the exact vivid temperature band color scaled by brightness!
    const bandMood = options?.bandOverride || getMascotMood(mascotTemp);
    const bandColors = TEMP_REACTIVE_BANDS[bandMood];
    const primaryRgb =
      g.effect === 'temp-reactive'
        ? scaleBrightness(bandColors.hubRgb, brightness)
        : scaleBrightness(hexToRgb(g.primaryColor), brightness);
    const secondaryRgb =
      g.effect === 'temp-reactive'
        ? scaleBrightness(bandColors.edgeRgb, brightness)
        : scaleBrightness(hexToRgb(g.secondaryColor), brightness);

    let appliedCount = 0;
    for (const dev of openrgbDevices) {
      const isRam = dev.type === 'DRAM' || /ram|dram|ddr|vengeance|trident|fury|xpg|t-force/i.test(dev.name);
      const isEnabled = enabledOpenRgbDeviceIds[dev.id] ?? !isRam;
      if (!isEnabled) continue;

      const zoneRgbMap: Record<number, { r: number; g: number; b: number }> = {};
      if (g.effect === 'solid' || g.effect === 'breathing') {
        (dev.zones || []).forEach((z) => {
          const customHex = zMap[`${dev.id}:${z.id}`];
          if (customHex) {
            zoneRgbMap[z.id] = scaleBrightness(hexToRgb(customHex), brightness);
          }
        });
      }

      try {
        await window.kirafan.openrgbApplySmartEffect(
          dev.id,
          g.effect,
          primaryRgb,
          secondaryRgb,
          zoneRgbMap,
          g.speed
        );
        appliedCount++;
      } catch {
        // Ignore single-device disconnect mid-loop
      }
    }

    if (options?.customToast) {
      showToast(options.customToast);
    } else if (!options?.silent) {
      if (g.effect === 'temp-reactive') {
        showToast(
          `🌡️ Reativo à Temp aplicado: ${bandColors.label} (${Math.round(mascotTemp)}°C) em ${appliedCount} controlador(es)!`
        );
      } else {
        showToast(`Efeito "${g.effect}" aplicado no hardware (${appliedCount} controlador(es))! ✨`);
      }
    }
  };

  // Zero-flicker Temperature-Band auto-sync when effect === 'temp-reactive'
  const lastTempBandRef = useRef<MascotMood | null>(null);
  const lastTempSyncKeyRef = useRef<string>('');
  useEffect(() => {
    if (
      !openrgbConnected ||
      openrgbDevices.length === 0 ||
      activeProfile.globalArgb.effect !== 'temp-reactive' ||
      gameOverrideHex !== null
    ) {
      lastTempBandRef.current = null;
      lastTempSyncKeyRef.current = '';
      return;
    }

    const nextBand = getTempReactiveBand(mascotTemp, lastTempBandRef.current);
    const enabledSig = openrgbDevices
      .map((d) => {
        const isRam = d.type === 'DRAM' || /ram|dram|ddr|vengeance|trident|fury|xpg|t-force/i.test(d.name);
        return `${d.id}:${(enabledOpenRgbDeviceIds[d.id] ?? !isRam) ? 1 : 0}`;
      })
      .join(',');

    const syncKey = `${nextBand}|${activeProfile.globalArgb.enabled ? 1 : 0}|${activeProfile.globalArgb.brightness}|${enabledSig}`;
    if (syncKey !== lastTempSyncKeyRef.current) {
      const bandChanged = lastTempBandRef.current !== null && lastTempBandRef.current !== nextBand;
      lastTempBandRef.current = nextBand;
      lastTempSyncKeyRef.current = syncKey;
      const bandInfo = TEMP_REACTIVE_BANDS[nextBand];
      applyArgbToOpenRgbHardware({
        bandOverride: nextBand,
        silent: !bandChanged,
        customToast: bandChanged
          ? `🌡️ ARGB atualizado: ${bandInfo.label} (${Math.round(mascotTemp)}°C)`
          : undefined,
      });
    }
  }, [
    openrgbConnected,
    openrgbDevices,
    enabledOpenRgbDeviceIds,
    activeProfile.globalArgb.effect,
    activeProfile.globalArgb.enabled,
    activeProfile.globalArgb.brightness,
    mascotTemp,
    gameOverrideHex,
  ]);

  // Safe Game Sync single-shot state color trigger (NEVER floods SMBus!)
  const pushGameColorToOpenRgb = (hex: string) => {
    if (!openrgbConnected || !window.kirafan || openrgbDevices.length === 0) return;
    const isOff = hex === '#000000';
    const brightness = isOff ? 0 : activeProfile.globalArgb.brightness;
    const rgb = scaleBrightness(hexToRgb(hex), brightness);
    openrgbDevices.forEach((dev) => {
      const isRam = dev.type === 'DRAM' || /ram|dram|ddr|vengeance|trident|fury|xpg|t-force/i.test(dev.name);
      const isEnabled = enabledOpenRgbDeviceIds[dev.id] ?? !isRam;
      if (!isEnabled) return;
      window.kirafan?.openrgbApplySmartStatic(dev.id, rgb, {});
    });
  };

  const handleTriggerGameColor = (hex: string, label: string, flashHex?: string) => {
    if (flashHex) {
      setGameOverrideHex(flashHex);
      pushGameColorToOpenRgb(flashHex);
      setTimeout(() => {
        setGameOverrideHex(hex);
        pushGameColorToOpenRgb(hex);
      }, 220);
    } else {
      setGameOverrideHex(hex);
      pushGameColorToOpenRgb(hex);
    }
    showToast(label);
  };

  const updateActiveProfile = (updater: (p: typeof activeProfile) => typeof activeProfile) => {
    setConfig((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.id === activeProfile.id ? updater(p) : p)),
    }));
  };

  const handleUpdateFan = (updated: FanConfig) => {
    if (!useSimulation) {
      setConfig((prev) => ({
        ...prev,
        hardwareFanPrefs: {
          ...(prev.hardwareFanPrefs || {}),
          [updated.id]: {
            name: updated.name,
            model: updated.model,
            frameColor: updated.frameColor,
            sizeMm: updated.sizeMm,
            mode: updated.mode,
            curveId: updated.curveId,
            manualSpeed: updated.manualSpeed,
            paused: updated.paused,
            useGlobalArgb: updated.useGlobalArgb,
            argb: updated.argb,
          },
        },
      }));
    } else {
      updateActiveProfile((p) => ({
        ...p,
        fans: p.fans.map((f) => (f.id === updated.id ? updated : f)),
      }));
    }

    if (updated.mode === 'bios' && updated.hardwareControlId) {
      lastSentPwmRef.current[updated.id] = -1;
      window.kirafan?.resetFanPwm(updated.hardwareControlId);
    } else if (updated.mode === 'manual') {
      pushHardwarePwmNow(updated, updated.manualSpeed);
    }
  };

  const handleManualSpeedChange = (fan: FanConfig, speed: number) => {
    const updated: FanConfig = { ...fan, mode: 'manual', manualSpeed: speed };
    handleUpdateFan(updated);
  };

  const handleUpdateCurves = (curves: FanCurve[]) => {
    updateActiveProfile((p) => ({ ...p, curves }));
  };

  const handleUpdateGlobalArgb = (globalArgb: ArgbSettings) => {
    updateActiveProfile((p) => ({ ...p, globalArgb }));
  };

  const handleSyncAllFansToGlobal = () => {
    setFocusedArgbFanId(null);
    if (!useSimulation) {
      const nextPrefs = { ...(config.hardwareFanPrefs || {}) };
      realHardwareFans.forEach((f) => {
        nextPrefs[f.id] = { ...(nextPrefs[f.id] || {}), useGlobalArgb: true };
      });
      setConfig((prev) => ({ ...prev, hardwareFanPrefs: nextPrefs }));
    } else {
      updateActiveProfile((p) => ({
        ...p,
        fans: p.fans.map((f) => ({ ...f, useGlobalArgb: true })),
      }));
    }
  };

  const handleChangeMascotTempSensor = (sensorId: string) => {
    setConfig((prev) => ({ ...prev, mascotTempSensorId: sensorId }));
  };

  const handleApplyModelToAll = (model: FanModelId) => {
    const info = FAN_MODEL_CATALOG[model];
    if (!useSimulation) {
      const nextPrefs = { ...(config.hardwareFanPrefs || {}) };
      realHardwareFans.forEach((f) => {
        nextPrefs[f.id] = { ...(nextPrefs[f.id] || {}), model, frameColor: info.defaultFrame };
      });
      setConfig((prev) => ({ ...prev, hardwareFanPrefs: nextPrefs }));
    } else {
      updateActiveProfile((p) => ({
        ...p,
        fans: p.fans.map((f) => ({ ...f, model, frameColor: info.defaultFrame })),
      }));
    }
    showToast(`Todas as fans atualizadas para ${info.brand} ${info.name}! ✨`);
  };

  const handleIdentifyFan = (fanId: string) => {
    const fan = visibleFans.find((f) => f.id === fanId);
    setIdentifyingIds((prev) => ({ ...prev, [fanId]: Date.now() + 4000 }));
    if (fan) {
      pushHardwarePwmNow(fan, 100);
      showToast(`Pulso 100% enviado para ${fan.name} por 4s! 🌀`);
    }
  };

  const handleUpdateCustomMascot = (mood: MascotMood, dataUrl?: string) => {
    setConfig((prev) => ({
      ...prev,
      customMascots: { ...prev.customMascots, [mood]: dataUrl },
    }));
  };

  const handleConnectOpenRgb = async (host: string, port: number) => {
    if (!window.kirafan) {
      setOpenrgbError('Execute no App Desktop para conectar ao OpenRGB SDK local.');
      return;
    }
    setOpenrgbError(null);
    const res = await window.kirafan.openrgbConnect(host, port);
    if (res.connected) {
      setOpenrgbConnected(true);
      const devs = res.devices || [];
      setOpenrgbDevices(devs);
      // Leave RAM unchecked by default for safety; non-RAM devices ready for applySmartStatic!
      const defaultEnabled: Record<number, boolean> = {};
      devs.forEach((d) => {
        const isRam = d.type === 'DRAM' || /ram|dram|ddr|vengeance|trident|fury|xpg|t-force/i.test(d.name);
        defaultEnabled[d.id] = !isRam;
      });
      setEnabledOpenRgbDeviceIds(defaultEnabled);
      showToast(`OpenRGB conectado! ${devs.length} dispositivo(s) prontos (zonas ARGB ajustadas automaticamente) ✨`);
    } else {
      setOpenrgbConnected(false);
      setOpenrgbError(res.error || 'Não foi possível conectar ao OpenRGB.');
    }
  };

  const handleDisconnectOpenRgb = async () => {
    await window.kirafan?.openrgbDisconnect();
    setOpenrgbConnected(false);
    setOpenrgbDevices([]);
  };

  const handleExport = async () => {
    if (window.kirafan) {
      const res = await window.kirafan.exportConfig(config);
      if (res.ok) showToast('Perfil exportado com sucesso! 💾');
    }
  };

  const handleImport = async () => {
    if (window.kirafan) {
      const res = await window.kirafan.importConfig();
      if (res.ok && res.data) {
        setConfig(res.data);
        showToast('Perfil importado! 🌸');
      }
    }
  };

  const handleResetBiosAll = () => {
    lastSentPwmRef.current = {};
    window.kirafan?.resetAllFans();
    const nextPrefs = { ...(config.hardwareFanPrefs || {}) };
    realHardwareFans.forEach((f) => {
      nextPrefs[f.id] = { ...(nextPrefs[f.id] || {}), mode: 'bios' };
    });
    setConfig((prev) => ({ ...prev, hardwareFanPrefs: nextPrefs }));
    showToast('Todas as fans devolvidas para a BIOS padrão!');
  };

  const activeLayout = config.layoutMode || 'scene';
  const isSceneActive = activeTab === 'dashboard' && activeLayout === 'scene';
  const isHologramActive = activeTab === 'dashboard' && activeLayout === 'hologram';
  const isClassicActive = activeTab === 'dashboard' && activeLayout === 'classic';

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden">
      {/* ============ UNIFIED ULTRA-CLEAN SINGLE-ROW TOP BAR (MATCHING MOCKUP!) ============ */}
      <header className="titlebar-drag flex h-13 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#161324]/85 px-4 backdrop-blur-xl">
        {/* Left: Brand + Clean Inline Nav Items */}
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl shadow-md"
              style={{ background: 'linear-gradient(135deg, var(--accent-cyan), var(--accent-pink))' }}
            >
              <Fan className="h-4.5 w-4.5 text-[#161322] animate-[fan-spin_6s_linear_infinite]" />
            </div>
            <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)]">
              KiraFan
            </span>
          </div>

          <nav className="titlebar-no-drag flex items-center gap-1">
            <button
              onClick={() => {
                setConfig((prev) => ({ ...prev, layoutMode: 'scene' }));
                setActiveTab('dashboard');
              }}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition"
              style={{
                backgroundColor: isSceneActive ? 'rgba(255, 140, 198, 0.18)' : 'transparent',
                border: `1px solid ${isSceneActive ? 'rgba(255, 140, 198, 0.5)' : 'transparent'}`,
                color: isSceneActive ? '#ff8cc6' : 'var(--text-muted)',
              }}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Minhas Fans
            </button>

            <button
              onClick={() => {
                setConfig((prev) => ({ ...prev, layoutMode: 'hologram' }));
                setActiveTab('dashboard');
              }}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition"
              style={{
                backgroundColor: isHologramActive ? 'rgba(140, 232, 255, 0.16)' : 'transparent',
                border: `1px solid ${isHologramActive ? 'rgba(140, 232, 255, 0.5)' : 'transparent'}`,
                color: isHologramActive ? '#8ce8ff' : 'var(--text-muted)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Holograma
            </button>

            <button
              onClick={() => setActiveTab('curves')}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition"
              style={{
                backgroundColor: activeTab === 'curves' ? 'rgba(199, 158, 255, 0.16)' : 'transparent',
                color: activeTab === 'curves' ? '#c79eff' : 'var(--text-muted)',
              }}
            >
              <Activity className="h-3.5 w-3.5" />
              Curvas
            </button>

            <button
              onClick={() => setActiveTab('argb')}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition"
              style={{
                backgroundColor: activeTab === 'argb' ? 'rgba(255, 140, 198, 0.16)' : 'transparent',
                color: activeTab === 'argb' ? '#ff8cc6' : 'var(--text-muted)',
              }}
            >
              <Palette className="h-3.5 w-3.5" />
              ARGB
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition"
              style={{
                backgroundColor: activeTab === 'settings' ? 'rgba(140, 232, 255, 0.16)' : 'transparent',
                color: activeTab === 'settings' ? '#8ce8ff' : 'var(--text-muted)',
              }}
            >
              <Settings className="h-3.5 w-3.5" />
              Config
            </button>
          </nav>
        </div>

        {/* Right: Minimal Subtle Indicators + Native Window Controls */}
        <div className="titlebar-no-drag flex items-center gap-1.5">
          {!useSimulation && (hiddenZeroRpmCount > 0 || showZeroRpmHeaders) && (
            <button
              onClick={() => setShowZeroRpmHeaders((v) => !v)}
              title={showZeroRpmHeaders ? 'Ocultar headers 0 RPM' : `Mostrar ${hiddenZeroRpmCount} headers sem RPM`}
              className="flex h-7 items-center gap-1 rounded-lg bg-white/[0.05] px-2 text-[10px] font-bold text-[#94a3b8] hover:text-white"
            >
              {showZeroRpmHeaders ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              <span>+{hiddenZeroRpmCount}</span>
            </button>
          )}

          <button
            onClick={() =>
              setConfig((prev) => ({ ...prev, simulationMode: !prev.simulationMode }))
            }
            title="Alternar entre Hardware Real e Modo Demo"
            className="flex h-7 items-center gap-1.5 rounded-lg bg-white/[0.05] px-2.5 text-[10px] font-bold text-[#cbd5e1] hover:bg-white/[0.09]"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: useSimulation ? 'var(--accent-peach)' : 'var(--accent-mint)',
              }}
            />
            <span>{useSimulation ? 'Demo' : 'PC Real'}</span>
          </button>

          {!useSimulation && isElectron && (
            <button
              onClick={handleResetBiosAll}
              title="Restaurar todas as fans para BIOS"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94a3b8] hover:bg-white/[0.06] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            onClick={() =>
              setConfig((prev) => ({
                ...prev,
                theme: prev.theme === 'midnight-kawaii' ? 'pastel-dream' : 'midnight-kawaii',
              }))
            }
            title="Alternar tema"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94a3b8] hover:bg-white/[0.06] hover:text-[#ff8cc6]"
          >
            {config.theme === 'midnight-kawaii' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {isElectron && (
            <div className="ml-1 flex items-center gap-0.5 border-l border-white/10 pl-2">
              <button
                onClick={() => window.kirafan?.minimize()}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94a3b8] hover:bg-white/[0.07] hover:text-white"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => window.kirafan?.maximize()}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94a3b8] hover:bg-white/[0.07] hover:text-white"
              >
                <Square className="h-3 w-3" />
              </button>
              <button
                onClick={() => window.kirafan?.minimizeToTray()}
                title="Esconder na bandeja"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#94a3b8] hover:bg-[#ff5c77]/20 hover:text-[#ff7a8a]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* ============ AUTOMATIC GITHUB UPDATE BANNER (1-CLICK DOWNLOAD & INSTALL) ============ */}
      {isElectron &&
        updateStatus &&
        !updateBannerDismissed &&
        (updateStatus.state === 'available' ||
          updateStatus.state === 'downloading' ||
          updateStatus.state === 'installing') && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#ff8cc6]/20 via-[#c79eff]/20 to-[#8ce8ff]/20 px-5 py-2 text-xs border-b border-[#ff8cc6]/35">
            <div className="flex items-center gap-2.5 font-bold text-[#fdf6ff]">
              <Sparkles className="h-4 w-4 shrink-0 text-[#ff8cc6]" />
              {updateStatus.state === 'available' && (
                <span>
                  Nova atualização do KiraFan disponível:{' '}
                  <strong className="text-[#8ce8ff]">v{updateStatus.latestVersion}</strong>! Atualize em 1 clique mantendo todas as suas configurações.
                </span>
              )}
              {updateStatus.state === 'downloading' && (
                <div className="flex items-center gap-3">
                  <span>
                    Baixando <strong>KiraFan v{updateStatus.latestVersion}</strong>...{' '}
                    <span className="font-mono-num text-[#8ce8ff]">{updateStatus.progress}%</span>
                  </span>
                  <div className="h-2 w-36 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${updateStatus.progress}%`,
                        background: 'linear-gradient(90deg, #ff8cc6, #8ce8ff)',
                      }}
                    />
                  </div>
                </div>
              )}
              {updateStatus.state === 'installing' && (
                <span className="text-[#8ef5cb]">
                  Download concluído! Instalando <strong>v{updateStatus.latestVersion}</strong> e reiniciando o KiraFan automaticamente... ✨
                </span>
              )}
            </div>

            {updateStatus.state === 'available' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.kirafan?.downloadAndInstallUpdate()}
                  className="flex items-center gap-1.5 rounded-xl px-3.5 py-1 text-xs font-extrabold text-[#161322] shadow-md transition hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg, #ff8cc6, #8ce8ff)' }}
                >
                  <Download className="h-3.5 w-3.5" />
                  Atualizar Agora (1 Clique)
                </button>
                <button
                  onClick={() => window.kirafan?.openExternalUrl(updateStatus.releaseUrl)}
                  className="rounded-xl bg-white/[0.08] px-2.5 py-1 text-[11px] font-bold text-[#cbd5e1] hover:bg-white/[0.14]"
                >
                  Ver Novidades
                </button>
                <button
                  onClick={() => setUpdateBannerDismissed(true)}
                  title="Lembrar depois"
                  className="flex h-6 w-6 items-center justify-center rounded-lg text-[#94a3b8] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

      {/* ============ ADMIN ELEVATION NOTICE ============ */}
      {isElectron && bridgeStatus.running && !bridgeStatus.isAdmin && !useSimulation && (
        <div className="flex items-center justify-between gap-3 bg-[var(--accent-peach)]/15 px-5 py-1.5 text-xs border-b border-[var(--accent-peach)]/30">
          <div className="flex items-center gap-2 font-bold text-[var(--accent-peach)]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              Sem permissão de Administrador só aparece a GPU. Clique ao lado para liberar os conectores PWM da sua placa-mãe!
            </span>
          </div>
          <button
            onClick={() => window.kirafan?.relaunchAdmin()}
            className="shrink-0 rounded-xl bg-[var(--accent-peach)] px-3 py-1 text-xs font-extrabold text-[#161322] hover:opacity-90"
          >
            Reiniciar como Admin 🛡️
          </button>
        </div>
      )}

      {/* ============ PAWNIO KERNEL DRIVER NOTICE ============ */}
      {isElectron &&
        bridgeStatus.running &&
        bridgeStatus.isAdmin &&
        bridgeStatus.pawnIoInstalled === false &&
        !useSimulation && (
          <div className="flex items-center justify-between gap-3 bg-[var(--accent-cyan)]/14 px-5 py-1.5 text-xs border-b border-[var(--accent-cyan)]/30">
            <div className="flex items-center gap-2 font-bold text-[var(--accent-cyan)]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                Driver <strong>PawnIO</strong> não instalado — instale o driver assinado oficial (aceito pelo Windows Defender e Vanguard) para liberar sensores da CPU e fans da placa-mãe!
              </span>
            </div>
            <button
              onClick={async () => {
                showToast('🛡️ Instalando driver PawnIO integrado...');
                const res = await window.kirafan?.installPawnIo();
                if (res?.ok) {
                  showToast(`✅ PawnIO ${res.version ? `v${res.version} ` : ''}instalado! Sensores da placa-mãe recarregados!`);
                } else if (res?.openedBrowser) {
                  showToast('Abrindo download oficial do PawnIO no navegador...');
                } else {
                  showToast(`⚠️ Não foi possível instalar o PawnIO: ${res?.error || 'tente novamente'}`);
                }
              }}
              className="shrink-0 rounded-xl bg-[var(--accent-cyan)] px-3 py-1 text-xs font-extrabold text-[#161322] hover:opacity-90"
            >
              Instalar PawnIO Integrado 🛡️
            </button>
          </div>
        )}

      {/* ============ MAIN WORKSPACE ============ */}
      <main className="flex-1 overflow-y-auto px-5 py-4">
        {isSceneActive && (
          <SceneHeroDashboard
            fans={visibleFans}
            runtimes={runtimes}
            curves={activeProfile.curves}
            sensors={activeSensors}
            cpuLoad={useSimulation ? simLoad : realCpuLoad}
            gpuLoad={useSimulation ? Math.max(8, Math.round(simLoad * 0.82)) : realGpuLoad}
            computedFanArgb={computedFanArgb}
            sampleArgb={sampleArgb}
            globalArgbEnabled={activeProfile.globalArgb.enabled}
            hardwareControls={hardwareControls}
            useSimulation={useSimulation}
            isAdmin={bridgeStatus.isAdmin}
            temperature={mascotTemp}
            tempSensorId={config.mascotTempSensorId || 'max'}
            tempSensorLabel={mascotSensorName}
            onChangeTempSensor={handleChangeMascotTempSensor}
            avatarPackId={config.avatarPackId || 'kira'}
            customMascots={config.customMascots}
            customMascotBlend={config.customMascotBlend || 'remove-black'}
            onUpdateFan={handleUpdateFan}
            onManualSpeedChange={handleManualSpeedChange}
            onIdentifyFan={handleIdentifyFan}
            onOpenArgbForFan={(fid) => {
              setFocusedArgbFanId(fid);
              setActiveTab('argb');
            }}
            onOpenAvatarSettings={() => {
              setSettingsSubTab('avatars');
              setActiveTab('settings');
            }}
          />
        )}

        {isHologramActive && (
          <HologramDashboard
            fans={visibleFans}
            runtimes={runtimes}
            curves={activeProfile.curves}
            sensors={activeSensors}
            cpuLoad={useSimulation ? simLoad : realCpuLoad}
            gpuLoad={useSimulation ? Math.max(8, Math.round(simLoad * 0.82)) : realGpuLoad}
            computedFanArgb={computedFanArgb}
            sampleArgb={sampleArgb}
            globalArgbEnabled={activeProfile.globalArgb.enabled}
            temperature={mascotTemp}
            avatarPackId={config.avatarPackId || 'kira'}
            customMascots={config.customMascots}
            customMascotBlend={config.customMascotBlend || 'remove-black'}
            hologramScanlines={config.hologramScanlines ?? true}
            profiles={config.profiles}
            activeProfileId={activeProfile.id}
            openrgbConnected={openrgbConnected}
            onToggleScanlines={() =>
              setConfig((prev) => ({
                ...prev,
                hologramScanlines: !(prev.hologramScanlines ?? true),
              }))
            }
            onToggleArgbSync={() => setActiveTab('argb')}
            onSelectProfile={(pid) => {
              setConfig((prev) => ({ ...prev, activeProfileId: pid }));
              const prof = config.profiles.find((p) => p.id === pid);
              if (prof) showToast(`Perfil ativado: ${prof.icon} ${prof.name}`);
            }}
            onResetBiosAll={handleResetBiosAll}
            onUpdateFan={handleUpdateFan}
            onManualSpeedChange={handleManualSpeedChange}
            onIdentifyFan={handleIdentifyFan}
            onOpenCurves={() => setActiveTab('curves')}
            onOpenAvatarSettings={() => {
              setSettingsSubTab('avatars');
              setActiveTab('settings');
            }}
            onOpenModelSettings={() => {
              setSettingsSubTab('models');
              setActiveTab('settings');
            }}
          />
        )}

        {isClassicActive && (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            {/* Left Sleek Column: FULL-BODY Kira-chan + 4 Clean Main Temps */}
            <div className="w-full shrink-0 space-y-3 lg:w-[290px] xl:w-[310px]">
              <MascotWidget
                temperature={mascotTemp}
                avatarPackId={config.avatarPackId || 'kira'}
                customMascots={config.customMascots}
                simulationMode={useSimulation}
                simLoad={simLoad}
                onChangeSimLoad={setSimLoad}
                onOpenAvatarSettings={() => {
                  setSettingsSubTab('avatars');
                  setActiveTab('settings');
                }}
              />

              <SensorsSidebar
                sensors={activeSensors}
                selectedSensorId={config.mascotTempSensorId}
                onSelectSensor={(sid) =>
                  setConfig((prev) => ({
                    ...prev,
                    mascotTempSensorId: prev.mascotTempSensorId === sid ? 'max' : sid,
                  }))
                }
              />
            </div>

            {/* Right Main Area: Fans Directly at the Top (Zero Clutter!) */}
            <div className="min-w-0 flex-1">
              {visibleFans.length === 0 ? (
                <div className="kawaii-card rounded-3xl p-8 text-center">
                  <p className="font-display text-base font-bold text-[var(--text-primary)]">
                    Nenhuma fan controlável detectada ainda
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Clique em <strong>Reiniciar como Admin 🛡️</strong> no topo para ler os conectores PWM da sua placa-mãe, ou ative o <strong>Modo Demo</strong> para pré-visualizar.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 2xl:grid-cols-3">
                  {visibleFans.map((fan) => (
                    <FanCard
                      key={fan.id}
                      fan={fan}
                      runtime={
                        runtimes[fan.id] || {
                          id: fan.id,
                          rpm: 0,
                          pwm: 40,
                          targetPwm: 40,
                          identifying: false,
                        }
                      }
                      curves={activeProfile.curves}
                      argbColors={computedFanArgb[fan.id] || sampleArgb}
                      argbEnabled={
                        fan.useGlobalArgb ? activeProfile.globalArgb.enabled : fan.argb.enabled
                      }
                      hardwareControls={hardwareControls}
                      useSimulation={useSimulation}
                      isAdmin={bridgeStatus.isAdmin}
                      onUpdateFan={handleUpdateFan}
                      onManualSpeedChange={handleManualSpeedChange}
                      onIdentifyFan={handleIdentifyFan}
                      onOpenArgbForFan={(fid) => {
                        setFocusedArgbFanId(fid);
                        setActiveTab('argb');
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'curves' && (
          <CurveEditor
            curves={activeProfile.curves}
            fans={visibleFans}
            sensors={activeSensors}
            fanPwmMap={Object.fromEntries(
              Object.entries(runtimes).map(([k, v]) => [k, v.pwm])
            )}
            hysteresisMemory={hysteresisMemRef.current}
            onUpdateCurves={handleUpdateCurves}
          />
        )}

        {activeTab === 'argb' && (
          <ArgbStudio
            fans={visibleFans}
            runtimes={runtimes}
            globalArgb={activeProfile.globalArgb}
            computedFanArgb={computedFanArgb}
            focusedFanId={focusedArgbFanId}
            onSelectFocusFan={setFocusedArgbFanId}
            onSyncAllFansToGlobal={handleSyncAllFansToGlobal}
            onUpdateGlobalArgb={handleUpdateGlobalArgb}
            onUpdateFan={handleUpdateFan}
            mascotTemp={mascotTemp}
            mascotSensorName={mascotSensorName}
            mascotTempSensorId={config.mascotTempSensorId || 'max'}
            onChangeTempSensor={handleChangeMascotTempSensor}
            openrgbConnected={openrgbConnected}
            openrgbDevices={openrgbDevices}
            openrgbError={openrgbError}
            enabledOpenRgbDeviceIds={enabledOpenRgbDeviceIds}
            zoneColors={zoneColors}
            onToggleOpenRgbDevice={(devId, en) =>
              setEnabledOpenRgbDeviceIds((prev) => ({ ...prev, [devId]: en }))
            }
            onChangeZoneColor={(devId, zoneId, hex) => {
              const next = { ...zoneColors, [`${devId}:${zoneId}`]: hex };
              setZoneColors(next);
            }}
            onApplyArgbToHardware={() => applyArgbToOpenRgbHardware()}
            onResizeZone={async (devId, zoneId, newSize) => {
              const res = await window.kirafan?.openrgbResizeZone(devId, zoneId, newSize);
              if (res?.ok && res.devices) {
                setOpenrgbDevices(res.devices);
                showToast(`Zona atualizada para ${newSize} LEDs! ✨`);
              }
            }}
            onConnectOpenRgb={handleConnectOpenRgb}
            onDisconnectOpenRgb={handleDisconnectOpenRgb}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            key={settingsSubTab}
            initialSubTab={settingsSubTab}
            avatarPackId={config.avatarPackId || 'kira'}
            customMascots={config.customMascots}
            customMascotBlend={config.customMascotBlend || 'remove-black'}
            fans={visibleFans}
            sampleArgb={sampleArgb}
            openrgbConnected={openrgbConnected}
            bridgeStatus={bridgeStatus}
            updateStatus={updateStatus}
            onNotify={showToast}
            onSelectAvatarPack={(packId) => {
              setConfig((prev) => ({ ...prev, avatarPackId: packId }));
              showToast('Personagem atualizado! ✨');
            }}
            onUpdateCustomMascot={handleUpdateCustomMascot}
            onChangeCustomMascotBlend={(mode) => {
              setConfig((prev) => ({ ...prev, customMascotBlend: mode }));
              showToast('Modo de fundo do GIF atualizado! ✨');
            }}
            onApplyModelToAll={handleApplyModelToAll}
            onTriggerGameColor={handleTriggerGameColor}
            onRestoreNormalArgb={() => {
              setGameOverrideHex(null);
              applyArgbToOpenRgbHardware();
              showToast('Cores restauradas ao padrão normal ✨');
            }}
          />
        )}
      </main>

      {toast && (
        <div className="pointer-events-none fixed right-5 bottom-5 z-50 rounded-2xl bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-primary)] border-2 border-[var(--accent-pink)] shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
