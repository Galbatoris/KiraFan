const https = require('https');
const { EventEmitter } = require('events');

/**
 * Official Riot League of Legends Live Client Data API poller (https://127.0.0.1:2999)
 * 100% official read-only local API — zero anti-cheat risk.
 */
class LoLLiveWatcher extends EventEmitter {
  constructor() {
    super();
    this.timer = null;
    this.enabled = false;
    this.lastHp = null;
    this.lastEventCount = 0;
    this.lastStateKey = '';
  }

  start() {
    if (this.timer) return;
    this.enabled = true;
    this.timer = setInterval(() => this.poll(), 700);
    this.poll();
  }

  stop() {
    this.enabled = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.lastHp = null;
    this.lastEventCount = 0;
    this.lastStateKey = '';
  }

  fetchJson() {
    return new Promise((resolve, reject) => {
      const req = https.request(
        {
          hostname: '127.0.0.1',
          port: 2999,
          path: '/liveclientdata/allgamedata',
          method: 'GET',
          rejectUnauthorized: false,
          timeout: 650,
        },
        (res) => {
          let body = '';
          res.on('data', (chunk) => (body += chunk));
          res.on('end', () => {
            try {
              resolve(JSON.parse(body));
            } catch (e) {
              reject(e);
            }
          });
        }
      );
      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('timeout'));
      });
      req.end();
    });
  }

  async poll() {
    if (!this.enabled) return;
    try {
      const data = await this.fetchJson();
      const active = data.activePlayer;
      if (!active || !active.championStats) return;

      const curHp = Number(active.championStats.currentHealth || 0);
      const maxHp = Math.max(1, Number(active.championStats.maxHealth || 1));
      const hpPct = Math.round((curHp / maxHp) * 100);

      const summonerName = active.summonerName || active.riotIdGameName || '';
      const me = (data.allPlayers || []).find(
        (p) =>
          p.summonerName === summonerName ||
          p.riotIdGameName === active.riotIdGameName ||
          p.riotId === active.riotId
      );

      const isDead = !!me?.isDead || curHp <= 0;
      const respawnTimer = Number(me?.respawnTimer || 0);
      const champion = me?.championName || 'Campeão';
      const rLevel = Number(active.abilities?.R?.abilityLevel || 0);

      let tookDamage = false;
      if (this.lastHp !== null && !isDead && this.lastHp - curHp > maxHp * 0.06) {
        tookDamage = true;
      }
      this.lastHp = curHp;

      // Detect kill / multikill events
      const events = data.events?.Events || [];
      let celebration = null;
      if (events.length > this.lastEventCount && this.lastEventCount > 0) {
        const fresh = events.slice(this.lastEventCount);
        for (const ev of fresh) {
          if (
            (ev.EventName === 'ChampionKill' || ev.EventName === 'Multikill') &&
            (ev.KillerName === summonerName || ev.KillerName === active.riotIdGameName)
          ) {
            celebration = ev.EventName;
          }
        }
      }
      this.lastEventCount = events.length;

      const state = {
        inMatch: true,
        champion,
        level: Number(active.level || 1),
        hpPct,
        isDead,
        respawnTimer: Math.round(respawnTimer),
        rUnlocked: rLevel > 0,
        tookDamage,
        celebration,
      };

      this.lastStateKey = 'in-match';
      this.emit('update', state);
    } catch {
      if (this.lastStateKey !== 'offline') {
        this.lastStateKey = 'offline';
        this.lastHp = null;
        this.lastEventCount = 0;
        this.emit('update', { inMatch: false });
      }
    }
  }
}

module.exports = { LoLLiveWatcher };
