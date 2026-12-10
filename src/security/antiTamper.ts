/**
 * Client-side Anti-Tamper & Memory Obfuscation Guards
 * Protects sensitive runtime values against RAM scanners (GameGuardian / Game Booster)
 * and local storage editors (Lucky Patcher style file tampering).
 * Note: Authoritative economy state always lives on the server.
 */

export class TamperDetectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TamperDetectedError';
  }
}

/**
 * Memory-obfuscated integer (XOR + rotating offset + parity check)
 * so raw integer values like coin balances do not sit plainly in heap memory.
 */
export class SealedInt {
  private mask: number;
  private salt: number;
  private encoded: number;
  private mirror: number;
  private checksum: number;

  constructor(initialValue: number) {
    this.mask = (Math.floor(Math.random() * 0x3fffffff) ^ 0x5a3c9f1b) | 1;
    this.salt = Math.floor(Math.random() * 9973) + 131;
    this.encoded = 0;
    this.mirror = 0;
    this.checksum = 0;
    this.set(initialValue);
  }

  private computeChecksum(val: number): number {
    return ((val * 2654435761) ^ this.mask ^ this.salt) >>> 0;
  }

  public get(): number {
    const a = (this.encoded ^ this.mask) - this.salt;
    const b = ((this.mirror ^ (this.mask >>> 1)) - this.salt * 2) >> 1;
    if (a !== b || this.computeChecksum(a) !== this.checksum) {
      throw new TamperDetectedError('Memory integrity mismatch detected');
    }
    return a;
  }

  public set(nextValue: number): void {
    const clean = Math.max(0, Math.floor(nextValue));
    // Re-roll mask on every write to defeat pointer freezing
    this.mask = (Math.floor(Math.random() * 0x3fffffff) ^ 0x5a3c9f1b) | 1;
    this.salt = Math.floor(Math.random() * 9973) + 131;
    this.encoded = (clean + this.salt) ^ this.mask;
    this.mirror = ((clean << 1) + this.salt * 2) ^ (this.mask >>> 1);
    this.checksum = this.computeChecksum(clean);
  }
}

/**
 * Computes a deterministic 64-bit-like hex digest for tamper-detection of local preferences/cache.
 */
export function computeIntegrityDigest(payload: string, contextSalt: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const combined = `${contextSalt}::${payload}::AAMOZA_GUARD_V2`;
  for (let i = 0; i < combined.length; i++) {
    const c = combined.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 2246822519) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}-${h2.toString(16).padStart(8, '0')}`;
}

export interface SignedEnvelope<T> {
  v: 2;
  data: T;
  sig: string;
}

export function wrapSignedCache<T>(data: T, namespace: string): string {
  const serialized = JSON.stringify(data);
  const sig = computeIntegrityDigest(serialized, namespace);
  const env: SignedEnvelope<T> = { v: 2, data, sig };
  return JSON.stringify(env);
}

export function unwrapSignedCache<T>(raw: string | null, namespace: string): { ok: true; data: T } | { ok: false; tampered: boolean } {
  if (!raw) return { ok: false, tampered: false };
  try {
    const parsed = JSON.parse(raw) as SignedEnvelope<T>;
    if (!parsed || parsed.v !== 2 || typeof parsed.sig !== 'string' || parsed.data === undefined) {
      return { ok: false, tampered: true };
    }
    const serialized = JSON.stringify(parsed.data);
    const expected = computeIntegrityDigest(serialized, namespace);
    if (parsed.sig !== expected) {
      return { ok: false, tampered: true };
    }
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, tampered: true };
  }
}

/**
 * Detects speed-hack / clock-multiplier anomalies (e.g., Game Booster speed multipliers)
 * by comparing wall-clock progression against high-resolution monotonic timer.
 */
export class ClockDriftDetector {
  private baseWall = Date.now();
  private basePerf = typeof performance !== 'undefined' ? performance.now() : 0;

  public reset(): void {
    this.baseWall = Date.now();
    this.basePerf = typeof performance !== 'undefined' ? performance.now() : 0;
  }

  public checkAnomaly(): { anomalous: boolean; driftRatio: number } {
    if (typeof performance === 'undefined') return { anomalous: false, driftRatio: 1 };
    const wallDelta = Math.max(1, Date.now() - this.baseWall);
    const perfDelta = Math.max(1, performance.now() - this.basePerf);
    if (wallDelta < 2000 && perfDelta < 2000) {
      return { anomalous: false, driftRatio: 1 };
    }
    const ratio = perfDelta / wallDelta;
    // Flag large speed multipliers (>2.8x) while allowing normal tab sleep (<0.3x)
    return {
      anomalous: ratio > 2.8,
      driftRatio: Number(ratio.toFixed(2)),
    };
  }
}
