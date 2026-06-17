(function () {
  const CONFIG = {
    standard: {
      maxOnScreen: 4,
      minInterval: 2000,
      maxInterval: 3000,
      speed: 80,
      lanes: [16, 40, 64, 84],
      maxLen: 36,
      showNick: true,
    },
    compact: {
      maxOnScreen: 3,
      minInterval: 2000,
      maxInterval: 3000,
      speed: 75,
      lanes: [18, 50, 78],
      maxLen: 32,
      showNick: true,
    },
    stealth: {
      maxOnScreen: 3,
      minInterval: 2000,
      maxInterval: 3000,
      speed: 75,
      lanes: [14, 50, 86],
      maxLen: 30,
      showNick: false,
    },
  };

  function displayText(comment, mode) {
    const cfg = CONFIG[mode] ?? CONFIG.standard;
    const text = comment.content.replace(/\s+/g, ' ').trim();
    return text.length > cfg.maxLen ? `${text.slice(0, cfg.maxLen)}…` : text;
  }

  class DanmakuPlayer {
    constructor(layerEl) {
      this.layerEl = layerEl;
      this.comments = [];
      this.enabled = localStorage.getItem('ncm-lyrics-danmaku') !== 'off';
      this.playing = false;
      this.mode = 'standard';
      this.trackId = null;
      this.nextIndex = 0;
      this.laneCursor = 0;
      this.laneFreeAt = [];
      this.timer = null;
      this.activeCount = 0;
    }

    cfg() {
      return CONFIG[this.mode] ?? CONFIG.standard;
    }

    setEnabled(enabled) {
      this.enabled = enabled;
      localStorage.setItem('ncm-lyrics-danmaku', enabled ? 'on' : 'off');
      if (!enabled) {
        this.clear();
      } else if (this.playing && this.comments.length) {
        this.ensureScheduled();
      }
    }

    isEnabled() {
      return this.enabled;
    }

    setMode(mode) {
      this.mode = mode;
      this.laneFreeAt = [];
    }

    setPlaying(playing) {
      const wasPlaying = this.playing;
      this.playing = playing;

      if (!playing) {
        if (this.timer) {
          clearTimeout(this.timer);
          this.timer = null;
        }
        return;
      }

      if (!wasPlaying && this.enabled && this.comments.length) {
        this.ensureScheduled();
      }
    }

    setComments(trackId, comments) {
      const changed = trackId !== this.trackId;
      this.trackId = trackId;
      this.comments = comments ?? [];
      if (changed) {
        this.nextIndex = 0;
        this.laneCursor = 0;
        this.laneFreeAt = [];
        this.clear();
      }
      if (this.enabled && this.playing && this.comments.length) {
        this.ensureScheduled(800);
      }
    }

    ensureScheduled(delay) {
      if (this.timer) return;
      this.scheduleNext(delay);
    }

    clear() {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      this.layerEl.innerHTML = '';
      this.activeCount = 0;
      this.laneFreeAt = [];
    }

    reserveLane(itemHeight, durationMs) {
      const cfg = this.cfg();
      const layerHeight = Math.max(this.layerEl.clientHeight, 48);
      const margin = 3;
      const maxTop = Math.max(margin, layerHeight - itemHeight - margin);
      const now = Date.now();
      const lanes = cfg.lanes;
      const lockMs = Math.min(durationMs * 0.5, 6000);

      for (let i = 0; i < lanes.length; i++) {
        const idx = (this.laneCursor + i) % lanes.length;
        if (now < (this.laneFreeAt[idx] ?? 0)) continue;

        const ratio = lanes[idx] / 100;
        let top = ratio * layerHeight - itemHeight / 2;
        top = Math.max(margin, Math.min(top, maxTop));

        this.laneFreeAt[idx] = now + lockMs;
        this.laneCursor = (idx + 1) % lanes.length;
        return top;
      }

      return null;
    }

    scheduleNext(delay) {
      if (!this.enabled || !this.playing || !this.comments.length) return;

      if (this.timer) clearTimeout(this.timer);

      const cfg = this.cfg();
      const wait = delay ?? cfg.minInterval + Math.random() * (cfg.maxInterval - cfg.minInterval);

      this.timer = setTimeout(() => {
        this.timer = null;
        const spawned = this.spawnOne();
        if (!spawned) {
          this.scheduleNext(400);
        } else {
          this.scheduleNext();
        }
      }, wait);
    }

    spawnOne() {
      if (!this.enabled || !this.playing || !this.comments.length) return false;
      if (this.activeCount >= this.cfg().maxOnScreen) return false;

      const comment = this.comments[this.nextIndex % this.comments.length];
      const cfg = this.cfg();

      const item = document.createElement('div');
      item.className = 'danmaku-item';
      if (this.mode !== 'stealth' && comment.likedCount >= 500) {
        item.classList.add('hot');
      }

      const text = document.createElement('span');
      text.className = 'danmaku-text';
      text.textContent = displayText(comment, this.mode);

      if (cfg.showNick) {
        const nick = document.createElement('span');
        nick.className = 'danmaku-nick';
        nick.textContent = comment.nickname;
        item.appendChild(nick);
      }

      item.appendChild(text);
      item.style.transform = 'translateX(0)';
      item.style.transition = 'none';

      this.layerEl.appendChild(item);

      const layerWidth = Math.max(this.layerEl.clientWidth, 240);
      const itemWidth = item.offsetWidth;
      const itemHeight = item.offsetHeight;
      const durationMs = ((layerWidth + itemWidth) / cfg.speed) * 1000;
      const top = this.reserveLane(itemHeight, durationMs);

      if (top === null) {
        item.remove();
        return false;
      }

      this.nextIndex += 1;
      item.style.top = `${top}px`;

      const travel = -(layerWidth + itemWidth);
      this.activeCount += 1;

      const cleanup = () => {
        item.remove();
        this.activeCount = Math.max(0, this.activeCount - 1);
      };

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          item.style.transition = `transform ${durationMs}ms linear`;
          item.style.transform = `translateX(${travel}px)`;
        });
      });

      item.addEventListener('transitionend', cleanup, { once: true });
      setTimeout(cleanup, durationMs + 500);
      return true;
    }
  }

  window.DanmakuPlayer = DanmakuPlayer;
})();
