/** 한국어 조사 도우미 */

/** 숫자 뒤 조사 (영·일·삼·육·칠·팔은 받침 있음) */
const BATCHIM_DIGIT = new Set([0, 1, 3, 6, 7, 8]);

/** josaD(7,'이','가') → '7이' */
export function josaD(d: number, withBatchim: string, without: string): string {
  return `${d}${BATCHIM_DIGIT.has(Math.abs(d) % 10) ? withBatchim : without}`;
}

/** 영문 글자를 한국어로 읽을 때 받침이 있는 것 (L·M·N·R 등) */
const BATCHIM_LATIN = new Set(['l', 'm', 'n', 'r']);

/**
 * 단어의 마지막 소리에 받침이 있는가.
 * 한글 음절, 숫자, 영문 글자(읽는 소리 기준)를 다룬다. 괄호·문장부호는 건너뛴다.
 */
export function hasBatchim(word: string): boolean {
  const s = word.replace(/[\s)\]}'"’”.,!?·…]+$/u, '');
  const ch = s[s.length - 1];
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return BATCHIM_DIGIT.has(Number(ch));
  if (/[a-z]/i.test(ch)) return BATCHIM_LATIN.has(ch.toLowerCase());
  // 한글 자모 단독(ㄱ, ㅏ …): 자음 이름은 모두 받침이 있고(기역·니은…), 모음은 없다
  if (code >= 0x3131 && code <= 0x314e) return true;
  return false;
}

/** 받침 유무에 맞는 조사를 붙인다. josa('사과', '을', '를') → '사과를' */
export function josa(word: string, withBatchim: string, without: string): string {
  return `${word}${hasBatchim(word) ? withBatchim : without}`;
}

/** '으로/로': ㄹ 받침은 '로' */
export function josaRo(word: string): string {
  const s = word.trim();
  const code = s.charCodeAt(s.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 8) return `${word}로`;
  return josa(word, '으로', '로');
}
