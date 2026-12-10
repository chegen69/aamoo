import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCrosswordLayout } from './crosswordLayout.ts';
import { getLevel } from './levelEngine.ts';
import { normalizePersian, splitPersianLetters } from './persianLexicon.ts';

test('buildCrosswordLayout forms intersecting RTL crosswords across levels 1..100 without letter conflicts', () => {
  let crosswordCount = 0;

  for (let id = 1; id <= 100; id++) {
    const lvl = getLevel(id);
    const layout = buildCrosswordLayout(lvl.answers);

    assert.equal(
      layout.placedWords.length + layout.unplacedWords.length,
      lvl.answers.length,
      `Level ${id} should account for every answer`
    );

    if (layout.mode === 'crossword') {
      crosswordCount += 1;
      assert.ok(layout.placedWords.length >= 2);
      assert.ok(layout.rows >= 1 && layout.rows <= 9, `Level ${id} rows=${layout.rows}`);
      assert.ok(layout.cols >= 1 && layout.cols <= 10, `Level ${id} cols=${layout.cols}`);

      // Verify every placed word's letters match grid cells accurately
      for (const pw of layout.placedWords) {
        const letters = splitPersianLetters(pw.word);
        for (let k = 0; k < letters.length; k++) {
          const r = pw.direction === 'H' ? pw.row : pw.row + k;
          const c = pw.direction === 'H' ? pw.col + k : pw.col;
          const cell = layout.cellMap.get(`${r},${c}`);
          assert.ok(cell, `Missing cell (${r},${c}) for ${pw.word}`);
          assert.equal(
            cell.normLetter,
            normalizePersian(letters[k]),
            `Letter mismatch at (${r},${c}) for ${pw.word}`
          );
        }
      }
    }
  }

  assert.ok(
    crosswordCount >= 80,
    `Expected most early levels to form crosswords, got ${crosswordCount}/100`
  );
});

test('buildCrosswordLayout handles complex higher levels (Level 500 and Level 2000) cleanly', () => {
  for (const id of [50, 250, 500, 1200, 2000]) {
    const lvl = getLevel(id);
    const layout = buildCrosswordLayout(lvl.answers);
    assert.equal(layout.placedWords.length + layout.unplacedWords.length, lvl.answers.length);
    if (layout.mode === 'crossword') {
      assert.ok(layout.cols <= 10);
      assert.ok(layout.rows <= 9);
    }
  }
});
