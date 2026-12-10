import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERSIAN_WORD_SET,
  canFormWord,
  normalizePersian,
  splitPersianLetters,
  toPersianDigits,
} from './persianLexicon';
import {
  TOTAL_LEVELS,
  evaluateSwipedWord,
  getDailyChallengeLevel,
  getLevel,
  registerLevelPack,
} from './levelEngine';

test('normalizes Arabic Kaf/Yeh, Alef Madda, and diacritics accurately', () => {
  assert.equal(normalizePersian('كِتَابُ'), 'کتاب');
  assert.equal(normalizePersian('شِيرْ'), 'شیر');
  assert.equal(normalizePersian('آسمان'), 'اسمان');
  assert.equal(normalizePersian('پائيز'), 'پاییز');
  assert.equal(toPersianDigits(258), '۲۵۸');
});

test('canFormWord respects exact letter multiset counts', () => {
  assert.equal(canFormWord('مار', ['م', 'ا', 'ر']), true);
  assert.equal(canFormWord('نان', ['ن', 'ا', 'ر']), false); // Needs two ن letters
  assert.equal(canFormWord('باران', ['ب', 'ا', 'ر', 'ا', 'ن']), true);
  assert.equal(canFormWord('کتاب', ['ك', 'ت', 'ا', 'ب']), true);
});

test('all 2500 levels generate rapidly with valid Persian dictionary words only', () => {
  const start = Date.now();
  assert.equal(TOTAL_LEVELS, 2500);

  for (let id = 1; id <= TOTAL_LEVELS; id++) {
    const lvl = getLevel(id);
    assert.equal(lvl.id, id);
    assert.ok(lvl.answers.length >= 2, `Level ${id} must have at least 2 answers`);
    assert.ok(lvl.letters.length >= 3 && lvl.letters.length <= 7, `Level ${id} wheel size valid`);

    const normalizedRequired = lvl.answers.map(normalizePersian);
    assert.equal(new Set(normalizedRequired).size, normalizedRequired.length, `Level ${id} must not duplicate a required answer`);
    assert.ok(lvl.answers.every((ans) => splitPersianLetters(ans).length >= 3), `Level ${id} required answers must be at least 3 letters`);

    for (let i = 0; i < lvl.answers.length; i++) {
      const ans = lvl.answers[i];
      assert.ok(
        PERSIAN_WORD_SET.has(normalizePersian(ans)),
        `Level ${id} answer "${ans}" must exist in verified Persian dictionary`
      );
      assert.ok(
        canFormWord(ans, lvl.letters),
        `Level ${id} answer "${ans}" must be formable from [${lvl.letters.join(',')}]`
      );
      assert.equal(lvl.answerLengths[i], splitPersianLetters(ans).length);
    }

    for (const bonus of lvl.bonusWords) {
      assert.ok(
        PERSIAN_WORD_SET.has(normalizePersian(bonus)),
        `Level ${id} bonus "${bonus}" must exist in verified Persian dictionary`
      );
      assert.ok(canFormWord(bonus, lvl.letters));
    }
  }

  const elapsedMs = Date.now() - start;
  assert.ok(elapsedMs < 3500, `Generating & checking 2500 levels took ${elapsedMs}ms`);
});

test('all 2500 levels contain only 3+ letter everyday answers, exclude rejected words, and never repeat back-to-back', () => {
  const BANNED = ['مست', 'نار', 'آه', 'اه', 'ید', 'مد', 'کیر', 'لخت', 'شراب', 'قمار', 'خمار', 'گور', 'حامل', 'شار'];
  for (const w of BANNED) {
    assert.equal(PERSIAN_WORD_SET.has(normalizePersian(w)), false, `Banned word "${w}" must not exist in lexicon`);
  }

  let prevAnswers = new Set<string>();
  for (let id = 1; id <= TOTAL_LEVELS; id++) {
    const lvl = getLevel(id);
    const curAnswers = new Set<string>();
    for (let i = 0; i < lvl.answers.length; i++) {
      assert.ok(lvl.answerLengths[i] >= 3, `Level ${id} answer "${lvl.answers[i]}" must be at least 3 letters`);
      const norm = normalizePersian(lvl.answers[i]);
      assert.equal(prevAnswers.has(norm), false, `Level ${id} repeated "${lvl.answers[i]}" right after Level ${id - 1}`);
      curAnswers.add(norm);
    }
    prevAnswers = curAnswers;
  }
});

