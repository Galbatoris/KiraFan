import { AppConfig, BridgeStatus, OpenRGBDevice, RGB } from './types';

export interface HardwareControlInfo {
  id: string;
  index?: number;
  name: string;
  hardware: string;
  category: string;
  value: number;
  controllable: boolean;
  minSoftwareValue?: number;
  maxSoftwareValue?: number;
  controlMode?: string;
  matchedRpmId?: string | null;
  matchedRpm?: number;
}

export interface HardwareFanRpmInfo {
  id: string;
  index?: number;
  name: string;
  hardware: string;
  category: string;
  rpm: number;
}

export interface TelemetryPayload {
  type: 'telemetry';
  isAdmin: boolean;
  pawnIoInstalled?: boolean;
  pawnIoVersion?: string | null;
  timestamp: number;
  temperatures: {
    id: string;
    name: string;
    hardware: string;
    category: 'cpu' | 'gpu' | 'motherboard' | 'storage' | 'cooler' | 'memory' | 'other';
    value: number;
  }[];
  fans: HardwareFanRpmInfo[];
  controls: HardwareControlInfo[];
  loads: {
    id: string;
    name: string;
    hardware: string;
    category: string;
    value: number;
  }[];
}

export interface BridgeAckPayload {
  type: 'ack';
  cmd: string;
  id?: string;
  value?: number;
  ok: boolean;
  error?: string | null;
}

export interface LoLLiveState {
  inMatch: boolean;
  champion?: string;
  level?: number;
  hpPct?: number;
  isDead?: boolean;
  respawnTimer?: number;
  rUnlocked?: boolean;
  tookDamage?: boolean;
  celebration?: string | null;
}

export interface UpdateStatusPayload {
  state: 'idle' | 'checking' | 'available' | 'up-to-date' | 'downloading' | 'installing' | 'error';
  currentVersion: string;
  latestVersion: string | null;
  releaseUrl: string;
  downloadUrl: string | null;
  fileName: string | null;
  progress: number;
  error: string | null;
}

export interface KiraFanAPI {
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  close: () => Promise<void>;
  minimizeToTray: () => Promise<void>;
  relaunchAdmin: () => Promise<boolean>;
  getAutoStart: () => Promise<{ enabled: boolean; startMinimized: boolean }>;
  setAutoStart: (
    enabled: boolean,
    startMinimized?: boolean
  ) => Promise<{ ok: boolean; enabled: boolean; startMinimized?: boolean; requiresAdmin?: boolean; error?: string }>;
  getPawnIoStatus: () => Promise<{ installed: boolean; version: string | null }>;
  installPawnIo: () => Promise<{
    ok: boolean;
    installed: boolean;
    version: string | null;
    openedBrowser?: boolean;
    error?: string;
  }>;
  openPawnIoDownload: () => Promise<{ ok: boolean; url: string; site: string }>;
  getUpdateState: () => Promise<UpdateStatusPayload>;
  checkForUpdates: () => Promise<UpdateStatusPayload>;
  downloadAndInstallUpdate: () => Promise<UpdateStatusPayload>;
  onUpdateStatus: (cb: (status: UpdateStatusPayload) => void) => () => void;
  openExternalUrl: (url: string) => Promise<boolean>;
  getBridgeStatus: () => Promise<BridgeStatus>;
  setFanPwm: (id: string, value: number) => Promise<boolean>;
  resetFanPwm: (id: string) => Promise<boolean>;
  resetAllFans: () => Promise<boolean>;
  onTelemetry: (cb: (data: TelemetryPayload) => void) => () => void;
  onBridgeStatus: (cb: (status: BridgeStatus) => void) => () => void;
  onBridgeAck: (cb: (ack: BridgeAckPayload) => void) => () => void;
  openrgbConnect: (
    host?: string,
    port?: number
  ) => Promise<{ connected: boolean; devices: OpenRGBDevice[]; error?: string }>;
  openrgbDisconnect: () => Promise<{ connected: boolean; devices: OpenRGBDevice[] }>;
  openrgbStatus: () => Promise<{ connected: boolean; host: string; port: number; devices: OpenRGBDevice[] }>;
  openrgbSetCustomMode: (deviceId: number) => Promise<boolean>;
  openrgbUpdateDevice: (deviceId: number, colors: RGB[]) => Promise<boolean>;
  openrgbUpdateZone: (deviceId: number, zoneId: number, colors: RGB[]) => Promise<boolean>;
  openrgbApplySmartStatic: (
    deviceId: number,
    fallbackRgb: RGB,
    zoneRgbMap?: Record<number, RGB>
  ) => Promise<boolean>;
  openrgbApplySmartEffect: (
    deviceId: number,
    effect: string,
    primaryRgb: RGB,
    secondaryRgb: RGB,
    zoneRgbMap?: Record<number, RGB>,
    speedPct?: number
  ) => Promise<boolean>;
  openrgbResizeZone: (
    deviceId: number,
    zoneId: number,
    newSize: number
  ) => Promise<{ ok: boolean; devices: OpenRGBDevice[] }>;
  openrgbOpenDownload: () => Promise<boolean>;
  openrgbLaunchExe: () => Promise<{ ok: boolean; exePath?: string; error?: string }>;
  lolWatcherStart: () => Promise<boolean>;
  lolWatcherStop: () => Promise<boolean>;
  getScreenSourceId: () => Promise<string | null>;
  onLoLUpdate: (cb: (state: LoLLiveState) => void) => () => void;
  onOpenrgbStatus: (
    cb: (status: { connected: boolean; devices: OpenRGBDevice[]; error?: string }) => void
  ) => () => void;
  loadConfig: () => Promise<AppConfig | null>;
  saveConfig: (config: AppConfig) => Promise<boolean>;
  exportConfig: (config: AppConfig) => Promise<{ ok: boolean; filePath?: string }>;
  importConfig: () => Promise<{ ok: boolean; data?: AppConfig; error?: string }>;
  updateTrayInfo: (info: { cpuTemp?: number; gpuTemp?: number }) => Promise<void>;
  onTrayProfileSelect: (cb: (profileId: string) => void) => () => void;
}

declare global {
  interface Window {
    kirafan?: KiraFanAPI;
  }
}
