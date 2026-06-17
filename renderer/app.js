/// <reference path="./global.d.ts" />

/** @typedef {import('../lib/lrc').LyricState} LyricState */
/** @typedef {import('../lib/lrc').LyricLine} LyricLine */

const songNameEl = document.getElementById('song-name');
const artistNameEl = document.getElementById('artist-name');
const coverEl = document.getElementById('cover');
const lyricsListEl = document.getElementById('lyrics-list');
const lyricsScrollEl = document.getElementById('lyrics-scroll');
const stealthLyricEl = document.getElementById('stealth-lyric');
const stealthBufferA = document.getElementById('stealth-buffer-a');
const stealthBufferB = document.getElementById('stealth-buffer-b');
let activeStealthBuffer = stealthBufferA;
let idleStealthBuffer = stealthBufferB;
let lastStealthKey = '';
const statusTextEl = document.getElementById('status-text');
const appEl = document.querySelector('.app');
const btnMode = document.getElementById('btn-mode');
const btnDanmaku = document.getElementById('btn-danmaku');
const danmakuLayerEl = document.getElementById('danmaku-layer');
const danmaku = new window.DanmakuPlayer(danmakuLayerEl);

const MODES = ['standard', 'compact', 'stealth'];
const MODE_LABELS = { standard: '标准', compact: '紧凑', stealth: '隐蔽' };
const MODE_ICONS = { standard: '标', compact: '紧', stealth: '隐' };

let displayMode = localStorage.getItem('ncm-lyrics-display-mode') || 'standard';

let currentLines = [];
let currentIndex = -1;
let offsetSeconds = 0;
let renderedTrackId = null;
let lastLyricsLoaded = false;
let hasTranslationFlag = false;
let commentsAppliedForTrack = null;

function formatOffset(seconds) {
  const sign = seconds >= 0 ? '+' : '';
  return `${sign}${seconds.toFixed(1)}s`;
}

function syncToLine(index) {
  const line = currentLines[index];
  if (!line) return;

  window.lyricsAPI.syncToLine(line.time).then((newOffset) => {
    offsetSeconds = newOffset;
    currentIndex = index;
    updateHighlight(index, hasTranslationFlag);

    const lineEl = lyricsListEl.querySelector(`.lyric-line[data-index="${index}"]`);
    if (lineEl) {
      lineEl.classList.add('sync-flash');
      setTimeout(() => lineEl.classList.remove('sync-flash'), 700);
    }

    statusTextEl.textContent = `已校准到第 ${index + 1} 句 · 偏移 ${formatOffset(offsetSeconds)}`;
  });
}

function getCurrentIndex(lines, position) {
  if (!lines.length) return -1;
  let index = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= position + 0.05) index = i;
    else break;
  }
  return index;
}

