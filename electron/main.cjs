const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, shell, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const readline = require('readline');
const { OpenRGBClient } = require('./openrgb.cjs');
const { LoLLiveWatcher } = require('./gamesync.cjs');

let mainWindow = null;
let tray = null;
let bridgeProc = null;
let isQuitting = false;
let bridgeState = {
  available: false,
  running: false,
  isAdmin: false,
  error: null,
};

const openrgb = new OpenRGBClient();
const lolWatcher = new LoLLiveWatcher();
const CONFIG_PATH = path.join(app.getPath('userData'), 'kirafan-config.json');

function getBridgeExePath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'native-bridge', 'HardwareBridge_v3.exe'),
    path.join(app.getAppPath(), 'native-bridge', 'bin', 'HardwareBridge_v3.exe'),
    path.join(__dirname, '..', 'native-bridge', 'bin', 'HardwareBridge_v3.exe'),
    path.join(process.resourcesPath || '', 'native-bridge', 'HardwareBridge_v2.exe'),
    path.join(app.getAppPath(), 'native-bridge', 'bin', 'HardwareBridge_v2.exe'),
    path.join(app.getAppPath(), 'native-bridge', 'bin', 'HardwareBridge.exe'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function sendToRenderer(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, data);
  }
}

function startHardwareBridge() {
  const exePath = getBridgeExePath();
  if (!exePath) {
    bridgeState = {
      available: false,
      running: false,
      isAdmin: false,
      error: 'HardwareBridge.exe ainda não foi compilado. Usando modo simulação.',
    };
    sendToRenderer('hw:status', bridgeState);
    return;
  }

  bridgeState.available = true;
  try {
    bridgeProc = spawn(exePath, [], {
      cwd: path.dirname(exePath),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    bridgeState.running = true;
    bridgeState.error = null;

    const rl = readline.createInterface({ input: bridgeProc.stdout });
    rl.on('line', (line) => {
      try {
        const msg = JSON.parse(line);
        if (msg.type === 'ready') {
          bridgeState.isAdmin = !!msg.isAdmin;
          sendToRenderer('hw:status', bridgeState);
        } else if (msg.type === 'error') {
          bridgeState.isAdmin = !!msg.isAdmin;
          bridgeState.error = msg.message;
          sendToRenderer('hw:status', bridgeState);
        } else if (msg.type === 'telemetry') {
          bridgeState.isAdmin = !!msg.isAdmin;
          sendToRenderer('hw:telemetry', msg);
        } else if (msg.type === 'ack') {
          sendToRenderer('hw:ack', msg);
        }
      } catch {
        // ignore non-JSON line
      }
    });

    bridgeProc.stderr.on('data', (d) => {
      // keep silent unless fatal
      const txt = d.toString().trim();
      if (txt) console.error('[HardwareBridge]', txt);
    });

    bridgeProc.on('exit', (code) => {
      bridgeState.running = false;
      bridgeProc = null;
      if (!isQuitting) {
        bridgeState.error = `Bridge encerrado (código ${code}).`;
        sendToRenderer('hw:status', bridgeState);
      }
    });
  } catch (err) {
    bridgeState.running = false;
    bridgeState.error = err.message;
    sendToRenderer('hw:status', bridgeState);
  }
}

function sendBridgeCmd(obj) {
  if (!bridgeProc || !bridgeProc.stdin || bridgeProc.killed) return false;
  try {
    bridgeProc.stdin.write(JSON.stringify(obj) + '\n');
    return true;
  } catch {
    return false;
  }
}

function stopHardwareBridge() {
  if (bridgeProc && !bridgeProc.killed) {
    sendBridgeCmd({ cmd: 'shutdown' });
    setTimeout(() => {
      if (bridgeProc && !bridgeProc.killed) {
        try { bridgeProc.kill(); } catch {}
      }
    }, 800);
  }
}

function getAppIcon() {
  const candidates = [
    path.join(__dirname, '..', 'dist', 'mascots', 'mascot_normal.jpg'),
    path.join(__dirname, '..', 'public', 'mascots', 'mascot_normal.jpg'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const img = nativeImage.createFromPath(p);
      if (!img.isEmpty()) return img;
    }
  }
  return nativeImage.createEmpty();
}

function createTrayIcon() {
  try {
    const img = getAppIcon();
    tray = new Tray(img.isEmpty() ? img : img.resize({ width: 16, height: 16 }));
    tray.setToolTip('KiraFan ✨ — Kawaii Fan Control');

  const buildMenu = (tempText = 'Monitorando PC...') =>
    Menu.buildFromTemplate([
      { label: `KiraFan ✨ (${tempText})`, enabled: false },
      { type: 'separator' },
      { label: 'Abrir KiraFan', click: () => showWindow() },
      {
        label: 'Perfis Rápidos',
        submenu: [
          { label: '🌙 Silencioso (Cozy)', click: () => sendToRenderer('tray:select-profile', 'silent') },
          { label: '🌸 Balanceado (Kawaii)', click: () => sendToRenderer('tray:select-profile', 'balanced') },
          { label: '⚡ Gamer (Turbo)', click: () => sendToRenderer('tray:select-profile', 'gaming') },
        ],
      },
      { type: 'separator' },
      {
        label: 'Restaurar Controle BIOS',
        click: () => sendBridgeCmd({ cmd: 'reset_all' }),
      },
      {
        label: 'Sair do KiraFan',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);

  tray.setContextMenu(buildMenu());
  tray.on('double-click', () => showWindow());
  tray._buildMenu = buildMenu;
  } catch (err) {
    console.error('[Tray]', err.message);
  }
}

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 1080,
    minHeight: 700,
    frame: false,
    icon: getAppIcon(),
    backgroundColor: '#161322',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');

  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else if (fs.existsSync(distIndex)) {
    mainWindow.loadFile(distIndex);
  } else {
    mainWindow.loadURL('http://localhost:5173');
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

// IPC Handlers
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.handle('window:tray', () => mainWindow?.hide());
ipcMain.handle('window:close', () => {
  isQuitting = true;
  app.quit();
});

ipcMain.handle('app:relaunch-admin', () => {
  const execPath = process.execPath;
  const appDir = path.join(__dirname, '..');
  spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Start-Process -FilePath '${execPath}' -ArgumentList '.' -WorkingDirectory '${appDir}' -Verb RunAs`,
    ],
    { detached: true, stdio: 'ignore', windowsHide: true }
  ).unref();
  isQuitting = true;
  app.quit();
  return true;
});

ipcMain.handle('hw:status', () => bridgeState);
ipcMain.handle('hw:set-pwm', (_e, { id, value }) => sendBridgeCmd({ cmd: 'set_pwm', id, value }));
ipcMain.handle('hw:reset-pwm', (_e, { id }) => sendBridgeCmd({ cmd: 'reset_pwm', id }));
ipcMain.handle('hw:reset-all', () => sendBridgeCmd({ cmd: 'reset_all' }));

// OpenRGB IPC
openrgb.on('status', (st) => sendToRenderer('argb:status', st));
lolWatcher.on('update', (st) => sendToRenderer('gamesync:lol-update', st));

ipcMain.handle('gamesync:lol-start', () => {
  lolWatcher.start();
  return true;
});
ipcMain.handle('gamesync:lol-stop', () => {
  lolWatcher.stop();
  return true;
});
ipcMain.handle('gamesync:get-screen-source', async () => {
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } });
    return sources[0]?.id || null;
  } catch {
    return null;
  }
});
ipcMain.handle('argb:connect', async (_e, { host, port }) => {
  try {
    return await openrgb.connect(host || '127.0.0.1', port || 6742);
  } catch (err) {
    return { connected: false, error: err.message, devices: [] };
  }
});
ipcMain.handle('argb:disconnect', () => {
  openrgb.disconnect();
  return { connected: false, devices: [] };
});
ipcMain.handle('argb:status', () => ({
  connected: openrgb.connected,
  host: openrgb.host,
  port: openrgb.port,
  devices: openrgb.devices,
}));
ipcMain.handle('argb:set-custom-mode', (_e, { deviceId }) => openrgb.setCustomMode(deviceId));
ipcMain.handle('argb:update-device', (_e, { deviceId, colors }) => openrgb.updateDeviceLeds(deviceId, colors));
ipcMain.handle('argb:update-zone', (_e, { deviceId, zoneId, colors }) =>
  openrgb.updateZoneLeds(deviceId, zoneId, colors)
);
ipcMain.handle('argb:apply-smart-static', async (_e, { deviceId, fallbackRgb, zoneRgbMap }) => {
  return await openrgb.applySmartStatic(deviceId, fallbackRgb, zoneRgbMap || {});
});
ipcMain.handle(
  'argb:apply-smart-effect',
  async (_e, { deviceId, effect, primaryRgb, secondaryRgb, zoneRgbMap, speedPct }) => {
    return await openrgb.applySmartEffect(
      deviceId,
      effect,
      primaryRgb,
      secondaryRgb,
      zoneRgbMap || {},
      speedPct ?? 50
    );
  }
);
ipcMain.handle('argb:resize-zone', async (_e, { deviceId, zoneId, newSize }) => {
  openrgb.resizeZone(deviceId, zoneId, newSize);
  await new Promise((r) => setTimeout(r, 250));
  const devices = await openrgb.refreshDevices();
  return { ok: true, devices };
});
ipcMain.handle('argb:open-download', () => {
  shell.openExternal('https://openrgb.org/');
  return true;
});
ipcMain.handle('app:open-external', (_e, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    shell.openExternal(url);
    return true;
  }
  return false;
});
ipcMain.handle('argb:launch-openrgb', async () => {
  // Auto-detect bundled OpenRGB inside KiraFan first, then system installation!
  const knownPaths = [
    path.join(process.resourcesPath || '', 'openrgb', 'OpenRGB.exe'),
    path.join(__dirname, '..', 'bundled-openrgb', 'OpenRGB.exe'),
    'C:\\Program Files\\OpenRGB\\OpenRGB.exe',
    'C:\\Program Files (x86)\\OpenRGB\\OpenRGB.exe',
  ];
  let exePath = knownPaths.find((p) => fs.existsSync(p));
  if (!exePath) {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecione o OpenRGB.exe',
      filters: [{ name: 'OpenRGB', extensions: ['exe'] }],
      properties: ['openFile'],
    });
    if (canceled || !filePaths.length) return { ok: false };
    exePath = filePaths[0];
  }
  try {
    spawn(exePath, ['--startminimized', '--server'], {
      cwd: path.dirname(exePath),
      detached: true,
      stdio: 'ignore',
    }).unref();
    return { ok: true, exePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Config persistence
ipcMain.handle('config:load', () => {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch {}
  return null;
});
ipcMain.handle('config:save', (_e, config) => {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
});
ipcMain.handle('config:export', async (_e, config) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Exportar Perfil KiraFan',
    defaultPath: 'kirafan-perfil.json',
    filters: [{ name: 'Perfil KiraFan JSON', extensions: ['json'] }],
  });
  if (canceled || !filePath) return { ok: false };
  fs.writeFileSync(filePath, JSON.stringify(config, null, 2), 'utf8');
  return { ok: true, filePath };
});
ipcMain.handle('config:import', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Importar Perfil KiraFan',
    filters: [{ name: 'Perfil KiraFan JSON', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths.length) return { ok: false };
  try {
    const data = JSON.parse(fs.readFileSync(filePaths[0], 'utf8'));
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('tray:update', (_e, info) => {
  if (!tray) return;
  const text = `CPU ${Math.round(info.cpuTemp)}°C | GPU ${Math.round(info.gpuTemp)}°C`;
  tray.setToolTip(`KiraFan ✨ — ${text}`);
  if (tray._buildMenu) {
    tray.setContextMenu(tray._buildMenu(text));
  }
});

app.whenReady().then(() => {
  createTrayIcon();
  createWindow();
  startHardwareBridge();
});

app.on('before-quit', () => {
  isQuitting = true;
  stopHardwareBridge();
  lolWatcher.stop();
  openrgb.disconnect();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
