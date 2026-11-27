// The tap-to-fill "word bank" for fill-in-the-blank work on touch screens: the right
// answers plus plausible distractors as tappable tokens. Kept pure (no React) so the
// Node content scripts could reuse it if they ever need to.

/**
 * Extra tokens that make believable wrong answers. Chosen to be near-misses of the
 * vocabulary each lesson family teaches (mut vs reference, ownership methods, integer
 * types), so a wrong pick teaches something, not just noise.
 */
const POOL: string[] = [
  "mut",
  "let mut",
  "&str",
  "String",
  "copy()",
  "clone()",
  "to_owned()",
  "unwrap()",
  "expect()",
  "push()",
  "insert()",
  "remove()",
  "len()",
  "count()",
  "is_empty()",
  "chars()",
  "lines()",
  "split()",
  "collect()",
  "map()",
  "filter()",
  "rev()",
  "sort()",
  "sum()",
  "Some",
  "None",
  "Ok",
  "Err",
  "match",
  "while",
  "loop",
  "in",
  "iter()",
  "Vec::new()",
  "Vec<i32>",
  "&mut self",
  "self",
  "impl",
  "trait",
  "fn",
  "return",
  "async",
  "await",
  "u8",
  "i64",
  "usize",
  "f32",
  "bool",
  "{}",
  "{:?}",
  "{name}",
];

/** Deterministic shuffle (mulberry32) so one key always gives the same token order. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  let t = seed >>> 0;
  const rand = () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A small hash of a string, used to derive a stable seed from the exercise id. */
function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type TokenSource = { answer: string; accept?: string[] };

/**
 * The tokens to show for one fill exercise: every accepted answer of every blank (so the
 * learner can fill all blanks from the bank), plus distractors, shuffled.
 *
 * - `extra` feeds distractors the caller knows are meaningful (same step's vocabulary).
 * - `max` keeps the bank tappable on a phone: 8 tokens fit two rows on a 360px screen.
 */
export function wordBankTokens(blanks: TokenSource[], key: string, max = 10, extra: string[] = []): string[] {
  const answers = blanks.flatMap((b) => (b.accept?.length ? b.accept : [b.answer]).map((a) => a.trim())).filter(Boolean);
  const wanted = Math.max(0, max - answers.length);
  const distractors: string[] = [];
  for (const t of seededShuffle([...new Set([...extra, ...POOL])], hashString(key))) {
    if (distractors.length >= wanted) break;
    if (!answers.includes(t) && !distractors.includes(t) && t.length <= 16) distractors.push(t);
  }
  return seededShuffle([...new Set([...answers, ...distractors])], hashString(key + "order"));
}

/**
 * Tokenize a predict-the-output answer into tappable pieces: the words and numbers it
 * prints, one token per chunk. Punctuation keeps its place inside a chunk, spaces are part
 * of the token, and newlines stay their own token so the learner can build multi-line
 * output. A long tail collapses into one final token so the bank stays phone-sized.
 */
export function outputTokens(answer: string, max = 12): string[] {
  const text = String(answer);
  const chunks = text.split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (let i = 0; i < chunks.length; i++) {
    if (tokens.length >= max - 1) {
      tokens.push(chunks.slice(i).join(" "));
      return tokens;
    }
    const glue = i < chunks.length - 1 ? (text.includes(chunks[i] + "\n") ? "\n" : " ") : "";
    tokens.push(chunks[i] + glue);
  }
  return tokens;
}

/**
 * Wrong-but-believable pieces for a predict-the-output bank. They mirror what the real
 * answer is made of (same kind of token: numbers, words, escapes) so picking them produces
 * a plausible but failing answer, the same lesson a typed mistake teaches.
 */
const OUTPUT_DISTRACTORS = [
  "0",
  "1",
  "42",
  "-1",
  "true",
  "false",
  "None",
  "Some",
  "Ok",
  "Err",
  "\"\"",
  "[]",
  "()",
  "panic!",
  "\n",
  " ",
  "dead",
  "None\n",
];

/**
 * A predict-the-output bank: the answer's own tokens plus distractors of the same kinds,
 * shuffled. Distractors never equal an answer token, so every extra tile is a real
 * wrong option, and there are always some.
 */
export function outputBankTokens(answer: string, key: string, max = 12): string[] {
  const tokens = outputTokens(answer, max);
  const room = Math.max(3, 8 - tokens.length);
  const candidates = seededShuffle(OUTPUT_DISTRACTORS.filter((t) => !tokens.includes(t) && !tokens.includes(t.trim())), hashString(key + "d"));
  return seededShuffle([...tokens, ...candidates.slice(0, room)], hashString(key + "o"));
}