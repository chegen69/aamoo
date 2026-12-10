import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';

interface LetterWheelProps {
  letters: string[];
  disabled?: boolean;
  onSelectionChange: (word: string) => void;
  onSubmitWord: (word: string) => void;
}

interface Point {
  x: number;
  y: number;
}

export function LetterWheel({
  letters,
  disabled = false,
  onSelectionChange,
  onSubmitWord,
}: LetterWheelProps) {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const [wheelSize, setWheelSize] = useState(256);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [pointerPos, setPointerPos] = useState<Point | null>(null);

  const isDraggingRef = useRef(false);
  const selectedRef = useRef<number[]>([]);
  selectedRef.current = selectedIndices;

  useEffect(() => {
    const el = wheelRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setWheelSize(rect.width);
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(measure);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Reset selection if letters change (e.g., shuffle or new level)
  useEffect(() => {
    isDraggingRef.current = false;
    setIsDragging(false);
    setSelectedIndices([]);
    setPointerPos(null);
    selectedRef.current = [];
    onSelectionChange('');
  }, [letters, onSelectionChange]);

  const nodeSize = letters.length >= 7 ? 48 : 54;
  const center = wheelSize / 2;
  const orbitRadius = Math.max(66, center - nodeSize * 0.72);

  const nodeCenters = useMemo<Point[]>(() => {
    const count = Math.max(1, letters.length);
    return letters.map((_, idx) => {
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      return {
        x: center + Math.cos(angle) * orbitRadius,
        y: center + Math.sin(angle) * orbitRadius,
      };
    });
  }, [letters, center, orbitRadius]);

  const getLocalPoint = useCallback((clientX: number, clientY: number): Point | null => {
    const el = wheelRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }, []);

  const hitTestNode = useCallback(
    (pt: Point): number => {
      const hitRadius = nodeSize * 0.62;
      let bestIdx = -1;
      let bestDist = hitRadius;
      for (let i = 0; i < nodeCenters.length; i++) {
        const nc = nodeCenters[i];
        const dist = Math.hypot(pt.x - nc.x, pt.y - nc.y);
        if (dist <= bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      return bestIdx;
    },
    [nodeCenters, nodeSize]
  );

  const updateWordPreview = useCallback(
    (indices: number[]) => {
      const word = indices.map((i) => letters[i] ?? '').join('');
      onSelectionChange(word);
    },
    [letters, onSelectionChange]
  );

  const finishGesture = useCallback(
    (shouldSubmit: boolean) => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      const current = selectedRef.current;
      const formed = current.map((i) => letters[i] ?? '').join('');

      setIsDragging(false);
      setSelectedIndices([]);
      setPointerPos(null);
      selectedRef.current = [];
      onSelectionChange('');

      if (shouldSubmit && formed.length >= 2) {
        soundEngine.playWordConnect();
        onSubmitWord(formed);
      }
    },
    [letters, onSelectionChange, onSubmitWord]
  );

  useEffect(() => {
    if (!isDragging) return;
    const onWindowUp = () => finishGesture(true);
    const onWindowCancel = () => finishGesture(false);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowCancel);
    return () => {
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowCancel);
    };
  }, [isDragging, finishGesture]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    const pt = getLocalPoint(e.clientX, e.clientY);
    if (!pt) return;

    const hitIdx = hitTestNode(pt);
    if (hitIdx === -1) return;

    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active pointerId
    }

    const next = [hitIdx];
    isDraggingRef.current = true;
    selectedRef.current = next;
    setSelectedIndices(next);
    setPointerPos(pt);
    setIsDragging(true);
    soundEngine.playLetterSelect(0);
    updateWordPreview(next);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || disabled) return;
    const pt = getLocalPoint(e.clientX, e.clientY);
    if (!pt) return;
    setPointerPos(pt);

    const hitIdx = hitTestNode(pt);
    if (hitIdx === -1) return;

    const current = selectedRef.current;
    const existingPos = current.indexOf(hitIdx);

    if (existingPos === -1) {
      const next = [...current, hitIdx];
      selectedRef.current = next;
      setSelectedIndices(next);
      soundEngine.playLetterSelect(next.length - 1);
      updateWordPreview(next);
    } else if (current.length >= 2 && existingPos === current.length - 2) {
      // Backtrack smoothly to previous letter
      const next = current.slice(0, -1);
      selectedRef.current = next;
      setSelectedIndices(next);
      soundEngine.playLetterSelect(next.length - 1);
      updateWordPreview(next);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    finishGesture(true);
  };

  const handlePointerCancel = () => {
    finishGesture(false);
  };

  // Build SVG polyline points for connected letters + live pointer tip
  const linePoints = useMemo(() => {
    const pts = selectedIndices.map((idx) => nodeCenters[idx]).filter(Boolean);
    if (isDragging && pointerPos && pts.length > 0) {
      pts.push(pointerPos);
    }
    return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  }, [selectedIndices, nodeCenters, isDragging, pointerPos]);

  return (
    <div
      ref={wheelRef}
      data-testid="letter-wheel"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      style={{ touchAction: 'none' }}
      className="relative w-[244px] h-[244px] sm:w-[268px] sm:h-[268px] rounded-full select-none shrink-0 flex items-center justify-center"
    >
      {/* Ornate Turquoise & Gold Wheel Ring */}
      <div
        className="absolute inset-0 rounded-full border-[4px] border-[#F59E0B] shadow-[0_12px_32px_rgba(0,0,0,0.55),inset_0_0_24px_rgba(15,163,177,0.4)]"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(20, 184, 166, 0.34) 0%, rgba(11, 30, 61, 0.92) 72%, #07142B 100%)',
        }}
      />
      <div className="absolute inset-2.5 rounded-full border border-[#FDE68A]/25 pointer-events-none" />

      {/* Center subtle ornamental compass star */}
      <svg
        viewBox="0 0 60 60"
        className="w-14 h-14 opacity-20 pointer-events-none"
        aria-hidden="true"
      >
        <polygon
          points="30,4 36,24 56,30 36,36 30,56 24,36 4,30 24,24"
          fill="#FBBF24"
        />
      </svg>

      {/* Live Connection Line Layer */}
      <svg
        width={wheelSize}
        height={wheelSize}
        viewBox={`0 0 ${wheelSize} ${wheelSize}`}
        className="absolute inset-0 pointer-events-none z-10"
        aria-hidden="true"
      >
        {selectedIndices.length > 0 && linePoints && (
          <>
            <polyline
              points={linePoints}
              fill="none"
              stroke="rgba(251, 191, 36, 0.35)"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={linePoints}
              fill="none"
              stroke="#FBBF24"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>

      {/* Letter Nodes */}
      {letters.map((letter, idx) => {
        const pos = nodeCenters[idx];
        if (!pos) return null;
        const isSelected = selectedIndices.includes(idx);

        return (
          <div
            key={`${idx}-${letter}`}
            data-testid={`wheel-letter-${idx}`}
            data-letter={letter}
            data-selected={isSelected ? 'true' : 'false'}
            aria-label={`حرف ${letter}`}
            style={{
              width: `${nodeSize}px`,
              height: `${nodeSize}px`,
              left: `${pos.x - nodeSize / 2}px`,
              top: `${pos.y - nodeSize / 2}px`,
            }}
            className={`absolute z-20 rounded-2xl flex items-center justify-center font-black text-2xl sm:text-[26px] transition-transform duration-100 pointer-events-none border-2 shadow-md ${
              isSelected
                ? 'scale-110 bg-gradient-to-b from-[#FDE047] to-[#D97706] text-[#0B1E3D] border-[#FFFBEB] shadow-[0_0_18px_rgba(251,191,36,0.75)]'
                : 'bg-gradient-to-b from-[#FFFDF5] to-[#F3E2BA] text-[#0B1E3D] border-[#D97706]/80 shadow-[0_4px_0_#92400E]'
            }`}
          >
            {letter}
          </div>
        );
      })}
    </div>
  );
}
