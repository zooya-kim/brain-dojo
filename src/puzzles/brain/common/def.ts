/**
 * 두뇌 퍼즐 종류 하나의 정의. 각 종류 폴더의 kind.ts 가 `export const def: BrainDef` 를 내보내면
 * 브라우저(registry)·스크립트(gen/verify)·테스트가 자동으로 찾아 쓴다.
 *
 *   src/puzzles/brain/<type>/kind.ts        — def (순수 TS, React·generator import 금지)
 *   src/puzzles/brain/<type>/generator.ts   — export const make: Maker (Node 스크립트 전용)
 *   src/puzzles/brain/<type>/view/Board.tsx — export default 화면 (BoardProps)
 */
import type { Grader, HintProvider, PlayModel, PuzzleRecord, Validator } from '../../../core/types';

export interface BrainDef {
  /** 폴더 이름과 같아야 한다 (문제 풀 파일 이름: src/data/<type>.r1.json) */
  type: string;
  nameKo: string;
  rulesKo: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  validator: Validator<any, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  grader: Grader<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: PlayModel<any, any, any, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  hints: HintProvider<any, any, any, any>;
  /**
   * true: 판이 정답 상태가 되는 순간 바로 '정답' 처리 (슬라이딩, 강 건너기처럼 상태가 곧 답인 것).
   * false: '정답 확인'을 눌러야 채점 (답을 입력·선택하는 것 — 찍어 보기로 맞히는 것을 막는다).
   */
  autoCheck: boolean;
  /** 다 푼 뒤 한 줄 (선택) */
  reveal?: (rec: PuzzleRecord) => string | undefined;
}
