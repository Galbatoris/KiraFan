const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, shell, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const https = require('https');
const { spawn, execFile } = require('child_process');
const readline = require('readline');
const { OpenRGBClient } = require('./openrgb.cjs');
const { LoLLiveWatcher } = require('./gamesync.cjs');

const AUTOSTART_TASK_NAME = 'KiraFanAutoStart';
const PAWNIO_DOWNLOAD_URL = 'https://github.com/namazso/PawnIO.Setup/releases/latest/download/PawnIO_setup.exe';
const PAWNIO_SITE_URL = 'https://pawnio.eu/';
const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/Galbatoris/KiraFan/releases/latest';
const GITHUB_RELEASES_PAGE = 'https://github.com/Galbatoris/KiraFan/releases';

let updateState = {
  state: 'idle', // idle | checking | available | up-to-date | downloading | installing | error
  currentVersion: app.getVersion(),
  latestVersion: null,
  releaseUrl: GITHUB_RELEASES_PAGE,
  downloadUrl: null,
  fileName: null,
  progress: 0,
  error: null,
};
let updateCheckTimer = null;

let mainWindow = null;
let tray = null;
let bridgeProc = null;
let isQuitting = false;
let bridgeShutdownDone = false;
let lastTrayTooltip = '';

let bridgeState = {
  available: false,
  running: false,
  isAdmin: false,
  pawnIoInstalled: true,
  pawnIoVersion: null,
  error: null,
};

const openrgb = new OpenRGBClient();
const lolWatcher = new LoLLiveWatcher();
const CONFIG_PATH = path.join(app.getPath('userData'), 'kirafan-config.json');

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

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

function checkPawnIoInstalled() {
  return new Promise((resolve) => {
    execFile(
      'reg.exe',
      ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PawnIO', '/v', 'DisplayVersion', '/reg:64'],
      { windowsHide: true, timeout: 5000 },
      (err, stdout) => {
        if (!err && stdout) {
          const m = stdout.match(/DisplayVersion\s+REG_SZ\s+(.+)/i);
          if (m && m[1].trim()) return resolve({ installed: true, version: m[1].trim() });
        }
        execFile(
          'reg.exe',
          ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\PawnIO', '/reg:64'],
          { windowsHide: true, timeout: 5000 },
          (err2) => resolve({ installed: !err2, version: !err2 ? 'installed' : null })
        );
      }
    );
  });
}

