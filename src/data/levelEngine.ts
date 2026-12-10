import {
  PERSIAN_LEXICON,
  PERSIAN_WORD_SET,
  type WordCategory,
  canFormWord,
  normalizePersian,
  splitPersianLetters,
  toPersianDigits,
} from './persianLexicon.ts';

export type DifficultyLabel = 'خیلی ساده' | 'ساده' | 'متوسط' | 'چالش‌برانگیز' | 'استادانه';

export interface LevelDefinition {
  id: number;
  chapterId: number;
  letters: string[];
  answers: string[];
  answerLengths: number[];
  bonusWords: string[];
  difficulty: DifficultyLabel;
  difficultyScore: number;
  rewardCoins: number;
  category: WordCategory;
  source: 'curated' | 'generated' | 'pack';
}

export interface ChapterDefinition {
  id: number;
  title: string;
  subtitle: string;
  category: WordCategory;
  startLevel: number;
  endLevel: number;
  accentColor: string;
}

export interface LevelPackChunk {
  packId: string;
  levels: LevelDefinition[];
}

export const TOTAL_LEVELS = 2500;

export const CHAPTERS: ChapterDefinition[] = [
  {
    id: 1,
    title: 'سرزمین واژه‌ها',
    subtitle: 'آغاز سفر با واژه‌های آشنا و شیرین فارسی',
    category: 'general',
    startLevel: 1,
    endLevel: 100,
    accentColor: '#0FA3B1',
  },
  {
    id: 2,
    title: 'باغ طبیعت',
    subtitle: 'گل‌ها، فصل‌ها، پرندگان و زیبایی‌های ایران',
    category: 'nature',
    startLevel: 101,
    endLevel: 350,
    accentColor: '#16A34A',
  },
  {
    id: 3,
    title: 'شهرهای ایران',
    subtitle: 'سفر به دیارهای کهن و سرزمین‌های پرآوازه',
    category: 'cities',
    startLevel: 351,
    endLevel: 750,
    accentColor: '#0284C7',
  },
  {
    id: 4,
    title: 'گنجینه تاریخ',
    subtitle: 'ادبیات، فرهنگ، هنر و حکمت ایران‌زمین',
    category: 'history',
    startLevel: 751,
    endLevel: 1400,
    accentColor: '#D97706',
  },
  {
    id: 5,
    title: 'دنیای خوراکی‌ها',
    subtitle: 'میوه‌ها، ادویه‌ها و خوراک‌های اصیل ایرانی',
    category: 'food',
    startLevel: 1401,
    endLevel: 2500,
    accentColor: '#E11D48',
  },
];

// Fast 32-bit character presence mask for O(1) dictionary pre-filtering
const PERSIAN_ALPHABET_INDEX = new Map<string, number>();
const CORE_CHARS = Array.from('ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی');
CORE_CHARS.forEach((ch, idx) => PERSIAN_ALPHABET_INDEX.set(ch, idx));

function computeBitmask(normalized: string): number {
  let mask = 0;
  for (const ch of normalized) {
    const bit = PERSIAN_ALPHABET_INDEX.get(ch);
    if (bit !== undefined) {
      mask |= 1 << bit;
    }
  }
  return mask;
}

interface IndexedLexiconWord {
  word: string;
  normalized: string;
  length: number;
  tier: 1 | 2 | 3 | 4 | 5;
  category: WordCategory;
  mask: number;
  counts: Map<string, number>;
}

function buildCharCounts(normalized: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const ch of normalized) {
    m.set(ch, (m.get(ch) ?? 0) + 1);
  }
  return m;
}

const INDEXED_WORDS: IndexedLexiconWord[] = PERSIAN_LEXICON.map((entry) => ({
  ...entry,
  mask: computeBitmask(entry.normalized),
  counts: buildCharCounts(entry.normalized),
}));

