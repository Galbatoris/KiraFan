const net = require('net');
const { EventEmitter } = require('events');

const PACKET = {
  REQUEST_CONTROLLER_COUNT: 0,
  REQUEST_CONTROLLER_DATA: 1,
  REQUEST_PROTOCOL_VERSION: 40,
  SET_CLIENT_NAME: 50,
  DEVICE_LIST_UPDATED: 100,
  RESIZE_ZONE: 1000,
  UPDATE_LEDS: 1050,
  UPDATE_ZONE_LEDS: 1051,
  UPDATE_SINGLE_LED: 1052,
  SET_CUSTOM_MODE: 1100,
  UPDATE_MODE: 1101,
};

const MODE_FLAG = {
  HAS_SPEED: 1 << 0,
  HAS_DIRECTION_LR: 1 << 1,
  HAS_DIRECTION_UD: 1 << 2,
  HAS_DIRECTION_HV: 1 << 3,
  HAS_BRIGHTNESS: 1 << 4,
  HAS_PER_LED_COLOR: 1 << 5,
  HAS_MODE_SPECIFIC_COLOR: 1 << 6,
  HAS_RANDOM_COLOR: 1 << 7,
};

const COLOR_MODE = {
  NONE: 0,
  PER_LED: 1,
  MODE_SPECIFIC: 2,
  RANDOM: 3,
};

