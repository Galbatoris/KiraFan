export type FanModelId =
  | 'aigo-inf32t'
  | 'aigo-ar12pro'
  | 'lianli-sl-inf'
  | 'lianli-tl-lcd'
  | 'corsair-ql'
  | 'nzxt-f120'
  | 'thermalright-c12'
  | 'deepcool-fc120'
  | 'coolermaster-halo2'
  | 'risemode-crystal'
  | 'sakura-argb'
  | 'noctua-a12';

export type FrameColorId = 'white' | 'black' | 'pastel-pink' | 'classic-brown';

export type ArgbEffectId =
  | 'solid'
  | 'rainbow'
  | 'breathing'
  | 'dual-split'
  | 'temp-reactive'
  | 'aurora';

export type CurveType = 'graph' | 'linear' | 'flat' | 'mix' | 'sync';

export type MascotMood = 'cold' | 'normal' | 'gaming' | 'hot';

export type AvatarPackId = 'kira' | 'capy' | 'yumi' | 'vexia' | 'kageha' | 'ren' | 'kuro';

export interface VoiceSettings {
  enabled: boolean;
  volume: number; // 0-100
  mode: 'both' | 'voice-only' | 'sfx-only';
  cooldownSec: number; // anti-spam cooldown in seconds
  voiceName: string; // 'auto' or exact SpeechSynthesisVoice name
}

export interface CustomVoiceClips {
  cold?: string; // base64 audio data URL
  normal?: string;
  gaming?: string;
  hot?: string;
}

export type AppTheme = 'midnight-kawaii' | 'pastel-dream';

export type DashboardLayoutMode = 'scene' | 'hologram' | 'classic';

export type CustomMascotBlendMode = 'remove-black' | 'glass-frame' | 'transparent';

export interface CurvePoint {
  temp: number; // 20 - 100 °C
  speed: number; // 0 - 100 %
}

export interface FanCurve {
  id: string;
  name: string;
  color: string;
  type: CurveType;
  sensorId: string;
  points: CurvePoint[]; // for graph
  minTemp: number; // for linear
  maxTemp: number;
  minSpeed: number;
  maxSpeed: number;
  flatSpeed: number; // for flat
  hysteresis: number; // °C
  mixMode: 'max' | 'avg'; // for mix
  mixCurveIds: string[];
  syncFanId?: string; // for sync
}

export interface ArgbSettings {
  enabled: boolean;
  effect: ArgbEffectId;
  primaryColor: string; // hex (hub / main)
  secondaryColor: string; // hex (infinity edge / secondary)
  brightness: number; // 0-100
  speed: number; // 1-100
  tempSensorId?: string;
}

export interface FanConfig {
  id: string;
  name: string;
  location: string;
  hardwareControlId?: string; // maps to LibreHardwareMonitor control sensor ID
  hardwareRpmId?: string; // maps to LibreHardwareMonitor fan sensor ID
  model: FanModelId;
  frameColor: FrameColorId;
  sizeMm: 120 | 140;
  maxRpm: number;
  mode: 'curve' | 'manual' | 'bios';
  curveId: string;
  manualSpeed: number; // 0-100
  paused: boolean;
  useGlobalArgb: boolean;
  argb: ArgbSettings;
  openrgbDeviceId?: number | null;
  openrgbZoneId?: number | null;
}

export interface TempSensor {
  id: string;
  name: string;
  hardware: string;
  category: 'cpu' | 'gpu' | 'motherboard' | 'storage' | 'cooler' | 'memory' | 'other';
  value: number;
  history: number[];
}

export interface FanRuntime {
  id: string;
  rpm: number;
  pwm: number;
  targetPwm: number;
  identifying: boolean;
}

export interface OpenRGBZone {
  id: number;
  name: string;
  ledCount: number;
}

export interface OpenRGBDevice {
  id: number;
  name: string;
  vendor?: string;
  type: string;
  ledCount: number;
  zones: OpenRGBZone[];
}

export interface BridgeStatus {
  available: boolean;
  running: boolean;
  isAdmin: boolean;
  pawnIoInstalled?: boolean;
  pawnIoVersion?: string | null;
  error: string | null;
}

export interface CustomMascotImages {
  cold?: string;
  normal?: string;
  gaming?: string;
  hot?: string;
}

export interface KiraFanProfile {
  id: string;
  name: string;
  icon: string;
  description: string;
  fans: FanConfig[];
  curves: FanCurve[];
  globalArgb: ArgbSettings;
}

export interface AppConfig {
  theme: AppTheme;
  layoutMode?: DashboardLayoutMode;
  hologramScanlines?: boolean;
  activeProfileId: string;
  profiles: KiraFanProfile[];
  hardwareFanPrefs?: Record<string, Partial<FanConfig>>;
  avatarPackId?: AvatarPackId;
  customMascots: CustomMascotImages;
  customMascotBlend?: CustomMascotBlendMode;
  voice?: VoiceSettings;
  customVoices?: CustomVoiceClips;
  mascotTempSensorId: string; // 'max' or sensor id
  simulationMode: boolean;
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface ComputedArgbColors {
  hubHex: string;
  edgeHex: string;
  bladeHex: string;
  hubRgb: RGB;
  edgeRgb: RGB;
}
