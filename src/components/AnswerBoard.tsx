import React, { useMemo } from 'react';
import { buildCrosswordLayout } from '../data/crosswordLayout';
import { normalizePersian, splitPersianLetters } from '../data/persianLexicon';

interface AnswerBoardProps {
  answers: string[];
  foundAnswers: string[];
  revealedLetters: Record<string, number[]>;
  recentlyFoundWord: string | null;
  onSelectSolvedWord?: (word: string) => void;
}

export function AnswerBoard({
  answers,
  foundAnswers,
  revealedLetters,
  recentlyFoundWord,
  onSelectSolvedWord,
}: AnswerBoardProps) {
  const foundNormSet = useMemo(
    () => new Set(foundAnswers.map((w) => normalizePersian(w))),
    [foundAnswers]
  );

  const layout = useMemo(() => buildCrosswordLayout(answers), [answers]);

  // Compute responsive tile dimension so crossword grids stay compact inside 390x844 and desktop 780px shells
  const tileSizeClass = useMemo(() => {
    if (layout.mode === 'rows') {
      const maxLen = Math.max(...answers.map((a) => splitPersianLetters(a).length), 3);
      return answers.length >= 6 || maxLen >= 6
        ? 'w-7 h-7 sm:w-8 sm:h-8 text-sm sm:text-base rounded-lg'
        : 'w-9 h-9 sm:w-10 sm:h-10 text-lg sm:text-xl rounded-xl';
    }
    const maxDim = Math.max(layout.cols, layout.rows);
    if (layout.rows >= 7 || layout.cols >= 9 || maxDim >= 9) {
      return 'w-6 h-6 sm:w-7 sm:h-7 text-xs sm:text-sm rounded-md';
    }
    if (layout.rows >= 5 || layout.cols >= 7) {
      return 'w-7 h-7 sm:w-8 sm:h-8 text-sm sm:text-base rounded-lg';
    }
    if (layout.rows >= 4 || layout.cols >= 5) {
      return 'w-8 h-8 sm:w-9 sm:h-9 text-base sm:text-lg rounded-xl';
    }
    return 'w-9 h-9 sm:w-10 sm:h-10 text-lg sm:text-xl rounded-xl';
  }, [layout, answers]);

  const renderTile = (
    key: string,
    char: string,
    isSolved: boolean,
    isHintRevealed: boolean,
    isJustFound: boolean,
    solvedWordForClick: string | null
  ) => {
    const showChar = isSolved || isHintRevealed;
    const baseCls = `${tileSizeClass} flex items-center justify-center font-extrabold select-none border transition-all duration-200 ${
      isJustFound ? 'animate-aamoza-pop' : ''
    } ${
      isSolved
        ? 'bg-gradient-to-b from-[#FFFDF5] to-[#F4E3BC] text-[#0B1E3D] border-[#F59E0B] shadow-[0_2px_0_#92400E]'
        : isHintRevealed
        ? 'bg-[#FDE68A]/90 text-[#78350F] border-[#F59E0B] shadow-inner'
        : 'bg-[#07162E]/90 text-transparent border-[#0FA3B1]/55 shadow-inner'
    }`;

    if (isSolved && solvedWordForClick && onSelectSolvedWord) {
      return (
        <button
          key={key}
          type="button"
          onClick={() => onSelectSolvedWord(solvedWordForClick)}
          aria-label={`مشاهده معنی واژه ${solvedWordForClick}`}
          title={`معنی واژه ${solvedWordForClick}`}
          className={`${baseCls} cursor-pointer hover:brightness-105 active:scale-95`}
        >
          {char}
        </button>
      );
    }

    return (
      <div key={key} className={baseCls}>
        {showChar ? char : ''}
      </div>
    );
  };

  if (layout.mode === 'crossword') {
    const gridSlots: Array<React.ReactElement> = [];

    for (let r = 0; r < layout.rows; r++) {
      for (let c = 0; c < layout.cols; c++) {
        const cell = layout.cellMap.get(`${r},${c}`);
        if (!cell) {
          gridSlots.push(
            <div key={`empty-${r}-${c}`} className={tileSizeClass} aria-hidden="true" />
          );
          continue;
        }

        const solvedMemberships = cell.memberships.filter((m) =>
          foundNormSet.has(normalizePersian(m.word))
        );
        const isSolved = solvedMemberships.length > 0;

        const isHintRevealed =
          !isSolved &&
          cell.memberships.some((m) =>
            (revealedLetters[String(m.answerIndex)] ?? []).includes(m.charIndex)
          );

        const isJustFound =
          recentlyFoundWord !== null &&
          cell.memberships.some(
            (m) => normalizePersian(m.word) === normalizePersian(recentlyFoundWord)
          );

        const clickWord = solvedMemberships[0]?.word ?? null;

        gridSlots.push(
          renderTile(
            `cell-${r}-${c}`,
            cell.displayLetter,
            isSolved,
            isHintRevealed,
            isJustFound,
            clickWord
          )
        );
      }
    }

    return (
      <div
        data-testid="answer-board"
        data-layout="crossword"
        className="w-full px-2.5 py-2 rounded-2xl bg-[#0B1E3D]/75 border border-[#F59E0B]/35 shadow-[inset_0_2px_12px_rgba(0,0,0,0.4)] flex flex-col items-center gap-2"
      >
        <div
          dir="rtl"
          className="grid gap-1 items-center justify-center"
          style={{
            gridTemplateColumns: `repeat(${layout.cols}, minmax(0, auto))`,
          }}
        >
          {gridSlots}
        </div>

        {layout.unplacedWords.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 pt-1 border-t border-[#0FA3B1]/25 w-full">
            {layout.unplacedWords.map(({ word, answerIndex }) => {
              const letters = splitPersianLetters(word);
              const isSolved = foundNormSet.has(normalizePersian(word));
              const revealedForWord = new Set(revealedLetters[String(answerIndex)] ?? []);
              const isJustFound =
                recentlyFoundWord !== null &&
                normalizePersian(recentlyFoundWord) === normalizePersian(word);

              return (
                <div
                  key={`extra-${answerIndex}-${word}`}
                  dir="rtl"
                  data-testid={`answer-row-${answerIndex}`}
                  data-solved={isSolved ? 'true' : 'false'}
                  className="flex items-center justify-center gap-0.5"
                >
                  {letters.map((ch, charIdx) =>
                    renderTile(
                      `u-${answerIndex}-${charIdx}`,
                      ch,
                      isSolved,
                      !isSolved && revealedForWord.has(charIdx),
                      isJustFound,
                      isSolved ? word : null
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Fallback compact RTL rows mode when fewer than 2 words intersect
  const useTwoColumns = answers.length >= 5;

  return (
    <div
      data-testid="answer-board"
      data-layout="rows"
      className="w-full px-3 py-2.5 rounded-2xl bg-[#0B1E3D]/75 border border-[#F59E0B]/35 shadow-[inset_0_2px_12px_rgba(0,0,0,0.4)]"
    >
      <div
        className={
          useTwoColumns
            ? 'grid grid-cols-2 gap-x-3 gap-y-2 items-center justify-items-center'
            : 'flex flex-col items-center gap-2'
        }
      >
        {answers.map((word, wordIdx) => {
          const letters = splitPersianLetters(word);
          const isSolved = foundNormSet.has(normalizePersian(word));
          const revealedForWord = new Set(revealedLetters[String(wordIdx)] ?? []);
          const isJustFound =
            recentlyFoundWord !== null &&
            normalizePersian(recentlyFoundWord) === normalizePersian(word);

          return (
            <div
              key={`${wordIdx}-${word}`}
              dir="rtl"
              data-testid={`answer-row-${wordIdx}`}
              data-solved={isSolved ? 'true' : 'false'}
              className="flex items-center justify-center gap-1"
            >
              {letters.map((ch, charIdx) =>
                renderTile(
                  `r-${wordIdx}-${charIdx}`,
                  ch,
                  isSolved,
                  !isSolved && revealedForWord.has(charIdx),
                  isJustFound,
                  isSolved ? word : null
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