test('first 65 levels are curated and difficulty progresses cleanly to Level 2000', () => {
  for (let id = 1; id <= 65; id++) {
    const lvl = getLevel(id);
    assert.equal(lvl.source, 'curated', `Level ${id} should be curated`);
  }

  const l1 = getLevel(1);
  const l500 = getLevel(500);
  const l2000 = getLevel(2000);

  assert.equal(l1.difficulty, 'خیلی ساده');
  assert.ok(l1.letters.length <= 4);
  assert.ok(l500.answers.length >= l1.answers.length);
  assert.ok(l2000.letters.length >= 5);
  assert.equal(l2000.difficulty, 'استادانه');
});

test('evaluateSwipedWord distinguishes required answers, bonus words, duplicates, and invalid words', () => {
  const lvl = getLevel(1);
  const firstAnswer = lvl.answers[0];

  const hit = evaluateSwipedWord(lvl, firstAnswer, [], []);
  assert.equal(hit.status, 'answer');

  const dup = evaluateSwipedWord(lvl, firstAnswer, [firstAnswer], []);
  assert.equal(dup.status, 'already_found');

  const invalid = evaluateSwipedWord(lvl, 'ضظط', [], []);
  assert.equal(invalid.status, 'invalid');

  if (lvl.bonusWords.length > 0) {
    const bonusHit = evaluateSwipedWord(lvl, lvl.bonusWords[0], [], []);
    assert.equal(bonusHit.status, 'bonus');
  }
});

test('daily challenge and external level pack registration work deterministically', () => {
  const d1 = getDailyChallengeLevel('2026-12-09');
  const d2 = getDailyChallengeLevel('2026-12-09');
  assert.deepEqual(d1.answers, d2.answers);
  assert.ok(d1.answers.length >= 3);

  const count = registerLevelPack({
    packId: 'test-pack',
    levels: [
      {
        id: 2499,
        chapterId: 5,
        letters: ['ب', 'ه', 'ا', 'ر'],
        answers: ['بهار', 'بار', 'ابر', 'کلمه_جعلی_نامعتبر'],
        answerLengths: [4, 3, 3, 18],
        bonusWords: ['راه'],
        difficulty: 'استادانه',
        difficultyScore: 2499,
        rewardCoins: 45,
        category: 'nature',
        source: 'pack',
      },
    ],
  });
  assert.equal(count, 1);
  const loaded = getLevel(2499);
  assert.deepEqual(loaded.answers, ['بهار', 'بار', 'ابر']);
});

test('external level packs deduplicate normalized answers and reject invalid slots', () => {
  const count = registerLevelPack({
    packId: 'dedupe-test',
    levels: [
      {
        id: 2498,
        chapterId: 5,
        letters: ['ب', 'ه', 'ا', 'ر'],
        answers: ['بهار', 'بهار', 'بار', 'ابر'],
        answerLengths: [],
        bonusWords: ['بهار', 'راه', 'راه', 'کلمه_نامعتبر'],
        difficulty: 'استادانه',
        difficultyScore: 2498,
        rewardCoins: 9999,
        category: 'nature',
        source: 'pack',
      },
      {
        id: 0,
        chapterId: 1,
        letters: ['ا', 'ب', 'ر'],
        answers: ['ابر', 'بر'],
        answerLengths: [],
        bonusWords: [],
        difficulty: 'خیلی ساده',
        difficultyScore: 0,
        rewardCoins: 10,
        category: 'general',
        source: 'pack',
      },
    ],
  });
  assert.equal(count, 1);
  const packed = getLevel(2498);
  assert.deepEqual(packed.answers, ['بهار', 'بار', 'ابر']);
  assert.deepEqual(packed.bonusWords, ['راه']);
  assert.equal(packed.rewardCoins, 300);
});
