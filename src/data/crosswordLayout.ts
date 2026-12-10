import { normalizePersian, splitPersianLetters } from './persianLexicon.ts';

export type WordDirection = 'H' | 'V';

export interface CellMembership {
  answerIndex: number;
  charIndex: number;
  word: string;
}

export interface CrosswordCell {
  row: number;
  col: number;
  displayLetter: string;
  normLetter: string;
  memberships: CellMembership[];
}

export interface PlacedWord {
  word: string;
  answerIndex: number;
  row: number;
  col: number;
  direction: WordDirection;
  length: number;
}

export interface UnplacedWord {
  word: string;
  answerIndex: number;
}

export interface CrosswordLayoutResult {
  mode: 'crossword' | 'rows';
  rows: number;
  cols: number;
  cells: CrosswordCell[];
  cellMap: Map<string, CrosswordCell>;
  placedWords: PlacedWord[];
  unplacedWords: UnplacedWord[];
}

interface InternalCell {
  row: number;
  col: number;
  displayLetter: string;
  normLetter: string;
  hasH: boolean;
  hasV: boolean;
  memberships: CellMembership[];
}

const cellKey = (r: number, c: number) => `${r},${c}`;

function attemptBuild(
  orderedWords: Array<{ word: string; answerIndex: number; letters: string[]; norms: string[] }>,
  anchorDir: WordDirection
): {
  grid: Map<string, InternalCell>;
  placed: PlacedWord[];
  unplaced: UnplacedWord[];
  bounds: { minRow: number; maxRow: number; minCol: number; maxCol: number };
} {
  const grid = new Map<string, InternalCell>();
  const placed: PlacedWord[] = [];
  const placedIndices = new Set<number>();

  let minRow = 0;
  let maxRow = 0;
  let minCol = 0;
  let maxCol = 0;

  const placeWord = (
    item: { word: string; answerIndex: number; letters: string[]; norms: string[] },
    row: number,
    col: number,
    dir: WordDirection
  ) => {
    for (let i = 0; i < item.letters.length; i++) {
      const r = dir === 'H' ? row : row + i;
      const c = dir === 'H' ? col + i : col;
      const key = cellKey(r, c);
      const existing = grid.get(key);
      if (existing) {
        if (dir === 'H') existing.hasH = true;
        else existing.hasV = true;
        existing.memberships.push({
          answerIndex: item.answerIndex,
          charIndex: i,
          word: item.word,
        });
      } else {
        grid.set(key, {
          row: r,
          col: c,
          displayLetter: item.letters[i],
          normLetter: item.norms[i],
          hasH: dir === 'H',
          hasV: dir === 'V',
          memberships: [
            {
              answerIndex: item.answerIndex,
              charIndex: i,
              word: item.word,
            },
          ],
        });
      }
      if (r < minRow) minRow = r;
      if (r > maxRow) maxRow = r;
      if (c < minCol) minCol = c;
      if (c > maxCol) maxCol = c;
    }
    placed.push({
      word: item.word,
      answerIndex: item.answerIndex,
      row,
      col,
      direction: dir,
      length: item.letters.length,
    });
    placedIndices.add(item.answerIndex);
  };

  if (orderedWords.length === 0) {
    return {
      grid,
      placed,
      unplaced: [],
      bounds: { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 },
    };
  }

  // Place first (longest) anchor word
  placeWord(orderedWords[0], 0, 0, anchorDir);

  const canPlace = (
    item: { letters: string[]; norms: string[] },
    startR: number,
    startC: number,
    dir: WordDirection
  ): { ok: boolean; intersections: number; score: number } => {
    const len = item.letters.length;

    // Cells immediately before and after word along its axis must be empty
    const beforeR = dir === 'H' ? startR : startR - 1;
    const beforeC = dir === 'H' ? startC - 1 : startC;
    const afterR = dir === 'H' ? startR : startR + len;
    const afterC = dir === 'H' ? startC + len : startC;
    if (grid.has(cellKey(beforeR, beforeC)) || grid.has(cellKey(afterR, afterC))) {
      return { ok: false, intersections: 0, score: -Infinity };
    }

    let intersections = 0;
    let nextMinR = minRow;
    let nextMaxR = maxRow;
    let nextMinC = minCol;
    let nextMaxC = maxCol;

    for (let i = 0; i < len; i++) {
      const r = dir === 'H' ? startR : startR + i;
      const c = dir === 'H' ? startC + i : startC;

      if (r < nextMinR) nextMinR = r;
      if (r > nextMaxR) nextMaxR = r;
      if (c < nextMinC) nextMinC = c;
      if (c > nextMaxC) nextMaxC = c;

      const existing = grid.get(cellKey(r, c));
      if (existing) {
        // Must match normalized Persian letter & must cross perpendicularly
        if (existing.normLetter !== item.norms[i]) {
          return { ok: false, intersections: 0, score: -Infinity };
        }
        if ((dir === 'H' && existing.hasH) || (dir === 'V' && existing.hasV)) {
          return { ok: false, intersections: 0, score: -Infinity };
        }
        intersections += 1;
      } else {
        // Perpendicular neighbors of new cells must be empty so parallel words don't create gibberish adjacency
        const perpA = dir === 'H' ? cellKey(r - 1, c) : cellKey(r, c - 1);
        const perpB = dir === 'H' ? cellKey(r + 1, c) : cellKey(r, c + 1);
        if (grid.has(perpA) || grid.has(perpB)) {
          return { ok: false, intersections: 0, score: -Infinity };
        }
      }
    }

    if (intersections === 0) {
      return { ok: false, intersections: 0, score: -Infinity };
    }

    const width = nextMaxC - nextMinC + 1;
    const height = nextMaxR - nextMinR + 1;
    // Keep grid compact enough for mobile upper board
    if (width > 10 || height > 9) {
      return { ok: false, intersections: 0, score: -Infinity };
    }

    const area = width * height;
    const aspectPenalty = Math.abs(width - height) * 2.5;
    const score = intersections * 45 - area - aspectPenalty;
    return { ok: true, intersections, score };
  };

  // Multi-pass greedy placement so later intersections opened by newly placed words are captured
  for (let pass = 0; pass < 3; pass++) {
    let addedInPass = false;
    for (const item of orderedWords) {
      if (placedIndices.has(item.answerIndex)) continue;

      let best: { row: number; col: number; dir: WordDirection; score: number } | null = null;
      const existingCells = Array.from(grid.values());

      for (const cell of existingCells) {
        for (let k = 0; k < item.norms.length; k++) {
          if (item.norms[k] !== cell.normLetter) continue;

          // Try horizontal crossing if cell doesn't already belong to a horizontal word
          if (!cell.hasH) {
            const candidateC = cell.col - k;
            const res = canPlace(item, cell.row, candidateC, 'H');
            if (res.ok && (!best || res.score > best.score)) {
              best = { row: cell.row, col: candidateC, dir: 'H', score: res.score };
            }
          }

          // Try vertical crossing if cell doesn't already belong to a vertical word
          if (!cell.hasV) {
            const candidateR = cell.row - k;
            const res = canPlace(item, candidateR, cell.col, 'V');
            if (res.ok && (!best || res.score > best.score)) {
              best = { row: candidateR, col: cell.col, dir: 'V', score: res.score };
            }
          }
        }
      }

      if (best) {
        placeWord(item, best.row, best.col, best.dir);
        addedInPass = true;
      }
    }
    if (!addedInPass) break;
  }

  const unplaced: UnplacedWord[] = orderedWords
    .filter((w) => !placedIndices.has(w.answerIndex))
    .map((w) => ({ word: w.word, answerIndex: w.answerIndex }))
    .sort((a, b) => a.answerIndex - b.answerIndex);

  return {
    grid,
    placed,
    unplaced,
    bounds: { minRow, maxRow, minCol, maxCol },
  };
}