function findAllFormableWords(letters: string[]): IndexedLexiconWord[] {
  const normLetters = letters.map((l) => normalizePersian(l)).filter(Boolean);
  let wheelMask = 0;
  const wheelCounts = new Map<string, number>();
  for (const ch of normLetters) {
    const bit = PERSIAN_ALPHABET_INDEX.get(ch);
    if (bit !== undefined) wheelMask |= 1 << bit;
    wheelCounts.set(ch, (wheelCounts.get(ch) ?? 0) + 1);
  }

  const matches: IndexedLexiconWord[] = [];
  for (const entry of INDEXED_WORDS) {
    if (entry.length > normLetters.length) continue;
    if ((entry.mask & ~wheelMask) !== 0) continue;

    let ok = true;
    for (const [ch, needed] of entry.counts.entries()) {
      if ((wheelCounts.get(ch) ?? 0) < needed) {
        ok = false;
        break;
      }
    }
    if (ok) matches.push(entry);
  }
  return matches;
}

// Handcrafted opening levels (Levels 1-80): wholesome 3+ letter everyday Iranian words with generous spacing
interface CuratedSeed {
  letters: string[];
  answers: string[];
  category?: WordCategory;
}

const CURATED_SEEDS: CuratedSeed[] = [
  // Levels 1-15: Gentle 3-4 letter introduction — zero overlap across levels
  { letters: ['س', 'ر', 'د'], answers: ['سرد', 'درس'], category: 'general' },
  { letters: ['ش', 'ی', 'ر'], answers: ['شیر', 'ریش'], category: 'nature' },
  { letters: ['ب', 'ا', 'د', 'آ'], answers: ['باد', 'ادب', 'آباد'], category: 'general' },
  { letters: ['ر', 'و', 'ز', 'م'], answers: ['روز', 'زور', 'موز'], category: 'food' },
  { letters: ['ک', 'ت', 'ا', 'ب'], answers: ['کتاب', 'تاب', 'تاک'], category: 'general' },
  { letters: ['پ', 'ر', 'د', 'ه'], answers: ['پرده', 'پدر', 'دره'], category: 'general' },
  { letters: ['ب', 'ه', 'ا', 'ر'], answers: ['بهار', 'ابر', 'راه', 'بار'], category: 'nature' },
  { letters: ['د', 'ر', 'ی', 'ا'], answers: ['دریا', 'دار', 'یار', 'یاد'], category: 'nature' },
  { letters: ['آ', 'م', 'ا', 'ر'], answers: ['مار', 'رام', 'آرام', 'آمار'], category: 'general' },
  { letters: ['م', 'ا', 'ه', 'ش'], answers: ['ماه', 'شام'], category: 'nature' },
  { letters: ['س', 'ی', 'ب', 'آ'], answers: ['سیب', 'آسیب', 'آبی'], category: 'food' },
  { letters: ['د', 'ا', 'ن', 'ه'], answers: ['دانه', 'نهاد', 'دهن'], category: 'nature' },
  { letters: ['س', 'ف', 'ر', 'ش'], answers: ['سفر', 'فرش', 'شرف'], category: 'general' },
  { letters: ['د', 'ر', 'خ', 'ت'], answers: ['درخت', 'دختر', 'خرد'], category: 'nature' },
  { letters: ['گ', 'ل', 'ا', 'ب', 'س'], answers: ['گلاب', 'لباس', 'سال'], category: 'food' },

  // Levels 16-35: Familiar everyday Persian themes & Iranian cities
  { letters: ['ت', 'ه', 'ر', 'ا', 'ن'], answers: ['تهران', 'نهر', 'تار'], category: 'cities' },
  { letters: ['ب', 'ا', 'ز', 'ا', 'ر'], answers: ['بازار', 'باز', 'راز'], category: 'general' },
  { letters: ['ف', 'ر', 'ه', 'ن', 'گ'], answers: ['فرهنگ', 'رنگ'], category: 'history' },
  { letters: ['پ', 'ا', 'ی', 'ی', 'ز'], answers: ['پاییز', 'پیاز', 'پای'], category: 'nature' },
  { letters: ['س', 'ت', 'ا', 'ر', 'ه'], answers: ['ستاره', 'سرا'], category: 'nature' },
  { letters: ['ک', 'ا', 'ش', 'ا', 'ن'], answers: ['کاشان', 'آشنا', 'نشان', 'شان'], category: 'cities' },
  { letters: ['ش', 'ی', 'ر', 'ا', 'ز'], answers: ['شیراز', 'زیر', 'ریش'], category: 'cities' },
  { letters: ['ج', 'ن', 'گ', 'ل', 'س'], answers: ['جنگل', 'جنگ', 'سنگ'], category: 'nature' },
  { letters: ['ل', 'ب', 'خ', 'ن', 'د'], answers: ['لبخند', 'بلند', 'بند', 'خند'], category: 'general' },
  { letters: ['چ', 'ش', 'م', 'ه', 'ر'], answers: ['چشمه', 'چشم', 'شهر', 'مهر'], category: 'nature' },
  { letters: ['ا', 'ل', 'م', 'ا', 'س'], answers: ['الماس', 'سلام', 'سام'], category: 'general' },
  { letters: ['ت', 'ب', 'ر', 'ی', 'ز'], answers: ['تبریز', 'تیز', 'تیر'], category: 'cities' },
  { letters: ['م', 'ه', 'ت', 'ا', 'ب'], answers: ['مهتاب', 'بام', 'ماه'], category: 'nature' },
  { letters: ['س', 'پ', 'ی', 'د', 'ا'], answers: ['سپید', 'پیدا', 'پاس'], category: 'general' },
  { letters: ['د', 'ا', 'س', 'ت', 'ا', 'ن'], answers: ['داستان', 'داس', 'سند', 'استاد'], category: 'history' },
  { letters: ['پ', 'ن', 'ج', 'ر', 'ه'], answers: ['پنجره', 'پنج', 'رنج'], category: 'general' },
  { letters: ['ا', 'ص', 'ف', 'ه', 'ا', 'ن'], answers: ['اصفهان', 'صفا', 'پهن'], category: 'cities' },
  { letters: ['خ', 'و', 'ر', 'ش', 'ی', 'د'], answers: ['خورشید', 'شور', 'دور'], category: 'nature' },
  { letters: ['ز', 'ر', 'د', 'آ', 'ل', 'و'], answers: ['زردآلو', 'زرد', 'آلو', 'رود'], category: 'food' },
  { letters: ['د', 'و', 'س', 'ت', 'ی'], answers: ['دوستی', 'دوست', 'سوت', 'توی'], category: 'general' },

  // Levels 36-65: Rich 5-7 letter puzzles across nature, cuisine, culture & cities
  { letters: ['د', 'م', 'ا', 'و', 'ن', 'د'], answers: ['دماوند', 'دما', 'دام', 'نمد'], category: 'cities' },
  { letters: ['م', 'ه', 'ر', 'ب', 'ا', 'ن'], answers: ['مهربان', 'بهار', 'نرم', 'ابر'], category: 'general' },
  { letters: ['پ', 'ی', 'ر', 'و', 'ز', 'ی'], answers: ['پیروزی', 'پیر', 'روی', 'زور'], category: 'general' },
  { letters: ['آ', 'س', 'م', 'ا', 'ن'], answers: ['آسمان', 'امان', 'آسان'], category: 'nature' },
  { letters: ['ک', 'ر', 'م', 'ا', 'ن'], answers: ['کرمان', 'کمان', 'کرم'], category: 'cities' },
  { letters: ['پ', 'ر', 'و', 'ا', 'ز'], answers: ['پرواز', 'راز', 'روز'], category: 'general' },
  { letters: ['گ', 'ل', 'د', 'ا', 'ن', 'ه'], answers: ['گلدان', 'لانه', 'دانه'], category: 'general' },
  { letters: ['پ', 'س', 'ت', 'ه', 'ا'], answers: ['پسته', 'پست', 'هست'], category: 'food' },
  { letters: ['ب', 'ا', 'د', 'ا', 'م'], answers: ['بادام', 'باد', 'بام', 'آدم'], category: 'food' },
  { letters: ['آ', 'ز', 'ا', 'د', 'ی'], answers: ['آزادی', 'آزاد', 'یاد'], category: 'general' },
  { letters: ['ف', 'ا', 'ن', 'و', 'س'], answers: ['فانوس', 'افسون'], category: 'general' },
  { letters: ['ش', 'ک', 'و', 'ف', 'ه'], answers: ['شکوفه', 'کفش', 'کوه'], category: 'nature' },
  { letters: ['گ', 'ل', 'س', 'ت', 'ا', 'ن'], answers: ['گلستان', 'تنگ', 'سنگ'], category: 'nature' },
  { letters: ['س', 'ر', 'ب', 'ا', 'ز'], answers: ['سرباز', 'باز', 'سرا'], category: 'history' },
  { letters: ['م', 'ی', 'د', 'ا', 'ن'], answers: ['میدان', 'میان', 'نام'], category: 'cities' },
  { letters: ['آ', 'ف', 'ت', 'ا', 'ب', 'ن'], answers: ['آفتاب', 'بافت', 'تاب', 'ناب'], category: 'nature' },
  { letters: ['پ', 'ر', 'س', 'ت', 'و'], answers: ['پرستو', 'تور', 'پست'], category: 'nature' },
  { letters: ['د', 'ی', 'و', 'ا', 'ر'], answers: ['دیوار', 'دار', 'دیر', 'یار'], category: 'general' },
  { letters: ['ک', 'ا', 'ر', 'و', 'ا', 'ن'], answers: ['کاروان', 'کار', 'وان', 'ران'], category: 'history' },
  { letters: ['ز', 'م', 'س', 'ت', 'ا', 'ن'], answers: ['زمستان', 'زمان', 'سمت'], category: 'nature' },
  { letters: ['ت', 'ا', 'ب', 'س', 'ت', 'ا', 'ن'], answers: ['تابستان', 'بست', 'ناب', 'سنت'], category: 'nature' },
  { letters: ['ک', 'ه', 'ک', 'ش', 'ا', 'ن'], answers: ['کهکشان', 'شانه', 'کاه', 'شاه'], category: 'nature' },
  { letters: ['ر', 'و', 'د', 'خ', 'ا', 'ن', 'ه'], answers: ['رودخانه', 'خانه', 'خدا', 'خوان', 'نور'], category: 'nature' },
  { letters: ['ش', 'ا', 'ه', 'ن', 'ا', 'م', 'ه'], answers: ['شاهنامه', 'نامه', 'ماه', 'شام'], category: 'history' },
  { letters: ['پ', 'ه', 'ل', 'و', 'ا', 'ن'], answers: ['پهلوان', 'نهال', 'هوا', 'لانه'], category: 'history' },
  { letters: ['خ', 'ر', 'ا', 'س', 'ا', 'ن'], answers: ['خراسان', 'خار', 'سرا', 'ران'], category: 'cities' },
  { letters: ['آ', 'ز', 'م', 'ا', 'ی', 'ش'], answers: ['آزمایش', 'یاس', 'میز', 'شما'], category: 'general' },
  { letters: ['ا', 'ی', 'ر', 'ا', 'ن', 'ی'], answers: ['ایرانی', 'ایران', 'یار'], category: 'cities' },
  { letters: ['ه', 'م', 'د', 'ا', 'ن', 'ی'], answers: ['همدان', 'میدان', 'دانه', 'نام'], category: 'cities' },
  { letters: ['آ', 'ر', 'ا', 'م', 'ش'], answers: ['آرامش', 'آرام', 'شام', 'رام', 'مار'], category: 'general' },
];

