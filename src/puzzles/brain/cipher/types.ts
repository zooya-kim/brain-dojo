/** 암호·글자: 예시(원문 → 암호)를 보고 규칙을 찾아 마지막 암호를 푼다. */

/** 규칙 하나. 규칙 목록은 앞에서부터 차례로 적용된다 */
export type Op =
  /** 알파벳을 k칸 뒤로 (Z 다음 A) */
  | { f: 'caesar'; k: number }
  /** A↔Z, B↔Y … */
  | { f: 'atbash' }
  /** 글자(음절) 순서 뒤집기 */
  | { f: 'reverse' }
  /** 이웃한 두 글자씩 자리 바꾸기 */
  | { f: 'swap' }
  /** 글자 → 알파벳 순서 번호 (A=1), '-' 로 잇기. 맨 마지막에만 */
  | { f: 'num' }
  /** 자리마다 다르게 밀기: i번째 글자를 k + s·i 칸 (검증용 규칙 모음에만) */
  | { f: 'pos'; k: number; s: number }
  /** 초성을 ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ 순서로 k칸 */
  | { f: 'cho'; k: number }
  /** 모음 짝 바꾸기 (m=0: ㅏ↔ㅓ ㅗ↔ㅜ ㅐ↔ㅔ ㅑ↔ㅕ ㅛ↔ㅠ, m=1: ㅏ↔ㅗ ㅓ↔ㅜ ㅑ↔ㅛ ㅕ↔ㅠ) */
  | { f: 'vowel'; m: number }
  /** 모음을 ㅏㅑㅓㅕㅗㅛㅜㅠㅡㅣ 순서로 k칸 */
  | { f: 'jung'; k: number }
  /** 받침을 (없음)ㄱㄴㄹㅁㅂㅇ 순서로 k칸 */
  | { f: 'jong'; k: number }
  /** 초성과 받침 맞바꾸기 (받침 없는 글자는 그대로) */
  | { f: 'cj' }
  /** 자모로 풀어 쓰고 순서 뒤집기. 맨 마지막에만 */
  | { f: 'jamo' };

export interface CipherPuzzle {
  lang: 'en' | 'ko';
  /** [원문, 암호] */
  examples: [string, string][];
  /** 풀어야 할 암호 */
  question: string;
  /** 출제 규칙 (힌트·해설용. 정답 유일성은 규칙 모음 전체로 따로 검사) */
  rule: Op[];
}

/** 정답 낱말 */
export type CipherSolution = string;
