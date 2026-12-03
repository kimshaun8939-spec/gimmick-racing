import ko from './i18n/ko.js';
import en from './i18n/en.js';

const STORAGE_KEY = 'gimmick.lang';
const dictionaries = { ko, en };
const locales = { ko: 'ko-KR', en: 'en-US' };

function preferredLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (Object.hasOwn(dictionaries, saved)) return saved;
  } catch {}
  // 기본은 한국어 (2026-12-02, 사용자 요청). 영어는 설정에서 직접 고를 때만
  return 'ko';
}

// 예전에는 브라우저 언어가 한국어가 아니면 처음에 영어로 정해 저장했음 → 직접 고른 표시가 없으면 한 번 한국어로 되돌림
try {
  if (localStorage.getItem(STORAGE_KEY) === 'en' && localStorage.getItem('gimmick.langPicked') !== '1') localStorage.setItem(STORAGE_KEY, 'ko');
} catch {}
let current = preferredLanguage();

function applyDocumentLanguage() {
  if (typeof document !== 'undefined') document.documentElement.lang = current;
}

applyDocumentLanguage();

export function getLanguage() {
  return current;
}

export function setLanguage(language) {
  if (!Object.hasOwn(dictionaries, language) || language === current) return false;
  current = language;
  try { localStorage.setItem(STORAGE_KEY, language); localStorage.setItem('gimmick.langPicked', '1'); } catch {}
  applyDocumentLanguage();
  globalThis.window?.dispatchEvent(new CustomEvent('gimmick:language', { detail: { language } }));
  return true;
}

export function t(key, vars) {
  const dictionary = dictionaries[current];
  const singular = key + "_one";
  const message = current === "en" && vars?.n === 1 && Object.hasOwn(dictionary, singular)
    ? dictionary[singular]
    : Object.hasOwn(dictionary, key) ? dictionary[key] : Object.hasOwn(ko, key) ? ko[key] : key;
  if (!vars) return message;
  return message.replace(/\{([a-zA-Z]\w*)\}/g, (match, name) =>
    Object.hasOwn(vars, name) ? String(vars[name] ?? '') : match);
}

export function localized(entry) {
  if (!entry || current === 'ko' || !entry.en) return entry;
  return { ...entry, ...entry.en };
}

// Car names sent to online peers and held in the car configuration stay canonical.
const carNames = new Map();
const originalCarNames = new Map();
export function registerCarNames(cars) {
  for (const car of cars || []) {
    if (car.en?.name) {
      carNames.set(car.name, car.en.name);
      originalCarNames.set(car.en.name, car.name);
    }
  }
}

export function displayCarName(name) {
  return current === 'en' ? carNames.get(name) ?? name : name;
}

export function canonicalCarName(name) {
  return originalCarNames.get(name) ?? name;
}

const mapNames = new Map();
export function registerMapNames(maps) {
  for (const map of maps) {
    if (map.en?.title) mapNames.set(map.id, map.en.title);
  }
}

// Ledger entries from older saves contain display labels and track IDs.
let sourceLabels;
export function displayRewardReason(reason) {
  if (current === 'ko' || !reason) return reason;
  const legacy = /^재화 개편: 피트 코인 (.*) → 0$/.exec(reason);
  if (legacy) return t('wallet_legacy_conversion', { count: legacy[1] });
  if (!sourceLabels) {
    sourceLabels = new Map(Object.entries(ko).filter(([, value]) => !value.includes('{')).map(([key, value]) => [value, key]));
  }
  return reason.split(' · ').map(label => {
    const rank = /^(\d+)위$/.exec(label);
    if (rank) return '#' + rank[1];
    const level = /^레벨 업 (Lv[. ].*)$/.exec(label);
    if (level) return t('level_up') + ' ' + level[1];
    const key = sourceLabels.get(label);
    return mapNames.get(label) ?? carNames.get(label) ?? (key ? t(key) : label);
  }).join(' · ');
}

// These fixed labels are displayed by the HUD or loader and supplied by main.js.
const displayKeys = new Map([
  'loading_stage_home', 'loading_stage_content', 'loading_stage_road',
  'loading_stage_scenery', 'loading_stage_grid', 'loading_stage_finish',
  'intro_skip', 'intro_first_transform', 'intro_first_glacier', 'stock',
  'easy', 'normal', 'hard', 'master', 'race_vs_ai', 'power_up_race_2',
].map(key => [ko[key], key]));
displayKeys.set('중간', 'normal');

export function displayMessage(message) {
  if (current === 'ko') return message;
  const key = displayKeys.get(message);
  return key ? t(key) : message;
}

const englishOrdinals = new Intl.PluralRules("en", { type: "ordinal" });
const ordinalSuffix = { one: "st", two: "nd", few: "rd", other: "th" };

export function formatPosition(position) {
  if (current === "ko") return t("qualifying_position", { v0: position });
  return position + ordinalSuffix[englishOrdinals.select(position)];
}

export function formatGridSubtitle(subtitle) {
  if (current === 'ko') return subtitle;
  const championship = /^🏆 챔피언십 (\d+\/\d+) 경기 · 봇 (.*)$/.exec(subtitle);
  if (championship) return t('intro_championship', {
    round: championship[1], level: displayMessage(championship[2]),
  });
  const race = /^(.*) · (\d+)대 · (.*) · (\d+)바퀴$/.exec(subtitle);
  if (!race) return subtitle;
  return t('intro_race', {
    mode: displayMessage(race[1]),
    cars: t(race[2] === "1" ? "intro_race_car" : "intro_race_cars", { n: Number(race[2]) }),
    level: displayMessage(race[3]),
    laps: t(race[4] === "1" ? "intro_race_lap" : "intro_race_laps", { n: Number(race[4]) }),
  });
}

const numberFormatters = new Map();
export function formatNumber(value, options) {
  const locale = locales[current];
  const key = locale + JSON.stringify(options);
  if (!numberFormatters.has(key)) numberFormatters.set(key, new Intl.NumberFormat(locale, options));
  return numberFormatters.get(key).format(value);
}

// Race times use minutes, seconds and three decimal places in both languages.
export function formatTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '--:--.---';
  const milliseconds = Math.round(seconds * 1000);
  const minutes = Math.floor(milliseconds / 60000);
  const remainder = milliseconds % 60000;
  const wholeSeconds = String(Math.floor(remainder / 1000)).padStart(2, '0');
  return `${minutes}:${wholeSeconds}.${String(remainder % 1000).padStart(3, '0')}`;
}

export function translateDocument(root = document) {
  for (const element of root.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of root.querySelectorAll('[data-i18n-title]')) {
    element.title = t(element.dataset.i18nTitle);
  }
}