// External pack registry for manually reviewed JSON level packs
const REGISTERED_PACK_LEVELS = new Map<number, LevelDefinition>();

export function registerLevelPack(pack: LevelPackChunk): number {
  let count = 0;
  if (!pack || !Array.isArray(pack.levels)) return count;
  for (const lvl of pack.levels) {
    if (!Number.isInteger(lvl.id) || lvl.id < 1 || lvl.id > TOTAL_LEVELS) continue;
    if (!Array.isArray(lvl.letters) || lvl.letters.length < 3 || lvl.letters.length > 7) continue;
    if (lvl.letters.some((letter) => splitPersianLetters(letter).length !== 1)) continue;

    const seen = new Set<string>();
    const validAnswers: string[] = [];
    for (const ans of Array.isArray(lvl.answers) ? lvl.answers : []) {
      const norm = normalizePersian(ans);
      if (norm.length < 3 || seen.has(norm) || !PERSIAN_WORD_SET.has(norm) || !canFormWord(ans, lvl.letters)) continue;
      seen.add(norm);
      validAnswers.push(ans);
    }
    if (validAnswers.length < 2) continue;

    const seenBonus = new Set<string>();
    const bonusWords = (Array.isArray(lvl.bonusWords) ? lvl.bonusWords : []).filter((word) => {
      const norm = normalizePersian(word);
      if (norm.length < 2 || seen.has(norm) || seenBonus.has(norm) || !PERSIAN_WORD_SET.has(norm) || !canFormWord(word, lvl.letters)) return false;
      seenBonus.add(norm);
      return true;
    });

    REGISTERED_PACK_LEVELS.set(lvl.id, {
      ...lvl,
      letters: [...lvl.letters],
      answers: validAnswers,
      answerLengths: validAnswers.map((a) => splitPersianLetters(a).length),
      bonusWords,
      rewardCoins: Number.isFinite(lvl.rewardCoins) ? Math.max(0, Math.min(300, Math.floor(lvl.rewardCoins))) : 0,
      source: 'pack',
    });
    count += 1;
  }
  return count;
}