function renderLines(lines, hasTranslation, lyricsLoaded) {
  if (displayMode === 'stealth') {
    lyricsListEl.innerHTML = '';
    return;
  }

  if (!lines.length) {
    lyricsListEl.innerHTML = lyricsLoaded
      ? '<p class="placeholder">暂无歌词</p>'
      : '<p class="placeholder">加载歌词中...</p>';
    return;
  }

  lyricsListEl.innerHTML = lines
    .map((line, index) => {
      const translation =
        hasTranslation && line.translation
          ? `<div class="translation">${escapeHtml(line.translation)}</div>`
          : '';
      return `<div class="lyric-line" data-index="${index}" title="点击校准到此句">
        <div class="original">${escapeHtml(line.text)}</div>
        ${translation}
      </div>`;
    })
    .join('');
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getScrollPadding() {
  if (displayMode === 'stealth') return 8;
  if (displayMode === 'compact') return 80;
  return 120;
}

function applyDisplayMode(mode) {
  displayMode = mode;
  appEl.classList.remove('mode-standard', 'mode-compact', 'mode-stealth');
  appEl.classList.add(`mode-${mode}`);
  btnMode.textContent = MODE_ICONS[mode];
  btnMode.title = `展示模式：${MODE_LABELS[mode]}（点击切换）`;
  btnMode.classList.toggle('active-mode', mode === 'stealth');
  localStorage.setItem('ncm-lyrics-display-mode', mode);
  window.lyricsAPI.setDisplayMode(mode);
  document.documentElement.classList.toggle('mode-stealth-root', mode === 'stealth');
  danmaku.setMode(mode);
  if (mode === 'stealth') {
    lyricsListEl.innerHTML = '';
  } else {
    renderLines(currentLines, hasTranslationFlag, lastLyricsLoaded);
  }
  if (currentIndex >= 0) updateHighlight(currentIndex, hasTranslationFlag);
}

function clearStealthBuffers() {
  [stealthBufferA, stealthBufferB].forEach((buf) => {
    buf.querySelector('.stealth-original').textContent = '';
    const sub = buf.querySelector('.stealth-translation');
    sub.textContent = '';
    sub.hidden = true;
    buf.hidden = true;
  });
  lastStealthKey = '';
}

function updateStealthLine(lines, index, hasTranslation) {
  if (displayMode !== 'stealth') {
    stealthLyricEl.hidden = true;
    clearStealthBuffers();
    lyricsScrollEl.hidden = false;
    return;
  }

  lyricsScrollEl.hidden = true;
  lyricsListEl.innerHTML = '';

  if (index < 0 || !lines[index]) {
    stealthLyricEl.hidden = true;
    clearStealthBuffers();
    return;
  }

  const line = lines[index];
  const key = `${index}:${line.text}:${hasTranslation ? line.translation || '' : ''}`;
  if (key === lastStealthKey) {
    stealthLyricEl.hidden = false;
    activeStealthBuffer.hidden = false;
    return;
  }

  const target = idleStealthBuffer;
  const originalEl = target.querySelector('.stealth-original');
  const translationEl = target.querySelector('.stealth-translation');

  originalEl.textContent = line.text;
  if (hasTranslation && line.translation) {
    translationEl.textContent = line.translation;
    translationEl.hidden = false;
  } else {
    translationEl.textContent = '';
    translationEl.hidden = true;
  }

  activeStealthBuffer.hidden = true;
  target.hidden = false;
  stealthLyricEl.hidden = false;

  const prevActive = activeStealthBuffer;
  activeStealthBuffer = target;
  idleStealthBuffer = prevActive;
  lastStealthKey = key;

  prevActive.querySelector('.stealth-original').textContent = '';
  const prevSub = prevActive.querySelector('.stealth-translation');
  prevSub.textContent = '';
  prevSub.hidden = true;

  window.lyricsAPI.invalidate();
}

function updateHighlight(index, hasTranslation = false) {
  updateStealthLine(currentLines, index, hasTranslation);

  if (displayMode === 'stealth') return;

  const lineEls = lyricsListEl.querySelectorAll('.lyric-line');
  lineEls.forEach((el, i) => {
    el.classList.remove('active', 'near');
    if (i === index) el.classList.add('active');
    else if (Math.abs(i - index) === 1) el.classList.add('near');
  });

  const activeEl = lineEls[index];
  if (activeEl) {
    const offset = activeEl.offsetTop - getScrollPadding();
    lyricsListEl.style.transform = `translateY(${-offset}px)`;
  }
}

function updateTrackInfo(state) {
  if (!state.track) {
    songNameEl.textContent = '等待播放...';
    artistNameEl.textContent = '请打开网易云音乐并开始播放';
    coverEl.classList.remove('visible');
    return;
  }

  songNameEl.textContent = state.track.name;
  artistNameEl.textContent = `${state.track.artists} · ${state.track.album}`;

  if (state.track.picUrl) {
    coverEl.src = state.track.picUrl;
    coverEl.classList.add('visible');
  } else {
    coverEl.classList.remove('visible');
  }
}

function handleStateUpdate(state) {
  updateTrackInfo(state);

  const trackId = state.track?.id ?? null;
  const needsRender =
    trackId !== renderedTrackId ||
    state.lines.length !== currentLines.length ||
    state.lyricsLoaded !== lastLyricsLoaded;

  if (needsRender) {
    renderedTrackId = trackId;
    currentLines = state.lines;
    lastLyricsLoaded = state.lyricsLoaded;
    hasTranslationFlag = state.hasTranslation;
    offsetSeconds = 0;
    renderLines(state.lines, state.hasTranslation, state.lyricsLoaded);
    currentIndex = -1;
    commentsAppliedForTrack = null;
  }

  if (state.commentsLoaded && trackId && commentsAppliedForTrack !== trackId) {
    commentsAppliedForTrack = trackId;
    danmaku.setComments(trackId, state.comments ?? []);
  }

  if (!trackId) {
    commentsAppliedForTrack = null;
    danmaku.setComments(null, []);
  }

  danmaku.setPlaying(state.isPlaying);

  const position = state.position;
  const index = getCurrentIndex(currentLines, position);
  if (index !== currentIndex) {
    currentIndex = index;
    updateHighlight(index, hasTranslationFlag);
  }

  const syncLabel =
    state.syncSource === 'ui'
      ? 'UI'
      : state.syncSource === 'media-remote'
        ? '系统'
        : '估算';
  const playLabel = state.isPlaying ? '' : ' · 已暂停';
  const danmakuLabel = danmaku.isEnabled() ? ' · 弹幕' : '';
  const mode = state.hasTranslation ? '中英对照' : '原文';
  statusTextEl.textContent = state.track
    ? `${mode} · ${syncLabel} · ${formatTime(position)}${playLabel}${danmakuLabel}`
    : '等待网易云音乐播放';
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

document.getElementById('btn-close').addEventListener('click', () => {
  window.lyricsAPI.closeWindow();
});

document.getElementById('btn-minimize').addEventListener('click', () => {
  window.lyricsAPI.minimizeWindow();
});

document.getElementById('btn-refresh').addEventListener('click', () => {
  window.lyricsAPI.refresh();
});

btnMode.addEventListener('click', () => {
  const next = MODES[(MODES.indexOf(displayMode) + 1) % MODES.length];
  applyDisplayMode(next);
});

btnDanmaku.addEventListener('click', () => {
  const next = !danmaku.isEnabled();
  danmaku.setEnabled(next);
  btnDanmaku.classList.toggle('active-danmaku', next);
  btnDanmaku.title = next ? '评论弹幕：开（点击关闭）' : '评论弹幕：关（点击开启）';
});

btnDanmaku.classList.toggle('active-danmaku', danmaku.isEnabled());
btnDanmaku.title = danmaku.isEnabled() ? '评论弹幕：开（点击关闭）' : '评论弹幕：关（点击开启）';

applyDisplayMode(MODES.includes(displayMode) ? displayMode : 'standard');

lyricsListEl.addEventListener('click', (event) => {
  const lineEl = event.target.closest('.lyric-line');
  if (!lineEl || displayMode === 'stealth') return;
  const index = Number(lineEl.dataset.index);
  if (!Number.isFinite(index)) return;
  syncToLine(index);
});

document.getElementById('offset-minus').addEventListener('click', () => {
  offsetSeconds -= 0.5;
  window.lyricsAPI.setOffset(offsetSeconds);
  statusTextEl.textContent = `偏移 ${formatOffset(offsetSeconds)}`;
});

document.getElementById('offset-plus').addEventListener('click', () => {
  offsetSeconds += 0.5;
  window.lyricsAPI.setOffset(offsetSeconds);
  statusTextEl.textContent = `偏移 ${formatOffset(offsetSeconds)}`;
});

document.getElementById('offset-reset').addEventListener('click', () => {
  offsetSeconds = 0;
  window.lyricsAPI.setOffset(0);
  statusTextEl.textContent = '偏移已重置';
});

window.lyricsAPI.onUpdate(handleStateUpdate);
window.lyricsAPI.onError((message) => {
  statusTextEl.textContent = message;
});

window.lyricsAPI.onHint((message) => {
  statusTextEl.textContent = message;
});

window.lyricsAPI.getState().then(handleStateUpdate);
