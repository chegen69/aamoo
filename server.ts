import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import {
  TOTAL_LEVELS,
  getDailyChallengeLevel,
  getLevel,
} from './src/data/levelEngine.ts';
import {
  PERSIAN_WORD_SET,
  canFormWord,
  normalizePersian,
  splitPersianLetters,
} from './src/data/persianLexicon.ts';

dotenv.config();

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Safe server-side persistence directory confined strictly within workspace
const DATA_DIR = path.resolve(process.cwd(), '.data');
const LEDGER_FILE = path.resolve(DATA_DIR, 'player-ledger.json');
const SIGNING_KEY_FILE = path.resolve(DATA_DIR, '.signing-key');
if (!LEDGER_FILE.startsWith(DATA_DIR + path.sep) || !SIGNING_KEY_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid ledger file path');
}

function loadOrCreateSigningKey(): Buffer {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(SIGNING_KEY_FILE)) {
      const hex = fs.readFileSync(SIGNING_KEY_FILE, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        return Buffer.from(hex, 'hex');
      }
    }
    const generated = crypto.randomBytes(32);
    fs.writeFileSync(SIGNING_KEY_FILE, generated.toString('hex'), { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32);
  }
}

// Persistent local 256-bit runtime HMAC key (zero external env secrets required)
const SESSION_SIGNING_KEY: Buffer = loadOrCreateSigningKey();

interface CompletedLevelReceipt {
  nonce: string;
  levelId: number;
  earnedCoins: number;
  stars: number;
}

interface PlayerRecord {
  playerId: string;
  playerName: string;
  coins: number;
  unlockedLevel: number;
  levelStars: Record<string, number>;
  totalWordsFound: number;
  totalBonusFound: number;
  dailyChallengesCompleted: string[];
  weeklyDay: number; // 0..7
  lastWeeklyClaimDate: string;
  adsClaimedToday: { date: string; count: number };
  usedNonces: string[];
  completedLevelReceipts?: CompletedLevelReceipt[];
  usedPurchaseTokens: string[];
  activeLevelStart: { levelId: number; startedAt: number; claimedBonus: string[] } | null;
  createdAt: number;
  updatedAt: number;
}

const PLAYERS = new Map<string, PlayerRecord>();

function loadLedgerFromDisk(): void {
  try {
    if (!fs.existsSync(LEDGER_FILE)) return;
    const raw = fs.readFileSync(LEDGER_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, PlayerRecord>;
    for (const [id, rec] of Object.entries(parsed)) {
      if (rec && typeof rec.playerId === 'string' && typeof rec.coins === 'number') {
        PLAYERS.set(id, rec);
      }
    }
  } catch {
    // Ignore corrupted ledger file on boot and start clean
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSaveLedger(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const obj: Record<string, PlayerRecord> = {};
      for (const [id, rec] of PLAYERS.entries()) {
        obj[id] = {
          ...rec,
          // Keep bounded nonce/token/receipt lists
          usedNonces: rec.usedNonces.slice(-60),
          completedLevelReceipts: (rec.completedLevelReceipts ?? []).slice(-30),
          usedPurchaseTokens: rec.usedPurchaseTokens.slice(-100),
        };
      }
      const tmp = path.resolve(DATA_DIR, 'player-ledger.tmp.json');
      if (!tmp.startsWith(DATA_DIR + path.sep)) return;
      fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
      fs.renameSync(tmp, LEDGER_FILE);
    } catch {
      // Non-fatal persistence error
    }
  }, 250);
}

loadLedgerFromDisk();

function signPayload(payload: string): string {
  return crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
}

function verifySignedToken(token: string): { valid: boolean; payload: string | null } {
  const dot = token.indexOf('.');
  if (dot <= 0) return { valid: false, payload: null };
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = signPayload(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, payload: null };
  }
  return { valid: true, payload: Buffer.from(body, 'base64url').toString('utf8') };
}