export function getChapterForLevel(levelId: number): ChapterDefinition {
  const found = CHAPTERS.find((c) => levelId >= c.startLevel && levelId <= c.endLevel);
  return found ?? CHAPTERS[CHAPTERS.length - 1];
}

function getDifficultyForLevel(levelId: number): DifficultyLabel {
  if (levelId <= 40) return 'خیلی ساده';
  if (levelId <= 200) return 'ساده';
  if (levelId <= 700) return 'متوسط';
  if (levelId <= 1500) return 'چالش‌برانگیز';
  return 'استادانه';
}

function computeRewardCoins(levelId: number, answerCount: number): number {
  const base = 35 + Math.min(50, Math.floor(answerCount * 8));
  const milestoneBonus = levelId % 10 === 0 ? 60 : 0;
  return base + milestoneBonus;
}

// Deterministic seeded PRNG (Mulberry32) so level generation & shuffles are repeatable
function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  const rand = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface CandidatePuzzle {
  letters: string[];
  signature: string;
  matches: IndexedLexiconWord[];
  threePlusMatches: IndexedLexiconWord[];
  score: number;
  category: WordCategory;
}

let CACHED_LEVEL_TABLE: LevelDefinition[] | null = null;

function buildVerifiedLevelTable(): LevelDefinition[] {
  if (CACHED_LEVEL_TABLE) return CACHED_LEVEL_TABLE;

  const levels: LevelDefinition[] = [];
  const usedSignatures = new Map<string, number>();
  const wordLastUsedAtLevel = new Map<string, number>();
  const wordUseCount = new Map<string, number>();
  const usedAnswerSets = new Set<string>();

  const recordAnswers = (levelId: number, norms: string[]) => {
    for (const norm of norms) {
      wordLastUsedAtLevel.set(norm, levelId);
      wordUseCount.set(norm, (wordUseCount.get(norm) ?? 0) + 1);
    }
    const answerSetKey = [...norms].sort().join('|');
    usedAnswerSets.add(answerSetKey);
  };

  // 1. Build curated levels 1..CURATED_SEEDS.length (strictly 3+ letter everyday answers)
  CURATED_SEEDS.forEach((seed, idx) => {
    const levelId = idx + 1;
    const chapter = getChapterForLevel(levelId);
    const allMatches = findAllFormableWords(seed.letters);
    const matchByNorm = new Map(allMatches.map((m) => [m.normalized, m]));

    const validAnswers: string[] = [];
    const seenAns = new Set<string>();
    for (const ans of seed.answers) {
      const norm = normalizePersian(ans);
      const entry = matchByNorm.get(norm);
      if (entry && entry.length >= 3 && !seenAns.has(norm)) {
        seenAns.add(norm);
        validAnswers.push(entry.word);
      }
    }

    // Pad with non-recent 3+ letter words from the same wheel if needed
    if (validAnswers.length < 2) {
      const candidates = allMatches
        .filter((m) => m.length >= 3 && !seenAns.has(m.normalized))
        .sort((a, b) => {
          const useA = wordUseCount.get(a.normalized) ?? 0;
          const useB = wordUseCount.get(b.normalized) ?? 0;
          return useA - useB || a.length - b.length;
        });
      for (const m of candidates) {
        seenAns.add(m.normalized);
        validAnswers.push(m.word);
        if (validAnswers.length >= 3) break;
      }
    }

    validAnswers.sort((a, b) => splitPersianLetters(a).length - splitPersianLetters(b).length);
    const bonusWords = allMatches
      .filter((m) => !seenAns.has(m.normalized))
      .map((m) => m.word);

    const sig = [...seed.letters].map(normalizePersian).sort().join('');
    usedSignatures.set(sig, (usedSignatures.get(sig) ?? 0) + 1);
    recordAnswers(levelId, validAnswers.map(normalizePersian));

    levels.push({
      id: levelId,
      chapterId: chapter.id,
      letters: deterministicShuffle(seed.letters, levelId * 977 + 13),
      answers: validAnswers,
      answerLengths: validAnswers.map((a) => splitPersianLetters(a).length),
      bonusWords,
      difficulty: getDifficultyForLevel(levelId),
      difficultyScore: levelId,
      rewardCoins: computeRewardCoins(levelId, validAnswers.length),
      category: seed.category ?? chapter.category,
      source: 'curated',
    });
  });

  // 2. Build large pool of verified Persian word-combination puzzles (all with >= 3 three-plus-letter matches)
  const EXTRA_LETTERS = ['ا', 'ر', 'ن', 'م', 'س', 'د', 'ی', 'و', 'ت', 'ب', 'ک', 'ل', 'ه', 'ش', 'پ', 'ز', 'گ', 'خ', 'ج', 'چ'];
  const candidateMap = new Map<string, CandidatePuzzle>();

  const registerCandidate = (rawLetters: string[], preferredCat: WordCategory) => {
    const cleanLetters = rawLetters.map((c) => (c === 'آ' ? 'ا' : c));
    if (cleanLetters.length < 4 || cleanLetters.length > 7) return;
    const sig = [...cleanLetters].map(normalizePersian).sort().join('');
    if (candidateMap.has(sig)) return;

    const matches = findAllFormableWords(cleanLetters);
    const threePlus = matches.filter((m) => m.length >= 3);
    if (threePlus.length < 3) return;

    const avgLen = threePlus.reduce((acc, m) => acc + m.length, 0) / threePlus.length;
    const avgTier = threePlus.reduce((acc, m) => acc + m.tier, 0) / threePlus.length;
    const score =
      cleanLetters.length * 100 +
      Math.round(avgLen * 25) +
      Math.round(avgTier * 30) +
      Math.min(40, threePlus.length * 3);

    candidateMap.set(sig, {
      letters: cleanLetters,
      signature: sig,
      matches,
      threePlusMatches: threePlus,
      score,
      category: preferredCat,
    });
  };

  // Pass A: Direct 4-7 letter words + single-letter extensions across all categories
  for (const base of INDEXED_WORDS) {
    if (base.length < 3 || base.length > 6) continue;
    const baseChars = splitPersianLetters(base.word);
    if (base.length >= 4) {
      registerCandidate(baseChars, base.category);
    }
    for (let i = 0; i < EXTRA_LETTERS.length; i++) {
      if (candidateMap.size >= 4000) break;
      const ext = EXTRA_LETTERS[i];
      if (baseChars.length + 1 <= 7) {
        registerCandidate([...baseChars, ext], base.category);
      }
    }
    if (candidateMap.size >= 4000) break;
  }

  // Pass B: Additional two-letter extensions if pool needs padding
  if (candidateMap.size < 3400) {
    for (const base of INDEXED_WORDS) {
      if (base.length < 3 || base.length > 5) continue;
      const baseChars = splitPersianLetters(base.word);
      for (let i = 0; i < EXTRA_LETTERS.length; i += 2) {
        for (let j = i + 1; j < EXTRA_LETTERS.length; j += 3) {
          if (candidateMap.size >= 4000) break;
          if (baseChars.length + 2 <= 7) {
            registerCandidate([...baseChars, EXTRA_LETTERS[i], EXTRA_LETTERS[j]], base.category);
          }
        }
        if (candidateMap.size >= 4000) break;
      }
      if (candidateMap.size >= 4000) break;
    }
  }

  const sortedCandidates = Array.from(candidateMap.values()).sort((a, b) => a.score - b.score);
  const higherTierCandidates = sortedCandidates.filter((c) => c.letters.length >= 5);

  const COOLDOWN_WINDOW = 20;

  // Fill remaining levels (CURATED_SEEDS.length + 1 .. TOTAL_LEVELS) with fast anti-repeat scoring
  const generatedStartId = CURATED_SEEDS.length + 1;
  while (levels.length < TOTAL_LEVELS && sortedCandidates.length > 0) {
    const levelId = levels.length + 1;
    const chapter = getChapterForLevel(levelId);

    const progressRatio = (levelId - generatedStartId) / Math.max(1, TOTAL_LEVELS - generatedStartId);
    const pool =
      levelId >= 1000 && higherTierCandidates.length > 0
        ? higherTierCandidates
        : sortedCandidates;
    const bandIdx = Math.min(pool.length - 1, Math.floor(progressRatio * pool.length));

    const minCount = levelId <= 90 ? 3 : levelId <= 250 ? 4 : levelId <= 900 ? 5 : 6;
    const maxCount = levelId <= 90 ? 4 : levelId <= 250 ? 5 : levelId <= 900 ? 6 : 7;

    let bestCandidate: CandidatePuzzle = pool[bandIdx];
    let bestAnswers: IndexedLexiconWord[] = [];
    let bestPenalty = Infinity;

    const scanLimit = Math.min(pool.length, 140);
    for (let offset = 0; offset < scanLimit; offset++) {
      // Spread out from bandIdx so higher-level ends don't stall on the same small tail
      const idx = (bandIdx + offset * 7) % pool.length;
      const cand = pool[idx];
      const sigUses = usedSignatures.get(cand.signature) ?? 0;

      // Fast O(n) partitioning: fresh unused words -> cooled-down words -> recent words (never gap<=1 if avoidable)
      const fresh: IndexedLexiconWord[] = [];
      const cooled: IndexedLexiconWord[] = [];
      const recent: IndexedLexiconWord[] = [];
      const adj: IndexedLexiconWord[] = [];

      for (const w of cand.threePlusMatches) {
        const last = wordLastUsedAtLevel.get(w.normalized) ?? -9999;
        const gap = levelId - last;
        if (gap <= 2) {
          adj.push(w);
        } else if (gap <= COOLDOWN_WINDOW) {
          recent.push(w);
        } else if ((wordUseCount.get(w.normalized) ?? 0) === 0) {
          fresh.push(w);
        } else {
          cooled.push(w);
        }
      }

      const targetCount = Math.min(
        cand.threePlusMatches.length,
        Math.max(minCount, Math.min(maxCount, cand.threePlusMatches.length))
      );

      // Prefer candidates that don't have to dip into adj or recent
      const picked = [...fresh, ...cooled, ...recent, ...adj].slice(0, targetCount);
      const answerSetKey = picked
        .map((p) => p.normalized)
        .sort()
        .join('|');

      let penalty = sigUses * 90 + (usedAnswerSets.has(answerSetKey) ? 20000 : 0);
      if (cand.category === chapter.category) penalty -= 15;

      for (const w of picked) {
        const last = wordLastUsedAtLevel.get(w.normalized) ?? -9999;
        const gap = levelId - last;
        if (gap <= 1) penalty += 500000;
        else if (gap <= 5) penalty += 2500;
        else if (gap <= COOLDOWN_WINDOW) penalty += (COOLDOWN_WINDOW - gap) * 40;
        penalty += (wordUseCount.get(w.normalized) ?? 0) * 14;
      }

      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestCandidate = cand;
        bestAnswers = picked;
        if (penalty <= 10) break;
      }
    }

    if (bestAnswers.length === 0) {
      const targetCount = Math.min(bestCandidate.threePlusMatches.length, minCount);
      bestAnswers = bestCandidate.threePlusMatches.slice(0, targetCount);
    }

    bestAnswers.sort((a, b) => a.length - b.length || a.word.localeCompare(b.word, 'fa'));

    usedSignatures.set(
      bestCandidate.signature,
      (usedSignatures.get(bestCandidate.signature) ?? 0) + 1
    );
    recordAnswers(
      levelId,
      bestAnswers.map((a) => a.normalized)
    );

    const answerNorms = new Set(bestAnswers.map((a) => a.normalized));
    const bonusWords = bestCandidate.matches
      .filter((m) => !answerNorms.has(m.normalized))
      .map((m) => m.word);

    levels.push({
      id: levelId,
      chapterId: chapter.id,
      letters: deterministicShuffle(bestCandidate.letters, levelId * 2111 + 7),
      answers: bestAnswers.map((a) => a.word),
      answerLengths: bestAnswers.map((a) => splitPersianLetters(a.word).length),
      bonusWords,
      difficulty: getDifficultyForLevel(levelId),
      difficultyScore: bestCandidate.score,
      rewardCoins: computeRewardCoins(levelId, bestAnswers.length),
      category: bestCandidate.category,
      source: 'generated',
    });
  }

  CACHED_LEVEL_TABLE = levels;
  return levels;
}