const DEVICE_TYPES = [
  'Motherboard',
  'DRAM',
  'GPU',
  'Cooler',
  'LED Strip',
  'Keyboard',
  'Mouse',
  'Mouse Mat',
  'Headset',
  'Headset Stand',
  'Gamepad',
  'Light',
  'Speaker',
  'Virtual',
  'Storage',
  'Case',
  'Microphone',
  'Accessory',
  'Keypad',
  'Laptop',
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

class OpenRGBClient extends EventEmitter {
  constructor() {
    super();
    this.socket = null;
    this.connected = false;
    this.protocolVersion = 3;
    this.recvBuffer = Buffer.alloc(0);
    this.pending = [];
    this.devices = [];
    this.host = '127.0.0.1';
    this.port = 6742;
    this._opQueue = Promise.resolve();
  }

  _enqueue(fn) {
    const next = this._opQueue.then(fn, fn);
    this._opQueue = next.catch(() => {});
    return next;
  }

  buildPacket(deviceId, packetId, payload = Buffer.alloc(0)) {
    const header = Buffer.alloc(16);
    header.write('ORGB', 0, 'ascii');
    header.writeUInt32LE(deviceId >>> 0, 4);
    header.writeUInt32LE(packetId >>> 0, 8);
    header.writeUInt32LE(payload.length >>> 0, 12);
    return Buffer.concat([header, payload]);
  }

  connect(host = '127.0.0.1', port = 6742) {
    this.disconnect();
    this.host = host;
    this.port = port;

    return new Promise((resolve, reject) => {
      const sock = net.createConnection({ host, port });
      this.socket = sock;
      let settled = false;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          sock.destroy();
          reject(new Error('Tempo limite excedido ao conectar no OpenRGB SDK (porta 6742).'));
        }
      }, 2500);

      sock.on('connect', async () => {
        clearTimeout(timer);
        this.connected = true;
        try {
          // Negotiate protocol v3 (deterministic layout across OpenRGB 0.9 & 1.1!)
          const verBuf = Buffer.alloc(4);
          verBuf.writeUInt32LE(3, 0);
          try {
            const resp = await this.request(0, PACKET.REQUEST_PROTOCOL_VERSION, verBuf, 1200);
            if (resp.length >= 4) {
              this.protocolVersion = Math.min(3, resp.readUInt32LE(0));
            }
          } catch {
            this.protocolVersion = 0;
          }

          const nameBuf = Buffer.from('KiraFan Studio\0', 'ascii');
          sock.write(this.buildPacket(0, PACKET.SET_CLIENT_NAME, nameBuf));

          await this.refreshDevices();

          // Auto-resize 0-LED Addressable RGB zones (critical for ASRock B550M Polychrome v2!)
          let didResize = false;
          for (const dev of this.devices) {
            const isRam = dev.type === 'DRAM' || /ram|dram|ddr/i.test(dev.name);
            if (isRam) continue;
            for (const z of dev.zones || []) {
              if (z.ledCount === 0 && z.ledsMax > 0) {
                const targetSize = Math.max(z.ledsMin || 1, Math.min(32, z.ledsMax));
                this.resizeZone(dev.id, z.id, targetSize);
                didResize = true;
              }
            }
          }
          if (didResize) {
            await sleep(250);
            await this.refreshDevices();
          }

          if (!settled) {
            settled = true;
            this.emit('status', { connected: true, host, port, devices: this.devices });
            resolve({ connected: true, devices: this.devices });
          }
        } catch (err) {
          if (!settled) {
            settled = true;
            this.disconnect();
            reject(err);
          }
        }
      });

      sock.on('data', (chunk) => {
        if (this.socket !== sock) return;
        this.recvBuffer = Buffer.concat([this.recvBuffer, chunk]);
        this._drainBuffer();
      });

      sock.on('error', (err) => {
        if (this.socket !== sock) return;
        clearTimeout(timer);
        this.connected = false;
        if (!settled) {
          settled = true;
          reject(new Error(`OpenRGB não encontrado em ${host}:${port} (${err.code || err.message})`));
        } else {
          this.emit('status', { connected: false, error: err.message, devices: [] });
        }
      });

      sock.on('close', () => {
        if (this.socket !== sock) return;
        this.connected = false;
        this.devices = [];
        for (const p of this.pending) {
          clearTimeout(p.timeout);
          p.reject(new Error('Conexão OpenRGB encerrada'));
        }
        this.pending = [];
        this.emit('status', { connected: false, devices: [] });
      });
    });
  }

  disconnect() {
    const oldSock = this.socket;
    this.socket = null;
    if (oldSock) {
      try {
        oldSock.destroy();
      } catch {}
    }
    for (const p of this.pending) {
      clearTimeout(p.timeout);
      p.reject(new Error('Conexão OpenRGB desconectada'));
    }
    this.pending = [];
    this.connected = false;
    this.devices = [];
    this.recvBuffer = Buffer.alloc(0);
  }

  _drainBuffer() {
    while (this.recvBuffer.length >= 16) {
      const magic = this.recvBuffer.toString('ascii', 0, 4);
      if (magic !== 'ORGB') {
        const idx = this.recvBuffer.indexOf('ORGB', 1, 'ascii');
        if (idx === -1) {
          this.recvBuffer = Buffer.alloc(0);
          return;
        }
        this.recvBuffer = this.recvBuffer.subarray(idx);
        if (this.recvBuffer.length < 16) return;
      }

      const deviceId = this.recvBuffer.readUInt32LE(4);
      const packetId = this.recvBuffer.readUInt32LE(8);
      const dataSize = this.recvBuffer.readUInt32LE(12);
      if (this.recvBuffer.length < 16 + dataSize) return;

      const payload = this.recvBuffer.subarray(16, 16 + dataSize);
      this.recvBuffer = this.recvBuffer.subarray(16 + dataSize);

      if (packetId === PACKET.DEVICE_LIST_UPDATED) {
        this.refreshDevices()
          .then((devices) => {
            if (this.connected) {
              this.emit('status', { connected: true, host: this.host, port: this.port, devices });
            }
          })
          .catch(() => {});
        continue;
      }

      const matchIdx = this.pending.findIndex(
        (p) => p.packetId === packetId && (p.deviceId === deviceId || packetId === PACKET.REQUEST_CONTROLLER_COUNT)
      );
      if (matchIdx !== -1) {
        const [item] = this.pending.splice(matchIdx, 1);
        clearTimeout(item.timeout);
        item.resolve(payload);
      }
    }
  }

  request(deviceId, packetId, payload = Buffer.alloc(0), timeoutMs = 2500) {
    return new Promise((resolve, reject) => {
      if (!this.socket || !this.connected) {
        return reject(new Error('OpenRGB desconectado'));
      }
      const timeout = setTimeout(() => {
        const i = this.pending.findIndex((p) => p.resolve === resolve);
        if (i !== -1) this.pending.splice(i, 1);
        reject(new Error(`Timeout na resposta do pacote OpenRGB ${packetId}`));
      }, timeoutMs);

      this.pending.push({ deviceId, packetId, resolve, reject, timeout });
      this.socket.write(this.buildPacket(deviceId, packetId, payload));
    });
  }

  async refreshDevices() {
    if (!this.connected) return [];
    const countBuf = await this.request(0, PACKET.REQUEST_CONTROLLER_COUNT);
    const count = countBuf.length >= 4 ? countBuf.readUInt32LE(0) : 0;
    const devices = [];

    for (let i = 0; i < count; i++) {
      try {
        const reqBuf = Buffer.alloc(4);
        reqBuf.writeUInt32LE(this.protocolVersion, 0);
        const data = await this.request(i, PACKET.REQUEST_CONTROLLER_DATA, reqBuf);
        devices.push(this._parseControllerData(i, data));
      } catch {
        devices.push({
          id: i,
          name: `OpenRGB Device #${i + 1}`,
          type: 'Unknown',
          ledCount: 0,
          activeMode: 0,
          modes: [],
          zones: [],
        });
      }
    }

    this.devices = devices;
    return devices;
  }

  _parseControllerData(deviceId, buf) {
    let offset = 0;
    const readU16 = () => {
      const v = buf.readUInt16LE(offset);
      offset += 2;
      return v;
    };
    const readU32 = () => {
      const v = buf.readUInt32LE(offset);
      offset += 4;
      return v;
    };
    const readI32 = () => {
      const v = buf.readInt32LE(offset);
      offset += 4;
      return v;
    };
    const readStr = () => {
      const len = readU16();
      const s = buf.toString('utf8', offset, offset + Math.max(0, len - 1));
      offset += len;
      return s;
    };

    const _dataSize = readU32();
    const typeIdx = readU32();
    const name = readStr();
    const vendor = this.protocolVersion >= 1 ? readStr() : '';
    const description = readStr();
    const version = readStr();
    const serial = readStr();
    const location = readStr();

    const modeCount = readU16();
    const activeMode = readI32();
    const modes = [];

    for (let m = 0; m < modeCount; m++) {
      const mName = readStr();
      const value = readI32();
      const flags = readU32();
      const speedMin = readU32();
      const speedMax = readU32();
      const brightnessMin = this.protocolVersion >= 3 ? readU32() : 0;
      const brightnessMax = this.protocolVersion >= 3 ? readU32() : 100;
      const colorsMin = readU32();
      const colorsMax = readU32();
      const speed = readU32();
      const brightness = this.protocolVersion >= 3 ? readU32() : 100;
      const direction = readU32();
      const colorMode = readU32();
      const cCount = readU16();
      const colors = [];
      for (let c = 0; c < cCount; c++) {
        colors.push({ r: buf[offset], g: buf[offset + 1], b: buf[offset + 2] });
        offset += 4;
      }
      modes.push({
        id: m,
        name: mName,
        value,
        flags,
        speedMin,
        speedMax,
        brightnessMin,
        brightnessMax,
        colorsMin,
        colorsMax,
        speed,
        brightness,
        direction,
        colorMode,
        colors,
      });
    }

    const zoneCount = readU16();
    const zones = [];
    for (let z = 0; z < zoneCount; z++) {
      const zName = readStr();
      const zType = readU32();
      const ledsMin = readU32();
      const ledsMax = readU32();
      const ledsCount = readU32();
      const matrixLen = readU16();
      offset += matrixLen;
      zones.push({ id: z, name: zName, type: zType, ledsMin, ledsMax, ledCount: ledsCount });
    }

    const ledCount = readU16();
    for (let l = 0; l < ledCount; l++) {
      readStr();
      readU32();
    }

    return {
      id: deviceId,
      name: name || `Dispositivo ARGB #${deviceId + 1}`,
      vendor,
      description,
      location,
      type: DEVICE_TYPES[typeIdx] || 'ARGB Device',
      activeMode,
      modes,
      ledCount,
      zones,
    };
  }

  resizeZone(deviceId, zoneId, newSize) {
    if (!this.connected || !this.socket) return false;
    const buf = Buffer.alloc(8);
    buf.writeInt32LE(zoneId, 0);
    buf.writeInt32LE(newSize, 4);
    this.socket.write(this.buildPacket(deviceId, PACKET.RESIZE_ZONE, buf));
    return true;
  }

  setCustomMode(deviceId) {
    if (!this.connected || !this.socket) return false;
    this.socket.write(this.buildPacket(deviceId, PACKET.SET_CUSTOM_MODE));
    return true;
  }

  updateMode(deviceId, modeObj, overrideRgb = null, overrideColorMode = null) {
    if (!this.connected || !this.socket || !modeObj) return false;
    const nameBytes = Buffer.from((modeObj.name || 'Static') + '\0', 'utf8');
    const colorMode = overrideColorMode !== null ? overrideColorMode : modeObj.colorMode;
    let colors = modeObj.colors || [];
    if (overrideRgb && (modeObj.flags & MODE_FLAG.HAS_MODE_SPECIFIC_COLOR)) {
      const count = Math.max(1, modeObj.colorsMin || 1);
      colors = Array.from({ length: count }, () => overrideRgb);
    }

    const parts = [];
    const pushU16 = (v) => {
      const b = Buffer.alloc(2);
      b.writeUInt16LE(v & 0xffff, 0);
      parts.push(b);
    };
    const pushU32 = (v) => {
      const b = Buffer.alloc(4);
      b.writeUInt32LE(v >>> 0, 0);
      parts.push(b);
    };
    const pushI32 = (v) => {
      const b = Buffer.alloc(4);
      b.writeInt32LE(v | 0, 0);
      parts.push(b);
    };

    pushI32(modeObj.id);
    pushU16(nameBytes.length);
    parts.push(nameBytes);
    pushI32(modeObj.value);
    pushU32(modeObj.flags);
    pushU32(modeObj.speedMin);
    pushU32(modeObj.speedMax);
    if (this.protocolVersion >= 3) {
      pushU32(modeObj.brightnessMin);
      pushU32(modeObj.brightnessMax);
    }
    pushU32(modeObj.colorsMin);
    pushU32(modeObj.colorsMax);
    pushU32(modeObj.speed);
    if (this.protocolVersion >= 3) {
      pushU32(modeObj.brightness);
    }
    pushU32(modeObj.direction);
    pushU32(colorMode);
    pushU16(colors.length);
    for (const c of colors) {
      parts.push(
        Buffer.from([
          Math.max(0, Math.min(255, c.r | 0)),
          Math.max(0, Math.min(255, c.g | 0)),
          Math.max(0, Math.min(255, c.b | 0)),
          0,
        ])
      );
    }

    const body = Buffer.concat(parts);
    const sizeBuf = Buffer.alloc(4);
    sizeBuf.writeUInt32LE(body.length + 4, 0);
    const payload = Buffer.concat([sizeBuf, body]);
    this.socket.write(this.buildPacket(deviceId, PACKET.UPDATE_MODE, payload));
    return true;
  }

  updateDeviceLeds(deviceId, colors) {
    if (!this.connected || !this.socket || !colors || colors.length === 0) return false;
    const count = colors.length;
    const payloadSize = 4 + 2 + count * 4;
    const buf = Buffer.alloc(payloadSize);
    buf.writeUInt32LE(payloadSize, 0);
    buf.writeUInt16LE(count, 4);
    for (let i = 0; i < count; i++) {
      const c = colors[i];
      const base = 6 + i * 4;
      buf[base] = Math.max(0, Math.min(255, c.r | 0));
      buf[base + 1] = Math.max(0, Math.min(255, c.g | 0));
      buf[base + 2] = Math.max(0, Math.min(255, c.b | 0));
      buf[base + 3] = 0;
    }
    this.socket.write(this.buildPacket(deviceId, PACKET.UPDATE_LEDS, buf));
    return true;
  }

  updateZoneLeds(deviceId, zoneId, colors) {
    if (!this.connected || !this.socket || !colors || colors.length === 0) return false;
    const count = colors.length;
    const payloadSize = 4 + 4 + 2 + count * 4;
    const buf = Buffer.alloc(payloadSize);
    buf.writeUInt32LE(payloadSize, 0);
    buf.writeUInt32LE(zoneId >>> 0, 4);
    buf.writeUInt16LE(count, 8);
    for (let i = 0; i < count; i++) {
      const c = colors[i];
      const base = 10 + i * 4;
      buf[base] = Math.max(0, Math.min(255, c.r | 0));
      buf[base + 1] = Math.max(0, Math.min(255, c.g | 0));
      buf[base + 2] = Math.max(0, Math.min(255, c.b | 0));
      buf[base + 3] = 0;
    }
    this.socket.write(this.buildPacket(deviceId, PACKET.UPDATE_ZONE_LEDS, buf));
    return true;
  }

  /**
   * Smart hardware-native effect apply — maps KiraFan effects directly to each controller's
   * built-in hardware modes (ASRock Polychrome USB, ENE DRAM, Redragon, etc.) so animations
   * run smoothly at 60 FPS inside the hardware with ZERO SMBus flickering!
   */
  applySmartEffect(deviceId, effect, primaryRgb, secondaryRgb, zoneRgbMap = {}, speedPct = 50) {
    return this._enqueue(() =>
      this._applySmartEffectNow(deviceId, effect, primaryRgb, secondaryRgb, zoneRgbMap, speedPct)
    );
  }

  async _applySmartEffectNow(deviceId, effect, primaryRgb, secondaryRgb, zoneRgbMap = {}, speedPct = 50) {
    if (!this.connected || !this.socket) return false;
    const dev = this.devices.find((d) => d.id === deviceId);
    if (!dev) return false;

    const isMotherboard =
      dev.type === 'Motherboard' ||
      /asrock|polychrome|b550|steel legend|asus|aura|msi|mystic|gigabyte|aorus/i.test(dev.name);

    const modes = dev.modes || [];
    const findMode = (patterns) => {
      for (const rx of patterns) {
        const found = modes.find((m) => rx.test(m.name));
        if (found) return found;
      }
      return null;
    };

    const isOff = primaryRgb.r === 0 && primaryRgb.g === 0 && primaryRgb.b === 0 &&
      (!secondaryRgb || (secondaryRgb.r === 0 && secondaryRgb.g === 0 && secondaryRgb.b === 0));

    let chosenMode = null;
    if (isOff) {
      chosenMode = findMode([/^off$/i]);
    } else if (effect === 'rainbow') {
      chosenMode = findMode([/^rainbow$/i, /rainbow wave/i, /spectrum/i, /^wave$/i]);
    } else if (effect === 'aurora') {
      chosenMode = findMode([/^water$/i, /^wave$/i, /chase fade/i, /spectrum/i, /^rainbow$/i]);
    } else if (effect === 'breathing') {
      chosenMode = findMode([/^breathing$/i, /^pulse$/i, /^static$/i]);
    } else {
      // solid, dual-split, temp-reactive -> hardware Static!
      chosenMode = isMotherboard
        ? findMode([/^static$/i, /^direct$/i])
        : findMode([/^direct$/i, /^static$/i]);
    }

    if (!chosenMode) {
      return this._applySmartStaticNow(deviceId, primaryRgb, zoneRgbMap);
    }

    // Scale speed cleanly into the mode's exact [speedMin, speedMax] range
    const modeCopy = { ...chosenMode };
    if (modeCopy.flags & MODE_FLAG.HAS_SPEED) {
      const sMin = Number(modeCopy.speedMin || 0);
      const sMax = Number(modeCopy.speedMax || 0);
      if (sMax !== sMin) {
        const ratio = Math.max(0, Math.min(1, speedPct / 100));
        modeCopy.speed = Math.round(sMin + (sMax - sMin) * ratio);
      }
    }

    const usesPerLed = !!(modeCopy.flags & MODE_FLAG.HAS_PER_LED_COLOR);
    const usesModeSpecific = !!(modeCopy.flags & MODE_FLAG.HAS_MODE_SPECIFIC_COLOR);

    // Send mode change first
    const colorModeToSend = usesPerLed
      ? COLOR_MODE.PER_LED
      : usesModeSpecific
        ? COLOR_MODE.MODE_SPECIFIC
        : modeCopy.colorMode;

    this.updateMode(deviceId, modeCopy, usesModeSpecific ? primaryRgb : null, colorModeToSend);

    // If mode accepts per-LED colors (Static, Breathing, Direct...), send 1 atomic full-device frame!
    if (usesPerLed && dev.ledCount > 0 && !isOff) {
      // Motherboards (e.g. ASRock Polychrome USB) write mode across 6+ zones over HID and need ~220ms to settle
      await sleep(isMotherboard ? 220 : 110);
      const fullFrame = [];
      const onboardZoneFrames = [];
      if (dev.zones && dev.zones.length > 0) {
        for (let zi = 0; zi < dev.zones.length; zi++) {
          const z = dev.zones[zi];
          if (z.ledCount <= 0) continue;
          let rgb = zoneRgbMap[z.id] || primaryRgb;
          if (effect === 'dual-split' && !zoneRgbMap[z.id] && secondaryRgb) {
            // Split zones cleanly: even zones = primary, odd zones = secondary!
            rgb = zi % 2 === 0 ? primaryRgb : secondaryRgb;
          }
          const zColors = [];
          for (let i = 0; i < z.ledCount; i++) {
            fullFrame.push(rgb);
            zColors.push(rgb);
          }
          if (isMotherboard && z.ledCount <= 20) {
            onboardZoneFrames.push({ zoneId: z.id, colors: zColors });
          }
        }
      }
      while (fullFrame.length < dev.ledCount) fullFrame.push(primaryRgb);
      if (fullFrame.length > dev.ledCount) fullFrame.length = dev.ledCount;
      this.updateDeviceLeds(deviceId, fullFrame);

      // Reinforce small onboard motherboard zones (IO Cover, PCB/PCH, 12V RGB headers) individually
      // so controllers that drop tail zones during full-buffer writes always sync every onboard LED!
      if (isMotherboard && onboardZoneFrames.length > 0) {
        await sleep(90);
        for (const zf of onboardZoneFrames) {
          if (!this.connected || !this.socket) break;
          this.updateZoneLeds(deviceId, zf.zoneId, zf.colors);
          await sleep(35);
        }
      }
    }

    return true;
  }

  /**
   * Smart static color apply — works reliably on ASRock Polychrome USB/v2 (B550M Steel Legend),
   * ENE DRAM, Redragon mice, ASUS Aura, MSI Mystic Light, Gigabyte, Lian Li, Corsair, etc.!
   */
  applySmartStatic(deviceId, fallbackRgb, zoneRgbMap = {}) {
    return this._enqueue(() => this._applySmartStaticNow(deviceId, fallbackRgb, zoneRgbMap));
  }

  async _applySmartStaticNow(deviceId, fallbackRgb, zoneRgbMap = {}) {
    if (!this.connected || !this.socket) return false;
    const dev = this.devices.find((d) => d.id === deviceId);
    if (!dev) return false;

    const modes = dev.modes || [];
    const directMode = modes.find((m) => /^direct$/i.test(m.name));
    const staticMode = modes.find((m) => /^static$/i.test(m.name));

    // Prefer hardware "Static" mode (PER_LED) on Motherboards over "Direct",
    // and send ALL zones combined in ONE atomic UPDATE_LEDS (1050) packet + onboard zone reinforcement!
    const isMotherboard =
      dev.type === 'Motherboard' ||
      /asrock|polychrome|b550|steel legend|asus|aura|msi|mystic|gigabyte|aorus/i.test(dev.name);
    const chosenPerLedMode = isMotherboard
      ? (staticMode && (staticMode.flags & MODE_FLAG.HAS_PER_LED_COLOR) ? staticMode : null) ||
        (directMode && (directMode.flags & MODE_FLAG.HAS_PER_LED_COLOR) ? directMode : null)
      : (directMode && (directMode.flags & MODE_FLAG.HAS_PER_LED_COLOR) ? directMode : null) ||
        (staticMode && (staticMode.flags & MODE_FLAG.HAS_PER_LED_COLOR) ? staticMode : null);

    if (chosenPerLedMode && dev.ledCount > 0) {
      this.updateMode(deviceId, chosenPerLedMode, null, COLOR_MODE.PER_LED);
      await sleep(isMotherboard ? 220 : 120);

      // Build ONE atomic full-device LED frame combining every zone's exact color!
      const fullFrame = [];
      const onboardZoneFrames = [];
      if (dev.zones && dev.zones.length > 0) {
        for (const z of dev.zones) {
          if (z.ledCount <= 0) continue;
          const rgb = zoneRgbMap[z.id] || fallbackRgb;
          const zColors = [];
          for (let i = 0; i < z.ledCount; i++) {
            fullFrame.push(rgb);
            zColors.push(rgb);
          }
          if (isMotherboard && z.ledCount <= 20) {
            onboardZoneFrames.push({ zoneId: z.id, colors: zColors });
          }
        }
      }
      while (fullFrame.length < dev.ledCount) fullFrame.push(fallbackRgb);
      if (fullFrame.length > dev.ledCount) fullFrame.length = dev.ledCount;

      this.updateDeviceLeds(deviceId, fullFrame);
      if (isMotherboard && onboardZoneFrames.length > 0) {
        await sleep(90);
        for (const zf of onboardZoneFrames) {
          if (!this.connected || !this.socket) break;
          this.updateZoneLeds(deviceId, zf.zoneId, zf.colors);
          await sleep(35);
        }
      }
      return true;
    }

    if (staticMode && (staticMode.flags & MODE_FLAG.HAS_MODE_SPECIFIC_COLOR)) {
      this.updateMode(deviceId, staticMode, fallbackRgb, COLOR_MODE.MODE_SPECIFIC);
      return true;
    }

    this.setCustomMode(deviceId);
    await sleep(80);
    if (dev.ledCount > 0) {
      const frame = Array.from({ length: dev.ledCount }, () => fallbackRgb);
      this.updateDeviceLeds(deviceId, frame);
    }
    return true;
  }
}

module.exports = { OpenRGBClient };