function getBundledPawnIoPath() {
  const candidates = [
    path.join(process.resourcesPath || '', 'pawnio', 'PawnIO_setup.exe'),
    path.join(__dirname, '..', 'bundled-pawnio', 'PawnIO_setup.exe'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

async function installBundledPawnIo() {
  const setupExe = getBundledPawnIoPath();
  if (!setupExe) {
    shell.openExternal(PAWNIO_DOWNLOAD_URL);
    return { ok: false, installed: false, openedBrowser: true, version: null };
  }

  try {
    await new Promise((resolve, reject) => {
      if (bridgeState.isAdmin) {
        execFile(setupExe, ['-install', '-silent'], { windowsHide: true, timeout: 60000 }, (err) => {
          if (err) reject(err);
          else resolve();
        });
      } else {
        const escaped = setupExe.replace(/'/g, "''");
        execFile(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            `Start-Process -FilePath '${escaped}' -ArgumentList '-install','-silent' -Verb RunAs -Wait`,
          ],
          { windowsHide: true, timeout: 60000 },
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
      }
    });

    const st = await checkPawnIoInstalled();
    bridgeState.pawnIoInstalled = st.installed;
    bridgeState.pawnIoVersion = st.version;
    sendToRenderer('hw:status', bridgeState);

    if (st.installed) {
      // Restart HardwareBridge cleanly so CPU & motherboard SuperIO sensors load immediately
      await stopHardwareBridgeAsync();
      startHardwareBridge();
    }

    return { ok: st.installed, installed: st.installed, version: st.version };
  } catch (err) {
    return { ok: false, installed: false, version: null, error: err.message };
  }
}

function getAutoStartTarget(startMinimized) {
  const minFlag = startMinimized ? '--minimized' : '';
  if (app.isPackaged) {
    return {
      command: process.execPath,
      args: minFlag,
      workingDir: path.dirname(process.execPath),
    };
  }
  const appRoot = path.join(__dirname, '..');
  return {
    command: process.execPath,
    args: minFlag ? `"${appRoot}" ${minFlag}` : `"${appRoot}"`,
    workingDir: appRoot,
  };
}

function getAutoStartStatus() {
  return new Promise((resolve) => {
    execFile(
      'schtasks.exe',
      ['/Query', '/TN', AUTOSTART_TASK_NAME, '/XML'],
      { windowsHide: true, timeout: 5000 },
      (err, stdout) => {
        if (err) return resolve({ enabled: false, startMinimized: true });
        const hasMin = /--minimized/i.test(stdout || '');
        resolve({ enabled: true, startMinimized: hasMin });
      }
    );
  });
}

async function setAutoStart(enabled, startMinimized = true) {
  if (!enabled) {
    return new Promise((resolve) => {
      execFile(
        'schtasks.exe',
        ['/Delete', '/TN', AUTOSTART_TASK_NAME, '/F'],
        { windowsHide: true, timeout: 6000 },
        (err, _stdout, stderr) => {
          if (err && !/cannot find|não foi possível encontrar|does not exist/i.test((stderr || err.message || ''))) {
            return resolve({ ok: false, enabled: true, error: (stderr || err.message || '').trim() });
          }
          resolve({ ok: true, enabled: false, startMinimized });
        }
      );
    });
  }

  const target = getAutoStartTarget(startMinimized);
  const argsXml = target.args ? `<Arguments>${escapeXml(target.args)}</Arguments>` : '';
  const xml = `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>KiraFan - Iniciar automaticamente com o Windows com controle de hardware</Description>
  </RegistrationInfo>
  <Triggers>
    <LogonTrigger>
      <Enabled>true</Enabled>
      <Delay>PT5S</Delay>
    </LogonTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>HighestAvailable</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowHardTerminate>false</AllowHardTerminate>
    <StartWhenAvailable>true</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <Hidden>false</Hidden>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>${escapeXml(target.command)}</Command>
      ${argsXml}
      <WorkingDirectory>${escapeXml(target.workingDir)}</WorkingDirectory>
    </Exec>
  </Actions>
</Task>`;

  const xmlPath = path.join(os.tmpdir(), `kirafan_autostart_${Date.now()}.xml`);
  try {
    fs.writeFileSync(xmlPath, '\ufeff' + xml, 'utf16le');
    return await new Promise((resolve) => {
      execFile(
        'schtasks.exe',
        ['/Create', '/TN', AUTOSTART_TASK_NAME, '/XML', xmlPath, '/F'],
        { windowsHide: true, timeout: 8000 },
        (err, _stdout, stderr) => {
          try { fs.unlinkSync(xmlPath); } catch {}
          if (err) {
            return resolve({
              ok: false,
              enabled: false,
              requiresAdmin: !bridgeState.isAdmin,
              error: (stderr || err.message || 'Execute o KiraFan como Administrador para ativar o início automático.').trim(),
            });
          }
          resolve({ ok: true, enabled: true, startMinimized });
        }
      );
    });
  } catch (err) {
    try { fs.unlinkSync(xmlPath); } catch {}
    return { ok: false, enabled: false, error: err.message };
  }
}

function sendToRenderer(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, data);
  }
}

function isVersionNewer(remote, current) {
  const a = String(remote || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const b = String(current || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const va = a[i] || 0;
    const vb = b[i] || 0;
    if (va > vb) return true;
    if (va < vb) return false;
  }
  return false;
}

function broadcastUpdateState(patch) {
  updateState = { ...updateState, ...patch };
  sendToRenderer('update:status', updateState);
  return updateState;
}

function fetchJsonHttps(urlStr) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      urlStr,
      {
        headers: {
          'User-Agent': `KiraFan/${app.getVersion()}`,
          Accept: 'application/vnd.github+json',
        },
        timeout: 10000,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return fetchJsonHttps(res.headers.location).then(resolve, reject);
        }
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          if (res.statusCode !== 200) {
            return reject(new Error(`HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
    req.on('error', reject);
  });
}

function downloadFileWithProgress(urlStr, destPath, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 6) return reject(new Error('Muitos redirecionamentos no download.'));
    const req = https.get(
      urlStr,
      {
        headers: { 'User-Agent': `KiraFan/${app.getVersion()}` },
        timeout: 30000,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return downloadFileWithProgress(res.headers.location, destPath, onProgress, redirects + 1).then(
            resolve,
            reject
          );
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Falha no download (HTTP ${res.statusCode})`));
        }

        const total = parseInt(res.headers['content-length'] || '0', 10);
        let received = 0;
        let lastPct = -1;
        const out = fs.createWriteStream(destPath);

        res.on('data', (chunk) => {
          received += chunk.length;
          if (total > 0) {
            const pct = Math.min(99, Math.round((received / total) * 100));
            if (pct !== lastPct) {
              lastPct = pct;
              onProgress(pct);
            }
          }
        });

        res.pipe(out);
        out.on('finish', () => {
          out.close(() => {
            onProgress(100);
            resolve(destPath);
          });
        });
        out.on('error', (err) => {
          try { fs.unlinkSync(destPath); } catch {}
          reject(err);
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Tempo limite excedido ao baixar atualização.'));
    });
    req.on('error', reject);
  });
}