/**
 * Builds a deterministic RTL crossword grid for the given level answer words.
 * Falls back gracefully to row mode only if fewer than 2 words can intersect.
 */
export function buildCrosswordLayout(answers: string[]): CrosswordLayoutResult {
  const prepared = answers.map((word, answerIndex) => {
    const letters = splitPersianLetters(word);
    return {
      word,
      answerIndex,
      letters,
      norms: letters.map((l) => normalizePersian(l)),
    };
  });

  // Longest words first usually yield the cleanest backbone
  const longestFirst = [...prepared].sort(
    (a, b) => b.letters.length - a.letters.length || a.answerIndex - b.answerIndex
  );

  const attemptH = attemptBuild(longestFirst, 'H');
  const attemptV = attemptBuild(longestFirst, 'V');

  const scoreAttempt = (a: typeof attemptH) => {
    const w = a.bounds.maxCol - a.bounds.minCol + 1;
    const h = a.bounds.maxRow - a.bounds.minRow + 1;
    return a.placed.length * 100 - w * h - (w > 9 ? 20 : 0);
  };

  const chosen = scoreAttempt(attemptH) >= scoreAttempt(attemptV) ? attemptH : attemptV;

  // If fewer than 2 words connected into a crossword, use standard RTL row layout
  if (chosen.placed.length < 2) {
    return {
      mode: 'rows',
      rows: 0,
      cols: 0,
      cells: [],
      cellMap: new Map(),
      placedWords: [],
      unplacedWords: answers.map((word, answerIndex) => ({ word, answerIndex })),
    };
  }

  const { minRow, maxRow, minCol, maxCol } = chosen.bounds;
  const rows = maxRow - minRow + 1;
  const cols = maxCol - minCol + 1;

  const cells: CrosswordCell[] = [];
  const cellMap = new Map<string, CrosswordCell>();

  for (const rawCell of chosen.grid.values()) {
    const normRow = rawCell.row - minRow;
    const normCol = rawCell.col - minCol;
    const cell: CrosswordCell = {
      row: normRow,
      col: normCol,
      displayLetter: rawCell.displayLetter,
      normLetter: rawCell.normLetter,
      memberships: rawCell.memberships,
    };
    cells.push(cell);
    cellMap.set(cellKey(normRow, normCol), cell);
  }

  const placedWords: PlacedWord[] = chosen.placed
    .map((p) => ({
      ...p,
      row: p.row - minRow,
      col: p.col - minCol,
    }))
    .sort((a, b) => a.answerIndex - b.answerIndex);

  return {
    mode: 'crossword',
    rows,
    cols,
    cells,
    cellMap,
    placedWords,
    unplacedWords: chosen.unplaced,
  };
}
