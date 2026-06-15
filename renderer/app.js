/// <reference path="./global.d.ts" />

/** @typedef {import('../lib/lrc').LyricState} LyricState */
/** @typedef {import('../lib/lrc').LyricLine} LyricLine */

const songNameEl = document.getElementById('song-name');
const artistNameEl = document.getElementById('artist-name');
const coverEl = document.getElementById('cover');
const lyricsListEl = document.getElementById('lyrics-list');
const statusTextEl = document.getElementById('status-text');
const appEl = document.querySelector('.app');
const btnMode = document.getElementById('btn-mode');

const MODES = ['standard', 'compact', 'stealth'];
const MODE_LABELS = { standard: '标准', compact: '紧凑', stealth: '隐蔽' };
const MODE_ICONS = { standard: '标', compact: '紧', stealth: '隐' };

let displayMode = localStorage.getItem('ncm-lyrics-display-mode') || 'standard';

let currentLines = [];
let currentIndex = -1;
let offsetSeconds = 0;
let renderedTrackId = null;
let lastLyricsLoaded = false;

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
      return `<div class="lyric-line" data-index="${index}">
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
  if (currentIndex >= 0) updateHighlight(currentIndex);
}

function updateHighlight(index) {
  const lineEls = lyricsListEl.querySelectorAll('.lyric-line');
  lineEls.forEach((el, i) => {
    el.classList.remove('active', 'near');
    if (i === index) el.classList.add('active');
    else if (displayMode !== 'stealth' && Math.abs(i - index) === 1) el.classList.add('near');
  });

  const activeEl = lineEls[index];
  if (activeEl && displayMode !== 'stealth') {
    const offset = activeEl.offsetTop - getScrollPadding();
    lyricsListEl.style.transform = `translateY(${-offset}px)`;
  } else {
    lyricsListEl.style.transform = 'translateY(0)';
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
    offsetSeconds = 0;
    renderLines(state.lines, state.hasTranslation, state.lyricsLoaded);
    currentIndex = -1;
  }

  const position = state.position;
  const index = getCurrentIndex(currentLines, position);
  if (index !== currentIndex) {
    currentIndex = index;
    updateHighlight(index);
  }

  const mode = state.hasTranslation ? '中英对照' : '原文';
  statusTextEl.textContent = state.track
    ? `${mode} · ${formatTime(position)}`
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

applyDisplayMode(MODES.includes(displayMode) ? displayMode : 'standard');

document.getElementById('offset-minus').addEventListener('click', () => {
  offsetSeconds -= 0.5;
  window.lyricsAPI.setOffset(offsetSeconds);
  statusTextEl.textContent = `偏移 ${offsetSeconds >= 0 ? '+' : ''}${offsetSeconds.toFixed(1)}s`;
});

document.getElementById('offset-plus').addEventListener('click', () => {
  offsetSeconds += 0.5;
  window.lyricsAPI.setOffset(offsetSeconds);
  statusTextEl.textContent = `偏移 ${offsetSeconds >= 0 ? '+' : ''}${offsetSeconds.toFixed(1)}s`;
});

window.lyricsAPI.onUpdate(handleStateUpdate);
window.lyricsAPI.onError((message) => {
  statusTextEl.textContent = message;
});

window.lyricsAPI.getState().then(handleStateUpdate);