async function checkForGitHubUpdate(silent = false) {
  if (updateState.state === 'downloading' || updateState.state === 'installing') {
    return updateState;
  }
  if (!silent) {
    broadcastUpdateState({ state: 'checking', error: null });
  }
  try {
    const data = await fetchJsonHttps(GITHUB_LATEST_RELEASE_API);
    const latestVer = String(data.tag_name || '').replace(/^v/i, '');
    const currentVer = app.getVersion();
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const exeAsset =
      assets.find((a) => /setup.*\.exe$/i.test(a.name || '')) ||
      assets.find((a) => /\.exe$/i.test(a.name || ''));

    if (latestVer && isVersionNewer(latestVer, currentVer)) {
      return broadcastUpdateState({
        state: 'available',
        currentVersion: currentVer,
        latestVersion: latestVer,
        releaseUrl: data.html_url || GITHUB_RELEASES_PAGE,
        downloadUrl: exeAsset?.browser_download_url || null,
        fileName: exeAsset?.name || `KiraFan-Setup-${latestVer}.exe`,
        progress: 0,
        error: null,
      });
    }
    return broadcastUpdateState({
      state: silent ? 'idle' : 'up-to-date',
      currentVersion: currentVer,
      latestVersion: latestVer || currentVer,
      releaseUrl: data.html_url || GITHUB_RELEASES_PAGE,
      downloadUrl: null,
      progress: 0,
      error: null,
    });
  } catch (err) {
    return broadcastUpdateState({
      state: silent ? 'idle' : 'error',
      error: silent ? null : 'Não foi possível verificar atualizações no GitHub agora.',
    });
  }
}