function createSignedToken(data: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  return `${encoded}.${signPayload(encoded)}`;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function createDefaultPlayer(playerId: string): PlayerRecord {
  const now = Date.now();
  return {
    playerId,
    playerName: 'ماجراجو',
    coins: 120,
    unlockedLevel: 1,
    levelStars: {},
    totalWordsFound: 0,
    totalBonusFound: 0,
    dailyChallengesCompleted: [],
    weeklyDay: 0,
    lastWeeklyClaimDate: '',
    adsClaimedToday: { date: '', count: 0 },
    usedNonces: [],
    completedLevelReceipts: [],
    usedPurchaseTokens: [],
    activeLevelStart: null,
    createdAt: now,
    updatedAt: now,
  };
}

function buildPublicSnapshot(rec: PlayerRecord) {
  const statePayload = {
    playerName: rec.playerName,
    coins: rec.coins,
    unlockedLevel: rec.unlockedLevel,
    levelStars: rec.levelStars,
    totalWordsFound: rec.totalWordsFound,
    totalBonusFound: rec.totalBonusFound,
    dailyChallengesCompleted: rec.dailyChallengesCompleted,
    weeklyDay: rec.weeklyDay,
    lastWeeklyClaimDate: rec.lastWeeklyClaimDate,
    adsRemainingToday: Math.max(
      0,
      10 - (rec.adsClaimedToday.date === getUtcDateKey() ? rec.adsClaimedToday.count : 0)
    ),
    serverTimestamp: Date.now(),
  };
  const integrityToken = createSignedToken({
    pid: rec.playerId,
    c: rec.coins,
    u: rec.unlockedLevel,
    ts: statePayload.serverTimestamp,
  });
  return { ...statePayload, integrityToken };
}

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

const HINT_COSTS: Record<'letter' | 'word' | 'shuffle', number> = {
  letter: 10,
  shuffle: 15,
  word: 30,
};

const STORE_CATALOG: Record<string, { coins: number; priceToman: number }> = {
  pack_small: { coins: 250, priceToman: 19000 },
  pack_medium: { coins: 750, priceToman: 39000 },
  pack_large: { coins: 2000, priceToman: 69000 },
};

const WEEKLY_REWARDS = [30, 45, 60, 80, 100, 130, 250];

function authenticateRequest(req: Request): PlayerRecord | null {
  const cookies = parseCookies(req);
  const authHeader = req.headers.authorization;
  const bearer =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

  const token = bearer || cookies.aamoza_sid || '';
  if (!token) return null;

  const verified = verifySignedToken(token);
  if (!verified.valid || !verified.payload) return null;

  try {
    const parsed = JSON.parse(verified.payload) as { pid?: string };
    if (!parsed.pid) return null;
    let rec = PLAYERS.get(parsed.pid);
    if (!rec) {
      rec = createDefaultPlayer(parsed.pid);
      PLAYERS.set(parsed.pid, rec);
    }
    return rec;
  } catch {
    return null;
  }
}

function verifyMutationHeader(req: Request, res: Response, next: NextFunction): void {
  if (req.headers['x-requested-with'] !== 'AamozaClient') {
    res.status(403).json({ error: 'درخواست نامعتبر است.' });
    return;
  }
  const origin = req.headers.origin;
  const rawForwarded = req.headers['x-forwarded-host'];
  const forwardedHost = Array.isArray(rawForwarded)
    ? rawForwarded[0]
    : typeof rawForwarded === 'string'
    ? rawForwarded.split(',')[0].trim()
    : '';
  const rawHost = forwardedHost || req.headers.host || '';
  if (origin && rawHost) {
    try {
      const originHost = new URL(origin).host;
      const isCloudProxy =
        originHost.endsWith('.run.app') ||
        originHost.startsWith('localhost') ||
        originHost.startsWith('127.0.0.1');
      if (originHost !== rawHost && !isCloudProxy) {
        res.status(403).json({ error: 'مبدأ درخواست مجاز نیست.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'مبدأ نامعتبر.' });
      return;
    }
  }
  next();
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `aamoza_sid=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 90}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, levels: TOTAL_LEVELS });
  });

  // Session bootstrap & anti-tamper state hydration
  app.post('/api/session/init', verifyMutationHeader, (req, res) => {
    let player = authenticateRequest(req);
    let sessionToken = '';

    if (!player) {
      const newPid = `p_${crypto.randomBytes(16).toString('hex')}`;
      player = createDefaultPlayer(newPid);
      PLAYERS.set(newPid, player);
      sessionToken = createSignedToken({ pid: newPid, iat: Date.now() });
      setSessionCookie(req, res, sessionToken);
      scheduleSaveLedger();
    } else {
      sessionToken = createSignedToken({ pid: player.playerId, iat: Date.now() });
      setSessionCookie(req, res, sessionToken);
    }

    res.json({
      sessionToken,
      snapshot: buildPublicSnapshot(player),
    });
  });

  // Update player display name
  app.post('/api/profile/name', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const cleaned = rawName.replace(/[<>/"'`]/g, '').slice(0, 24);
    if (cleaned.length < 2) {
      res.status(400).json({ error: 'نام باید حداقل ۲ حرف باشد.' });
      return;
    }
    player.playerName = cleaned;
    player.updatedAt = Date.now();
    scheduleSaveLedger();
    res.json({ snapshot: buildPublicSnapshot(player) });
  });

  // Start level session on server (anti-speedhack + nonce issuance)
  app.post('/api/level/start', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }
    const levelId = Number(req.body?.levelId);
    const isDaily = Boolean(req.body?.isDaily);
    if (!Number.isInteger(levelId) || levelId < 1) {
      res.status(400).json({ error: 'شماره مرحله نامعتبر است.' });
      return;
    }
    if (!isDaily && levelId > player.unlockedLevel) {
      res.status(403).json({ error: 'این مرحله هنوز باز نشده است.' });
      return;
    }
    player.activeLevelStart = {
      levelId,
      startedAt: Date.now(),
      claimedBonus: [],
    };
    const nonce = crypto.randomBytes(12).toString('hex');
    res.json({ levelNonce: nonce });
  });

  // Real-time bonus word verification & coin grant
  app.post('/api/bonus/reward', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }
    const levelId = Number(req.body?.levelId);
    const isDaily = Boolean(req.body?.isDaily);
    const word = typeof req.body?.word === 'string' ? req.body.word : '';
    const dailyDate = typeof req.body?.dailyDate === 'string' ? req.body.dailyDate : getUtcDateKey();

    if (!Number.isInteger(levelId) || levelId < 1 || !word) {
      res.status(400).json({ error: 'داده نامعتبر است.' });
      return;
    }
    if (!isDaily && levelId > player.unlockedLevel) {
      res.status(403).json({ error: 'دسترسی غیرمجاز به مرحله.' });
      return;
    }

    const level = isDaily ? getDailyChallengeLevel(dailyDate) : getLevel(levelId);
    const norm = normalizePersian(word);
    const isRequired = level.answers.some((a) => normalizePersian(a) === norm);
    if (isRequired || !PERSIAN_WORD_SET.has(norm) || !canFormWord(norm, level.letters)) {
      res.status(400).json({ error: 'کلمه اضافی معتبر نیست.' });
      return;
    }

    if (!player.activeLevelStart || player.activeLevelStart.levelId !== level.id) {
      player.activeLevelStart = { levelId: level.id, startedAt: Date.now(), claimedBonus: [] };
    }
    if (player.activeLevelStart.claimedBonus.includes(norm)) {
      res.json({ awarded: 0, snapshot: buildPublicSnapshot(player) });
      return;
    }
    if (player.activeLevelStart.claimedBonus.length >= 15) {
      res.json({ awarded: 0, snapshot: buildPublicSnapshot(player) });
      return;
    }

    player.activeLevelStart.claimedBonus.push(norm);
    player.coins += 3;
    player.totalBonusFound += 1;
    player.updatedAt = Date.now();
    scheduleSaveLedger();

    res.json({ awarded: 3, snapshot: buildPublicSnapshot(player) });
  });

  // Authoritative level completion verification
  app.post('/api/level/complete', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }

    const levelId = Number(req.body?.levelId);
    const isDaily = Boolean(req.body?.isDaily);
    const dailyDate = typeof req.body?.dailyDate === 'string' ? req.body.dailyDate : getUtcDateKey();
    const submittedAnswers = Array.isArray(req.body?.foundAnswers) ? req.body.foundAnswers : [];
    const nonce = typeof req.body?.nonce === 'string' ? req.body.nonce : '';
    const hintsUsed = Math.max(0, Number(req.body?.hintsUsed) || 0);

    if (!Number.isInteger(levelId) || levelId < 1 || !nonce) {
      res.status(400).json({ error: 'درخواست تکمیل مرحله ناقص است.' });
      return;
    }

    // Idempotent handling: if this exact nonce already completed this level, return cached receipt without double-awarding coins
    const existingReceipt = (player.completedLevelReceipts ?? []).find(
      (r) => r.nonce === nonce && r.levelId === levelId
    );
    if (existingReceipt) {
      res.json({
        earnedCoins: existingReceipt.earnedCoins,
        stars: existingReceipt.stars,
        snapshot: buildPublicSnapshot(player),
      });
      return;
    }

    if (player.usedNonces.includes(nonce)) {
      res.status(409).json({ error: 'درخواست تکراری شناسایی شد.' });
      return;
    }

    if (!isDaily && levelId > player.unlockedLevel) {
      res.status(403).json({ error: 'امکان ثبت مرحله قفل‌شده وجود ندارد.' });
      return;
    }

    // Check realistic solve time against server start timestamp (prevents 0ms automated bots)
    if (player.activeLevelStart && player.activeLevelStart.levelId === levelId) {
      const serverElapsed = Date.now() - player.activeLevelStart.startedAt;
      if (serverElapsed < 250) {
        res.status(429).json({ error: 'سرعت غیرطبیعی شناسایی شد.' });
        return;
      }
    }

    const level = isDaily ? getDailyChallengeLevel(dailyDate) : getLevel(levelId);
    const submittedNormSet = new Set(
      (submittedAnswers as unknown[])
        .filter((x: unknown): x is string => typeof x === 'string')
        .map((w: string) => normalizePersian(w))
    );

    const allMatched = level.answers.every((ans) => submittedNormSet.has(normalizePersian(ans)));
    if (!allMatched) {
      res.status(400).json({ error: 'تمام واژه‌های مرحله هنوز پیدا نشده‌اند.' });
      return;
    }

    player.usedNonces.push(nonce);

    let earnedCoins = 0;
    const stars = hintsUsed === 0 ? 3 : hintsUsed === 1 ? 2 : 1;

    if (isDaily) {
      if (!player.dailyChallengesCompleted.includes(dailyDate)) {
        player.dailyChallengesCompleted.push(dailyDate);
        earnedCoins = level.rewardCoins;
      } else {
        earnedCoins = 10;
      }
    } else {
      const key = String(levelId);
      const prevStars = player.levelStars[key] ?? 0;
      const isFirstClear = prevStars === 0;
      player.levelStars[key] = Math.max(prevStars, stars);
      if (levelId === player.unlockedLevel && player.unlockedLevel < TOTAL_LEVELS) {
        player.unlockedLevel += 1;
      }
      earnedCoins = isFirstClear ? level.rewardCoins : 10;
    }

    player.coins += earnedCoins;
    player.totalWordsFound += level.answers.length;
    if (!player.completedLevelReceipts) player.completedLevelReceipts = [];
    player.completedLevelReceipts.push({ nonce, levelId, earnedCoins, stars });
    player.activeLevelStart = null;
    player.updatedAt = Date.now();
    scheduleSaveLedger();

    res.json({
      earnedCoins,
      stars,
      snapshot: buildPublicSnapshot(player),
    });
  });

  // Authoritative hint purchase & reveal
  app.post('/api/hint/use', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }

    const hintType = req.body?.hintType as 'letter' | 'word' | 'shuffle';
    const levelId = Number(req.body?.levelId);
    const isDaily = Boolean(req.body?.isDaily);
    const dailyDate = typeof req.body?.dailyDate === 'string' ? req.body.dailyDate : getUtcDateKey();
    const foundAnswers: string[] = Array.isArray(req.body?.foundAnswers) ? req.body.foundAnswers : [];
    const revealedIndices: Record<string, number[]> =
      req.body?.revealedIndices && typeof req.body.revealedIndices === 'object'
        ? req.body.revealedIndices
        : {};

    if (!['letter', 'word', 'shuffle'].includes(hintType) || !Number.isInteger(levelId)) {
      res.status(400).json({ error: 'نوع راهنما نامعتبر است.' });
      return;
    }

    const cost = HINT_COSTS[hintType];
    if (player.coins < cost) {
      res.status(400).json({ error: 'سکه کافی ندارید.', snapshot: buildPublicSnapshot(player) });
      return;
    }

    const level = isDaily ? getDailyChallengeLevel(dailyDate) : getLevel(levelId);
    const foundSet = new Set(foundAnswers.map((w) => normalizePersian(w)));

    if (hintType === 'shuffle') {
      player.coins -= cost;
      player.updatedAt = Date.now();
      scheduleSaveLedger();
      res.json({ cost, snapshot: buildPublicSnapshot(player) });
      return;
    }

    // Find unrevealed answer slot
    const unsolvedIndices = level.answers
      .map((ans, idx) => ({ ans, idx }))
      .filter(({ ans }) => !foundSet.has(normalizePersian(ans)));

    if (unsolvedIndices.length === 0) {
      res.status(400).json({ error: 'همه کلمات پیدا شده‌اند.' });
      return;
    }

    if (hintType === 'word') {
      const target = unsolvedIndices[0];
      player.coins -= cost;
      player.updatedAt = Date.now();
      scheduleSaveLedger();
      res.json({
        cost,
        revealedWord: target.ans,
        answerIndex: target.idx,
        snapshot: buildPublicSnapshot(player),
      });
      return;
    }

    // hintType === 'letter'
    for (const candidate of unsolvedIndices) {
      const letters = splitPersianLetters(candidate.ans);
      const alreadyRevealed = new Set(revealedIndices[String(candidate.idx)] ?? []);
      const unrevealedPos = letters.findIndex((_, i) => !alreadyRevealed.has(i));
      if (unrevealedPos !== -1) {
        player.coins -= cost;
        player.updatedAt = Date.now();
        scheduleSaveLedger();
        res.json({
          cost,
          answerIndex: candidate.idx,
          letterIndex: unrevealedPos,
          letter: letters[unrevealedPos],
          snapshot: buildPublicSnapshot(player),
        });
        return;
      }
    }

    res.status(400).json({ error: 'حرف پنهانی برای نمایش باقی نمانده است.' });
  });

  // Optional Rewarded Ad Challenge (anti-spoof timing + daily limit)
  app.post('/api/ad/start', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }
    const adNonce = crypto.randomBytes(10).toString('hex');
    const adToken = createSignedToken({
      pid: player.playerId,
      an: adNonce,
      iat: Date.now(),
    });
    res.json({ adToken });
  });

  app.post('/api/ad/claim', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }
    const adToken = typeof req.body?.adToken === 'string' ? req.body.adToken : '';
    const verified = verifySignedToken(adToken);
    if (!verified.valid || !verified.payload) {
      res.status(403).json({ error: 'توکن تبلیغ معتبر نیست.' });
      return;
    }

    let parsed: { pid?: string; an?: string; iat?: number };
    try {
      parsed = JSON.parse(verified.payload);
    } catch {
      res.status(400).json({ error: 'توکن نامعتبر.' });
      return;
    }

    if (parsed.pid !== player.playerId || !parsed.an || !parsed.iat) {
      res.status(403).json({ error: 'عدم تطابق نشست تبلیغ.' });
      return;
    }
    if (player.usedNonces.includes(parsed.an)) {
      res.status(409).json({ error: 'پاداش این تبلیغ قبلاً دریافت شده است.' });
      return;
    }
    // Enforce genuine ad watch time (>= 2800ms)
    if (Date.now() - parsed.iat < 2800) {
      res.status(403).json({ error: 'تماشای تبلیغ کامل نشده است.' });
      return;
    }

    const today = getUtcDateKey();
    if (player.adsClaimedToday.date !== today) {
      player.adsClaimedToday = { date: today, count: 0 };
    }
    if (player.adsClaimedToday.count >= 10) {
      res.status(429).json({ error: 'سقف دریافت سکه تبلیغ امروز پر شده است.' });
      return;
    }

    player.usedNonces.push(parsed.an);
    player.adsClaimedToday.count += 1;
    player.coins += 25;
    player.updatedAt = Date.now();
    scheduleSaveLedger();

    res.json({ awarded: 25, snapshot: buildPublicSnapshot(player) });
  });

  // Weekly Daily Login Reward (server-verified date)
  app.post('/api/daily/claim', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }
    const today = getUtcDateKey();
    if (player.lastWeeklyClaimDate === today) {
      res.status(409).json({ error: 'پاداش امروز قبلاً دریافت شده است.' });
      return;
    }

    const nextDayIdx = player.weeklyDay % 7;
    const reward = WEEKLY_REWARDS[nextDayIdx];
    player.weeklyDay = nextDayIdx + 1;
    player.lastWeeklyClaimDate = today;
    player.coins += reward;
    player.updatedAt = Date.now();
    scheduleSaveLedger();

    res.json({ awarded: reward, day: player.weeklyDay, snapshot: buildPublicSnapshot(player) });
  });

  // Store Billing Intent & Verification (ready for Cafe Bazaar / Myket SDK hooks)
  app.post('/api/purchase/intent', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }
    const productId = typeof req.body?.productId === 'string' ? req.body.productId : '';
    if (!STORE_CATALOG[productId]) {
      res.status(400).json({ error: 'بسته انتخاب‌شده نامعتبر است.' });
      return;
    }
    const intentNonce = crypto.randomBytes(12).toString('hex');
    const intentToken = createSignedToken({
      pid: player.playerId,
      sku: productId,
      in: intentNonce,
      iat: Date.now(),
    });
    res.json({ intentToken });
  });

  app.post('/api/purchase/verify', verifyMutationHeader, (req, res) => {
    const player = authenticateRequest(req);
    if (!player) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست.' });
      return;
    }

    const productId = typeof req.body?.productId === 'string' ? req.body.productId : '';
    const market = typeof req.body?.market === 'string' ? req.body.market : 'preview';
    const sku = STORE_CATALOG[productId];
    if (!sku) {
      res.status(400).json({ error: 'شناسه خرید نامعتبر است.' });
      return;
    }

    if (!['bazaar', 'myket', 'preview'].includes(market)) {
      res.status(400).json({ error: 'فروشگاه پرداخت نامعتبر است.' });
      return;
    }

    // Require one-time server-issued intentToken so forged client POSTs cannot mint coins
    const intentToken = typeof req.body?.intentToken === 'string' ? req.body.intentToken : '';
    const verified = verifySignedToken(intentToken);
    if (!verified.valid || !verified.payload) {
      res.status(403).json({ error: 'تراکنش نامعتبر شناسایی شد.' });
      return;
    }
    let parsed: { pid?: string; sku?: string; in?: string; iat?: number };
    try {
      parsed = JSON.parse(verified.payload);
    } catch {
      res.status(400).json({ error: 'توکن تراکنش مخدوش است.' });
      return;
    }
    if (parsed.pid !== player.playerId || parsed.sku !== productId || !parsed.in) {
      res.status(403).json({ error: 'عدم تطابق تراکنش.' });
      return;
    }
    if (player.usedPurchaseTokens.includes(parsed.in)) {
      res.status(409).json({ error: 'این تراکنش قبلاً اعمال شده است.' });
      return;
    }

    // When invoked from Cafe Bazaar or Myket Android SDK bridges, require & deduplicate native purchaseToken
    const nativePurchaseToken =
      typeof req.body?.purchaseToken === 'string' ? req.body.purchaseToken.trim() : '';
    if (market === 'bazaar' || market === 'myket') {
      if (nativePurchaseToken.length < 6) {
        res.status(400).json({ error: 'توکن پرداخت فروشگاه نامعتبر است.' });
        return;
      }
      const receiptKey = `${market}:${nativePurchaseToken}`;
      if (player.usedPurchaseTokens.includes(receiptKey)) {
        res.status(409).json({ error: 'این رسید خرید قبلاً ثبت شده است.' });
        return;
      }
      player.usedPurchaseTokens.push(receiptKey);
    }

    player.usedPurchaseTokens.push(parsed.in);

    player.coins += sku.coins;
    player.updatedAt = Date.now();
    scheduleSaveLedger();

    res.json({
      awarded: sku.coins,
      market,
      snapshot: buildPublicSnapshot(player),
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AAMOZA server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
