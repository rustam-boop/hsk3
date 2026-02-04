const DATA_URL = 'data/cards.json';
const STORAGE_KEY = 'hsk3-progress-v1';
const SETTINGS_KEY = 'hsk3-settings-v1';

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
  onlyDue: document.getElementById('only-due'),
  shuffle: document.getElementById('shuffle'),
  reset: document.getElementById('reset'),
};

let cards = [];
let progress = {};
let queue = [];
let current = null;
let shown = false;
let sessionIndex = 0;
let sessionTotal = 0;

function loadProgress() {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : {};
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

function loadSettings() {
  const raw = localStorage.getItem(SETTINGS_KEY);
  return raw ? JSON.parse(raw) : { onlyDue: true };
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ onlyDue: elements.onlyDue.checked }));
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
  return state.due <= Date.now();
}

function buildQueue() {
  const onlyDue = elements.onlyDue.checked;
  const filtered = cards.filter((card) => (onlyDue ? isDue(card) : true));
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
  const mastered = cards.filter((c) => progress[c.id].box >= 4).length;
  elements.statMastered.textContent = mastered;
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
    elements.ru.textContent = 'Нет карточек на сегодня. Переключите режим или обновите очередь.';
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
  const now = Date.now();
  if (grade === 'know') {
    state.box = Math.min(4, state.box + 1);
    state.correct += 1;
    const days = intervalsDays[state.box] || 7;
    state.due = now + days * 24 * 60 * 60 * 1000;
  } else if (grade === 'again') {
    state.box = 1;
    state.incorrect += 1;
    state.due = now + 10 * 60 * 1000;
  } else if (grade === 'later') {
    state.due = now + 60 * 60 * 1000;
  } else if (grade === 'hard') {
    state.box = Math.max(1, state.box - 1);
    state.incorrect += 1;
    state.due = now + 6 * 60 * 60 * 1000;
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

async function init() {
  const settings = loadSettings();
  elements.onlyDue.checked = settings.onlyDue;

  try {
    const response = await fetch(DATA_URL);
    cards = await response.json();
  } catch (err) {
    if (Array.isArray(window.HSK3_CARDS)) {
      cards = window.HSK3_CARDS;
    } else {
      console.error('Не удалось загрузить карточки', err);
      elements.hanzi.textContent = 'Ошибка';
      elements.ru.textContent = 'Не удалось загрузить карточки. Откройте страницу через локальный сервер.';
      return;
    }
  }

  progress = loadProgress();
  ensureProgress();

  updateStats();
  buildQueue();
  updateSessionUI();
  nextCard();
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

elements.onlyDue.addEventListener('change', () => {
  saveSettings();
  buildQueue();
  updateSessionUI();
  nextCard();
});

elements.shuffle.addEventListener('click', () => {
  buildQueue();
  updateSessionUI();
  nextCard();
});

elements.reset.addEventListener('click', () => {
  if (!confirm('Сбросить весь прогресс?')) return;
  localStorage.removeItem(STORAGE_KEY);
  progress = {};
  ensureProgress();
  updateStats();
  buildQueue();
  updateSessionUI();
  nextCard();
});

window.addEventListener('load', init);