async function downloadAndInstallUpdate() {
  if (updateState.state === 'downloading' || updateState.state === 'installing') {
    return updateState;
  }
  if (!updateState.downloadUrl) {
    shell.openExternal(updateState.releaseUrl || GITHUB_RELEASES_PAGE);
    return updateState;
  }

  const safeName = (updateState.fileName || `KiraFan_Setup_${updateState.latestVersion}.exe`).replace(
    /[^a-zA-Z0-9._ -]/g,
    '_'
  );
  const destPath = path.join(os.tmpdir(), safeName);

  broadcastUpdateState({ state: 'downloading', progress: 0, error: null });

  try {
    await downloadFileWithProgress(updateState.downloadUrl, destPath, (pct) => {
      broadcastUpdateState({ state: 'downloading', progress: pct });
    });

    broadcastUpdateState({ state: 'installing', progress: 100 });

    // Cleanly restore BIOS control & release single-instance lock before running installer
    isQuitting = true;
    lolWatcher.stop();
    openrgb.disconnect();
    await stopHardwareBridgeAsync();
    bridgeShutdownDone = true;
    app.releaseSingleInstanceLock();

    const escapedSetup = destPath.replace(/'/g, "''");
    if (app.isPackaged) {
      // Silent NSIS update into existing install folder, then auto-relaunch updated KiraFan!
      const escapedApp = process.execPath.replace(/'/g, "''");
      const psCmd = `Start-Sleep -Milliseconds 600; Start-Process -FilePath '${escapedSetup}' -ArgumentList '/S' -Wait; Start-Sleep -Milliseconds 600; if (Test-Path '${escapedApp}') { Start-Process -FilePath '${escapedApp}' }`;
      spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', psCmd], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }).unref();
    } else {
      // In local dev mode, launch the downloaded installer normally
      spawn(destPath, [], { detached: true, stdio: 'ignore' }).unref();
    }

    app.exit(0);
    return updateState;
  } catch (err) {
    return broadcastUpdateState({
      state: 'error',
      progress: 0,
      error: `Erro ao baixar atualização: ${err.message}`,
    });
  }
}

function startHardwareBridge() {
  const exePath = getBridgeExePath();
  if (!exePath) {
    bridgeState = {
      available: false,
      running: false,
      isAdmin: false,
      pawnIoInstalled: false,
      pawnIoVersion: null,
      error: 'HardwareBridge ainda não foi compilado. Usando modo simulação.',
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
        if (typeof msg.pawnIoInstalled === 'boolean') {
          bridgeState.pawnIoInstalled = msg.pawnIoInstalled;
          bridgeState.pawnIoVersion = msg.pawnIoVersion || null;
        }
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

function stopHardwareBridgeAsync() {
  return new Promise((resolve) => {
    if (!bridgeProc || bridgeProc.killed) return resolve();
    const proc = bridgeProc;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    proc.once('exit', finish);
    sendBridgeCmd({ cmd: 'shutdown' });
    setTimeout(() => {
      if (!done) {
        try { proc.kill(); } catch {}
        finish();
      }
    }, 700);
  });
}

function getAppIcon() {
  const candidates = [
    path.join(process.resourcesPath || '', 'icon.ico'),
    path.join(__dirname, '..', 'build', 'icon.ico'),
    path.join(__dirname, '..', 'dist', 'icon.ico'),
    path.join(__dirname, '..', 'dist', 'mascots', 'mascot_normal.jpg'),
    path.join(__dirname, '..', 'public', 'mascots', 'mascot_normal.jpg'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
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

    const menu = Menu.buildFromTemplate([
      { label: 'KiraFan ✨', enabled: false },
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

    tray.setContextMenu(menu);
    tray.on('double-click', () => showWindow());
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
  const startMinimized = process.argv.includes('--minimized') || process.argv.includes('--hidden');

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
    if (!startMinimized) {
      mainWindow.show();
    }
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
  const execPath = process.execPath.replace(/'/g, "''");
  const workDir = (app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..')).replace(/'/g, "''");
  const argClause = app.isPackaged ? '' : " -ArgumentList '.'";
  app.releaseSingleInstanceLock();
  spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Start-Sleep -Milliseconds 350; Start-Process -FilePath '${execPath}'${argClause} -WorkingDirectory '${workDir}' -Verb RunAs`,
    ],
    { detached: true, stdio: 'ignore', windowsHide: true }
  ).unref();
  isQuitting = true;
  app.quit();
  return true;
});

ipcMain.handle('app:autostart-get', () => getAutoStartStatus());
ipcMain.handle('app:autostart-set', (_e, { enabled, startMinimized }) =>
  setAutoStart(!!enabled, startMinimized !== false)
);

ipcMain.handle('app:pawnio-status', async () => {
  const res = await checkPawnIoInstalled();
  bridgeState.pawnIoInstalled = res.installed;
  bridgeState.pawnIoVersion = res.version;
  return res;
});
ipcMain.handle('app:pawnio-install', () => installBundledPawnIo());
ipcMain.handle('app:pawnio-download', () => {
  shell.openExternal(PAWNIO_SITE_URL);
  return { ok: true, url: PAWNIO_DOWNLOAD_URL, site: PAWNIO_SITE_URL };
});

// Automatic GitHub Release Updater IPC
ipcMain.handle('update:get-state', () => updateState);
ipcMain.handle('update:check', () => checkForGitHubUpdate(false));
ipcMain.handle('update:install', () => downloadAndInstallUpdate());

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
  const known = [
    path.join(process.resourcesPath || '', 'openrgb', 'OpenRGB.exe'),
    path.join(__dirname, '..', 'bundled-openrgb', 'OpenRGB.exe'),
    'C:\\Program Files\\OpenRGB\\OpenRGB.exe',
    'C:\\Program Files (x86)\\OpenRGB\\OpenRGB.exe',
  ];
  let exe = known.find((p) => p && fs.existsSync(p));
  if (!exe) {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Selecione o OpenRGB.exe',
      filters: [{ name: 'OpenRGB', extensions: ['exe'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths.length) return { ok: false };
    exe = res.filePaths[0];
  }
  try {
    spawn(exe, ['--server', '--startminimized'], {
      cwd: path.dirname(exe),
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
    return { ok: true, path: exe };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// Config persistence (async non-blocking writes)
ipcMain.handle('config:load', () => {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
  } catch {}
  return null;
});
ipcMain.handle('config:save', async (_e, config) => {
  try {
    await fs.promises.writeFile(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8');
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
  await fs.promises.writeFile(filePath, JSON.stringify(config, null, 2), 'utf8');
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
  const parts = [];
  if (typeof info.cpuTemp === 'number') parts.push(`CPU ${Math.round(info.cpuTemp)}°C`);
  if (typeof info.gpuTemp === 'number') parts.push(`GPU ${Math.round(info.gpuTemp)}°C`);
  const nextTooltip = parts.length > 0 ? `KiraFan ✨ — ${parts.join(' | ')}` : 'KiraFan ✨ — Kawaii Fan Control';
  if (nextTooltip !== lastTrayTooltip) {
    lastTrayTooltip = nextTooltip;
    tray.setToolTip(nextTooltip);
  }
});

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showWindow();
  });

  app.whenReady().then(() => {
    createTrayIcon();
    createWindow();
    startHardwareBridge();

    // Silent background update check 7s after startup + every 6 hours
    setTimeout(() => checkForGitHubUpdate(true), 7000);
    updateCheckTimer = setInterval(() => checkForGitHubUpdate(true), 6 * 60 * 60 * 1000);
  });
}

app.on('before-quit', (e) => {
  isQuitting = true;
  if (updateCheckTimer) clearInterval(updateCheckTimer);
  lolWatcher.stop();
  openrgb.disconnect();
  if (!bridgeShutdownDone && bridgeProc && !bridgeProc.killed) {
    e.preventDefault();
    bridgeShutdownDone = true;
    stopHardwareBridgeAsync().finally(() => {
      app.exit(0);
    });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
