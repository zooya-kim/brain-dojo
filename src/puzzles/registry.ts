/**
 * 브라우저용 퍼즐 등록부: 종류 → 모델·힌트·화면.
 * 화면(View)은 React.lazy 로 나눠 불러온다. 새 퍼즐 종류는 여기와 catalog.ts 에 등록한다.
 */
import { type ComponentType, lazy, type LazyExoticComponent } from 'react';
import type { Category, HintMark, HintProvider, PlayModel, PuzzleRecord } from '../core/types';
import { nonogramHints } from './nonogram/hints';
import { nonogramModel } from './nonogram/model';
import { sudokuHints } from './sudoku/hints';
import { sudokuModel } from './sudoku/model';
import type { BrainDef } from './brain/common/def';

export interface BoardProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rec: PuzzleRecord<any, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  dispatch(move: unknown): void;
  onUndo(): void;
  canUndo: boolean;
  hintMark: HintMark | null;
  readOnly: boolean;
}

export interface PuzzleKind {
  type: string;
  category: Category;
  nameKo: string;
  rulesKo: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: PlayModel<any, any, any, any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  hints: HintProvider<any, any, any, any>;
  View: LazyExoticComponent<ComponentType<BoardProps>>;
  /** false 면 '정답 확인'을 눌러야만 채점 (기본 true: 정답 상태가 되면 바로 완료) */
  autoCheck?: boolean;
  /** 완성 후 보여 줄 한 줄 (그림 제목 등) */
  reveal?: (rec: PuzzleRecord) => string | undefined;
}

export const KINDS: PuzzleKind[] = [
  {
    type: 'sudoku',
    category: 'sudoku',
    nameKo: '스도쿠',
    rulesKo: [
      '9×9 칸을 1~9로 채웁니다.',
      '각 행, 각 열, 굵은 선으로 나뉜 3×3 상자 안에 1~9가 한 번씩만 들어갑니다.',
      '메모 모드로 후보 숫자를 적을 수 있어요. 키보드: 방향키 이동, 1~9 입력, Shift+숫자 또는 N 키로 메모, 0·Backspace 지우기, Ctrl+Z 되돌리기.',
    ],
    model: sudokuModel,
    hints: sudokuHints,
    View: lazy(() => import('./sudoku/view/SudokuBoard')),
  },
  {
    type: 'sudokuv',
    category: 'sudoku',
    nameKo: '스도쿠 변형',
    rulesKo: [
      '9×9 칸을 1~9로 채웁니다. 각 행, 각 열, 3×3 상자 안에 1~9가 한 번씩만 들어갑니다.',
      '여기에 변형 규칙이 하나 더해집니다 (판 위에 한 줄로 보여요). 대각선: 두 대각선에도 1~9가 한 번씩. 짝홀: 회색 칸은 짝수만. 킬러: 점선 케이지 안 숫자의 합은 왼쪽 위의 수, 케이지 안에서는 숫자가 겹치지 않음.',
      '메모 모드로 후보 숫자를 적을 수 있어요. 키보드: 방향키 이동, 1~9 입력, Shift+숫자 또는 N 키로 메모, 0·Backspace 지우기, Ctrl+Z 되돌리기.',
    ],
    model: sudokuModel,
    hints: sudokuHints,
    View: lazy(() => import('./sudoku/view/SudokuBoard')),
  },
  {
    type: 'nonogram',
    category: 'nonogram',
    nameKo: '노노그램',
    rulesKo: [
      '줄 옆의 숫자는 그 줄에 연속으로 칠해진 칸 묶음의 길이를 순서대로 나타냅니다.',
      '같은 색 묶음 사이에는 빈칸이 적어도 한 칸 있습니다. 컬러 노노그램에서 색이 다른 묶음은 붙어 있을 수 있어요.',
      '칠하기/X 모드를 바꿔 가며 표시하세요. 드래그하면 한 줄을 이어서 칠할 수 있고, 마우스 오른쪽 버튼은 X입니다.',
      '확실하지 않은 칸을 시험해 보려면 ‘가정해 보기’를 누르고 칠해 보세요. 그때부터 표시한 칸은 구분되어 보이고, 틀렸으면 ‘가정 전으로 돌아가기’로 한 번에 지울 수 있어요. 맞으면 ‘이대로 남기기’를 누르세요.',
      '‘되돌리기’(Ctrl+Z)는 마지막에 한 표시부터 한 번에 하나씩 취소합니다.',
    ],
    model: nonogramModel,
    hints: nonogramHints,
    View: lazy(() => import('./nonogram/view/NonogramBoard')),
    reveal: (rec) => (rec.meta?.title ? `그림: ${rec.meta.title}` : undefined),
  },
];

// 폴더형 퍼즐: src/puzzles/{pencil,brain}/<type>/kind.ts 와 view/Board.tsx 를 자동 등록
const folderDefs = import.meta.glob<BrainDef>(['./pencil/*/kind.ts', './brain/*/kind.ts'], { eager: true, import: 'def' });
const folderViews = import.meta.glob<{ default: ComponentType<BoardProps> }>(['./pencil/*/view/Board.tsx', './brain/*/view/Board.tsx']);
for (const [path, def] of Object.entries(folderDefs)) {
  const view = folderViews[path.replace('kind.ts', 'view/Board.tsx')];
  if (!view) continue;
  KINDS.push({
    type: def.type,
    category: path.startsWith('./pencil/') ? 'pencil' : 'brain',
    nameKo: def.nameKo,
    rulesKo: def.rulesKo,
    model: def.model,
    hints: def.hints,
    View: lazy(view),
    autoCheck: def.autoCheck,
    reveal: def.reveal,
  });
}

export const kindOf = (type: string) => KINDS.find((k) => k.type === type);
