/**
 * Pure speech-to-text cleanup, deduplication, formatting, and timer helpers.
 */

const FILLER_WORD_REGEX =
  /,\s*(?:u+m+|u+h+|e+r+m?|a+h+|h+m+m+)\s*,|(?:^|(?<=[\s,;:.!?—-]))(?:u+m+|u+h+|e+r+m?|a+h+|h+m+m+)(?:\s*,\s*|\s+(?=[,;.!?—-]))|(?<=^|[\s,;:.!?—-])(?:u+m+|u+h+|e+r+m?|h+m+m+)(?=$|[\s,;:.!?—-])/gi;

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
}

/**
 * Strips common verbal hesitation fillers ("um", "uh", "er", "erm", "hmm")
 * while keeping real words ("umbrella", "earth", "her", "ahead") intact.
 */
export function stripFillerWords(text: string): string {
  if (!text) return "";

  let cleaned = text.replace(FILLER_WORD_REGEX, " ");

  cleaned = cleaned
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([,;:])\s*\1+/g, "$1")
    .replace(/^\s*[,;:\-–—]+\s*/, "")
    .replace(/\s+[,;:]\s*$/g, "")
    .replace(/,\s*([.!?])/g, "$1")
    .trim();

  return polishUtterancePunctuation(cleaned);
}

/**
 * Cleans punctuation spacing and ensures natural sentence-start capitalization.
 */
export function polishUtterancePunctuation(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";

  let out = trimmed
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([.!?])([A-Za-z])/g, "$1 $2");

  // Capitalize standalone "i" pronoun safely
  out = out.replace(/(^|\s)i(?=($|\s|['’.,!?]))/g, "$1I");

  // Capitalize first letter of the utterance and after . ! ?
  out = out.replace(/(^|[.!?]\s+)([a-z])/g, (_m, prefix: string, ch: string) => {
    return `${prefix}${ch.toUpperCase()}`;
  });

  return out;
}

/**
 * Joins two speech segments while eliminating every known streaming
 * duplication pattern:
 *  1. Cumulative prefix re-emissions (common on Android Chrome)
 *  2. Verbatim repeated final chunks
 *  3. Overlapping tail-to-head phrases across pauses/restarts
 *
 * Internal repeated words inside a single chunk (e.g. "very very") are preserved.
 */
export function mergeTranscriptSegments(existing: string, incoming: string): string {
  const left = existing.trim().replace(/\s+/g, " ");
  const right = incoming.trim().replace(/\s+/g, " ");
  if (!right) return left;
  if (!left) return right;

  const leftWords = left.split(" ");
  const rightWords = right.split(" ");
  const leftNorm = leftWords.map(normalizeToken);
  const rightNorm = rightWords.map(normalizeToken);

  const lLen = leftNorm.length;
  const rLen = rightNorm.length;

  // Guard against punctuation-only segments
  if (rightNorm.every((t) => !t)) return left;
  if (leftNorm.every((t) => !t)) return right;

  // 1. Exact duplicate or tail already contains the incoming chunk verbatim
  if (rLen <= lLen) {
    let tailMatches = true;
    for (let i = 0; i < rLen; i++) {
      if (leftNorm[lLen - rLen + i] !== rightNorm[i]) {
        tailMatches = false;
        break;
      }
    }
    if (tailMatches) {
      return left;
    }
  }

  // 2. Cumulative replacement: incoming chunk re-emits all of `left` plus new words
  if (rLen > lLen) {
    let prefixMatches = true;
    for (let i = 0; i < lLen; i++) {
      if (rightNorm[i] !== leftNorm[i]) {
        prefixMatches = false;
        break;
      }
    }
    if (prefixMatches) {
      return right;
    }
  }

  // 3. Longest suffix-of-left === prefix-of-right overlap (handles restart stutters)
  const maxOverlap = Math.min(lLen, rLen);
  for (let overlap = maxOverlap; overlap >= 1; overlap--) {
    let matches = true;
    for (let i = 0; i < overlap; i++) {
      const a = leftNorm[lLen - overlap + i];
      const b = rightNorm[i];
      if (!a || !b || a !== b) {
        matches = false;
        break;
      }
    }
    if (matches) {
      const remainder = rightWords.slice(overlap);
      return remainder.length > 0 ? `${left} ${remainder.join(" ")}` : left;
    }
  }

  // 4. Recent-tail duplicate check for multi-word phrases
  if (rLen >= 2 && lLen >= rLen) {
    const searchStart = Math.max(0, lLen - 16);
    for (let start = lLen - rLen; start >= searchStart; start--) {
      let exact = true;
      for (let i = 0; i < rLen; i++) {
        if (leftNorm[start + i] !== rightNorm[i]) {
          exact = false;
          break;
        }
      }
      if (exact) {
        return left;
      }
    }
  }

  return `${left} ${right}`;
}

/**
 * Joins pre-existing typed draft text with newly dictated speech cleanly.
 */
export function joinBaseAndDictation(base: string, dictation: string): string {
  const b = base.trimEnd();
  const d = dictation.trim();
  if (!b) return d;
  if (!d) return b;
  return `${b} ${d}`;
}

/**
 * Formats seconds into M:SS for the live recording timer.
 */
export function formatElapsedTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
