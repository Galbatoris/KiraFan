const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kirafan', {
  // Window controls
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  minimizeToTray: () => ipcRenderer.invoke('window:tray'),
  relaunchAdmin: () => ipcRenderer.invoke('app:relaunch-admin'),
  getAutoStart: () => ipcRenderer.invoke('app:autostart-get'),
  setAutoStart: (enabled, startMinimized = true) =>
    ipcRenderer.invoke('app:autostart-set', { enabled, startMinimized }),
  getPawnIoStatus: () => ipcRenderer.invoke('app:pawnio-status'),
  installPawnIo: () => ipcRenderer.invoke('app:pawnio-install'),
  openPawnIoDownload: () => ipcRenderer.invoke('app:pawnio-download'),
  getUpdateState: () => ipcRenderer.invoke('update:get-state'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadAndInstallUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateStatus: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },
  openExternalUrl: (url) => ipcRenderer.invoke('app:open-external', url),

  // Hardware Bridge (LibreHardwareMonitor)
  getBridgeStatus: () => ipcRenderer.invoke('hw:status'),
  setFanPwm: (id, value) => ipcRenderer.invoke('hw:set-pwm', { id, value }),
  resetFanPwm: (id) => ipcRenderer.invoke('hw:reset-pwm', { id }),
  resetAllFans: () => ipcRenderer.invoke('hw:reset-all'),
  onTelemetry: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('hw:telemetry', handler);
    return () => ipcRenderer.removeListener('hw:telemetry', handler);
  },
  onBridgeStatus: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('hw:status', handler);
    return () => ipcRenderer.removeListener('hw:status', handler);
  },
  onBridgeAck: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('hw:ack', handler);
    return () => ipcRenderer.removeListener('hw:ack', handler);
  },

  // OpenRGB ARGB Bridge
  openrgbConnect: (host, port) => ipcRenderer.invoke('argb:connect', { host, port }),
  openrgbDisconnect: () => ipcRenderer.invoke('argb:disconnect'),
  openrgbStatus: () => ipcRenderer.invoke('argb:status'),
  openrgbSetCustomMode: (deviceId) => ipcRenderer.invoke('argb:set-custom-mode', { deviceId }),
  openrgbUpdateDevice: (deviceId, colors) => ipcRenderer.invoke('argb:update-device', { deviceId, colors }),
  openrgbUpdateZone: (deviceId, zoneId, colors) => ipcRenderer.invoke('argb:update-zone', { deviceId, zoneId, colors }),
  openrgbApplySmartStatic: (deviceId, fallbackRgb, zoneRgbMap) =>
    ipcRenderer.invoke('argb:apply-smart-static', { deviceId, fallbackRgb, zoneRgbMap }),
  openrgbApplySmartEffect: (deviceId, effect, primaryRgb, secondaryRgb, zoneRgbMap, speedPct) =>
    ipcRenderer.invoke('argb:apply-smart-effect', {
      deviceId,
      effect,
      primaryRgb,
      secondaryRgb,
      zoneRgbMap,
      speedPct,
    }),
  openrgbResizeZone: (deviceId, zoneId, newSize) =>
    ipcRenderer.invoke('argb:resize-zone', { deviceId, zoneId, newSize }),
  openrgbOpenDownload: () => ipcRenderer.invoke('argb:open-download'),
  openrgbLaunchExe: () => ipcRenderer.invoke('argb:launch-openrgb'),
  onOpenrgbStatus: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('argb:status', handler);
    return () => ipcRenderer.removeListener('argb:status', handler);
  },

  // Game Sync (LoL Live Client API + Safe Screen HUD Watcher)
  lolWatcherStart: () => ipcRenderer.invoke('gamesync:lol-start'),
  lolWatcherStop: () => ipcRenderer.invoke('gamesync:lol-stop'),
  getScreenSourceId: () => ipcRenderer.invoke('gamesync:get-screen-source'),
  onLoLUpdate: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('gamesync:lol-update', handler);
    return () => ipcRenderer.removeListener('gamesync:lol-update', handler);
  },

  // Profile / State persistence
  loadConfig: () => ipcRenderer.invoke('config:load'),
  saveConfig: (config) => ipcRenderer.invoke('config:save', config),
  exportConfig: (config) => ipcRenderer.invoke('config:export', config),
  importConfig: () => ipcRenderer.invoke('config:import'),
  updateTrayInfo: (info) => ipcRenderer.invoke('tray:update', info),
  onTrayProfileSelect: (cb) => {
    const handler = (_e, profileId) => cb(profileId);
    ipcRenderer.on('tray:select-profile', handler);
    return () => ipcRenderer.removeListener('tray:select-profile', handler);
  },
});
