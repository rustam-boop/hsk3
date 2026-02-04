const STORAGE_KEY_PREFIX = 'hsk-progress-v1-';
const SETTINGS_KEY = 'hsk-settings-v1';
const LEVELS = ['HSK3', 'HSK4'];

const intervalsDays = {
  1: 0,
  2: 1,
  3: 3,
  4: 7,
};

const elements = {
  card: document.getElementById('card'),
  cardBack: document.getElementById('card-back'),
  hanzi: document.getElementById('card-hanzi'),
  pinyin: document.getElementById('card-pinyin'),
  ru: document.getElementById('card-ru'),
  controls: document.getElementById('controls'),
  statTotal: document.getElementById('stat-total'),
  statDue: document.getElementById('stat-due'),
  statMastered: document.getElementById('stat-mastered'),
  progressBar: document.getElementById('progress-bar'),
  sessionMeta: document.getElementById('session-meta'),
  shuffle: document.getElementById('shuffle'),
  reset: document.getElementById('reset'),
  tabs: Array.from(document.querySelectorAll('.tab')),
  title: document.querySelector('h1'),
  subtitle: document.querySelector('.brand p'),
  statDueBox: document.getElementById('stat-due-box'),
  statMasteredBox: document.getElementById('stat-mastered-box'),
  listPanel: document.getElementById('list-panel'),
  listTitle: document.getElementById('list-title'),
  listBody: document.getElementById('list-body'),
  listClose: document.getElementById('list-close'),
};

let cards = [];
let progress = {};
let queue = [];
let current = null;
let shown = false;
let sessionIndex = 0;
let sessionTotal = 0;
let currentLevel = 'HSK3';

function storageKey(level) {
  return `${STORAGE_KEY_PREFIX}${level}`;
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn('Некорректные данные в localStorage, сбрасываю.', err);
    return fallback;
  }
}

function loadProgress(level) {
  try {
    const raw = localStorage.getItem(storageKey(level));
    return safeJsonParse(raw, {});
  } catch (err) {
    console.warn('LocalStorage недоступен, прогресс не сохранится.', err);
    return {};
  }
}

function saveProgress() {
  try {
    localStorage.setItem(storageKey(currentLevel), JSON.stringify(progress));
  } catch (err) {
    console.warn('Не удалось сохранить прогресс.', err);
  }
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return safeJsonParse(raw, { level: 'HSK3' });
  } catch (err) {
    console.warn('LocalStorage недоступен, настройки не сохранятся.', err);
    return { level: 'HSK3' };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ level: currentLevel })
    );
  } catch (err) {
    console.warn('Не удалось сохранить настройки.', err);
  }
}

function ensureProgress() {
  cards.forEach((card) => {
    if (!progress[card.id]) {
      progress[card.id] = {
        box: 1,
        correct: 0,
        incorrect: 0,
        lastSeen: 0,
        due: 0,
      };
    }
  });
}

function isDue(card) {
  const state = progress[card.id];
  if (!state) return true;
  return state.due <= Date.now();
}