export function getLevel(levelId: number): LevelDefinition {
  const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(levelId)));
  const packOverride = REGISTERED_PACK_LEVELS.get(clamped);
  if (packOverride) return packOverride;

  const table = buildVerifiedLevelTable();
  return table[clamped - 1];
}

export function getLevelsRange(startId: number, count: number): LevelDefinition[] {
  const result: LevelDefinition[] = [];
  const end = Math.min(TOTAL_LEVELS, startId + count - 1);
  for (let id = Math.max(1, startId); id <= end; id++) {
    result.push(getLevel(id));
  }
  return result;
}

export function getDailyChallengeLevel(dateKey: string): LevelDefinition {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = 120 + (Math.abs(hash) % 900);
  const base = getLevel(index);
  return {
    ...base,
    id: 9000 + (Math.abs(hash) % 999),
    rewardCoins: 65,
  };
}

export type WordCheckOutcome =
  | { status: 'answer'; matchedWord: string; answerIndex: number }
  | { status: 'already_found'; matchedWord: string }
  | { status: 'bonus'; matchedWord: string }
  | { status: 'already_bonus'; matchedWord: string }
  | { status: 'invalid' };

/**
 * Validates a swiped Persian word against the level's required answers and valid Persian lexicon.
 */
export function evaluateSwipedWord(
  level: LevelDefinition,
  rawWord: string,
  foundAnswers: string[],
  foundBonusWords: string[]
): WordCheckOutcome {
  const norm = normalizePersian(rawWord);
  if (norm.length < 2) return { status: 'invalid' };
  if (!canFormWord(norm, level.letters)) return { status: 'invalid' };

  const answerIndex = level.answers.findIndex((a) => normalizePersian(a) === norm);
  if (answerIndex !== -1) {
    const matchedWord = level.answers[answerIndex];
    const already = foundAnswers.some((f) => normalizePersian(f) === norm);
    if (already) {
      return { status: 'already_found', matchedWord };
    }
    return { status: 'answer', matchedWord, answerIndex };
  }

  const isBonus =
    level.bonusWords.some((b) => normalizePersian(b) === norm) || PERSIAN_WORD_SET.has(norm);
  if (isBonus) {
    const alreadyBonus = foundBonusWords.some((b) => normalizePersian(b) === norm);
    const displayBonus =
      level.bonusWords.find((b) => normalizePersian(b) === norm) ?? rawWord;
    if (alreadyBonus) {
      return { status: 'already_bonus', matchedWord: displayBonus };
    }
    return { status: 'bonus', matchedWord: displayBonus };
  }

  return { status: 'invalid' };
}

export function formatLevelTitle(levelId: number): string {
  return `مرحله ${toPersianDigits(levelId)}`;
}