function buildQueue() {
  const filtered = cards.filter((card) => isDue(card));
  queue = shuffleArray(filtered.slice());
  sessionIndex = 0;
  sessionTotal = queue.length;
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function updateStats() {
  elements.statTotal.textContent = cards.length;
  const dueCount = cards.filter(isDue).length;
  elements.statDue.textContent = dueCount;
  const mastered = cards.filter((c) => progress[c.id] && progress[c.id].box >= 4).length;
  elements.statMastered.textContent = mastered;
}

function showList(title, list) {
  elements.listTitle.textContent = title;
  elements.listBody.textContent = list.length ? list.join(' ') : 'Пока пусто.';
  elements.listPanel.classList.add('visible');
}

function hideList() {
  elements.listPanel.classList.remove('visible');
}

function getDueHanziList() {
  return cards.filter(isDue).map((c) => c.hanzi);
}

function getMasteredHanziList() {
  return cards.filter((c) => progress[c.id] && progress[c.id].box >= 4).map((c) => c.hanzi);
}

function updateSessionUI() {
  const percent = sessionTotal === 0 ? 0 : Math.round((sessionIndex / sessionTotal) * 100);
  elements.progressBar.style.width = `${percent}%`;
  elements.sessionMeta.textContent = `${sessionIndex} из ${sessionTotal}`;
}

function showCard(card) {
  current = card;
  shown = false;
  elements.card.classList.remove('revealed');
  elements.controls.classList.remove('visible');
  if (!card) {
    elements.hanzi.textContent = 'Готово!';
    elements.pinyin.textContent = '';
    elements.ru.textContent = cards.length === 0
      ? 'Не удалось загрузить карточки. Проверьте файлы data/cards-hsk3.js и data/cards-hsk4.js.'
      : 'Нет карточек на сегодня. Переключите режим или обновите очередь.';
    elements.card.classList.add('revealed');
    return;
  }
  elements.hanzi.textContent = card.hanzi;
  elements.pinyin.textContent = card.pinyin || '';
  elements.ru.textContent = card.ru || '';
}

function revealCard() {
  if (!current) return;
  shown = true;
  elements.card.classList.add('revealed');
  elements.controls.classList.add('visible');
}

function scheduleCard(cardId, grade) {
  const state = progress[cardId];
  if (!state) return;
  const now = Date.now();
  if (grade === 'know') {
    state.box = 4;
    state.correct += 1;
    const days = intervalsDays[state.box] || 7;
    state.due = now + days * 24 * 60 * 60 * 1000;
  } else if (grade === 'again') {
    state.box = 1;
    state.incorrect += 1;
    state.due = now;
  } else if (grade === 'later') {
    state.due = now;
  } else if (grade === 'hard') {
    state.box = Math.max(1, state.box - 1);
    state.incorrect += 1;
    state.due = now;
  }
  state.lastSeen = now;
}

function nextCard() {
  if (queue.length === 0) {
    showCard(null);
    updateSessionUI();
    return;
  }
  const card = queue.shift();
  sessionIndex += 1;
  showCard(card);
  updateSessionUI();
}

function handleGrade(grade) {
  if (!current || !shown) return;
  scheduleCard(current.id, grade);
  saveProgress();
  updateStats();
  nextCard();
}

function setActiveTab(level) {
  elements.tabs.forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.level === level);
  });
}

function updateTitle(level) {
  elements.title.textContent = `${level} карточки`;
  elements.subtitle.textContent = 'Учите иероглифы через озвучивание и самопроверку';
}

function loadCardsForLevel(level) {
  if (level === 'HSK3' && Array.isArray(window.HSK3_CARDS)) return window.HSK3_CARDS;
  if (level === 'HSK4' && Array.isArray(window.HSK4_CARDS)) return window.HSK4_CARDS;
  return [];
}

function setLevel(level) {
  if (!LEVELS.includes(level)) return;
  currentLevel = level;
  setActiveTab(level);
  updateTitle(level);
  cards = loadCardsForLevel(level);
  progress = loadProgress(level);
  ensureProgress();
  updateStats();
  buildQueue();
  updateSessionUI();
  nextCard();
  saveSettings();
}

async function init() {
  const settings = loadSettings();
  const initialLevel = LEVELS.includes(settings.level) ? settings.level : 'HSK3';
  setLevel(initialLevel);
}

// Event listeners

elements.card.addEventListener('click', () => {
  if (!shown) revealCard();
});

elements.controls.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-grade]');
  if (!button) return;
  handleGrade(button.dataset.grade);
});

elements.shuffle.addEventListener('click', () => {
  buildQueue();
  updateSessionUI();
  nextCard();
});

elements.reset.addEventListener('click', () => {
  if (!confirm('Сбросить весь прогресс?')) return;
  localStorage.removeItem(storageKey(currentLevel));
  progress = {};
  ensureProgress();
  updateStats();
  buildQueue();
  updateSessionUI();
  nextCard();
});

elements.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    if (tab.dataset.level === currentLevel) return;
    setLevel(tab.dataset.level);
  });
});

elements.statDueBox.addEventListener('click', () => {
  showList(`К повторению — ${currentLevel}`, getDueHanziList());
});

elements.statMasteredBox.addEventListener('click', () => {
  showList(`Освоено — ${currentLevel}`, getMasteredHanziList());
});

elements.statDueBox.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    showList(`К повторению — ${currentLevel}`, getDueHanziList());
  }
});

elements.statMasteredBox.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    showList(`Освоено — ${currentLevel}`, getMasteredHanziList());
  }
});

elements.listClose.addEventListener('click', hideList);

window.addEventListener('load', init);
