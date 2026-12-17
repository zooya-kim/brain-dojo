# 계획서 — 실력 맞춤형 단계별 논리 퍼즐 웹 게임 (가칭 "두뇌 연습실")

> 1단계(계획) 산출물. 이 문서와 `docs/difficulty.md` 초안을 확인받은 뒤 코드를 쓰기 시작합니다.

---

## 1. 폴더 구조

```
/
├─ package.json            # scripts: dev, gen, verify, test, build, preview
├─ vite.config.ts          # base 경로는 환경변수(VITE_BASE)로 — GitHub Pages / Vercel 공용
├─ tsconfig.json / tsconfig.node.json
├─ index.html              # viewport-fit=cover, 한국어 lang="ko"
├─ README.md               # 실행·배포 / 새 퍼즐 종류 추가 / 문제 풀 재생성
├─ docs/
│  ├─ difficulty.md        # 난이도 기준표 (이번에 초안 제출)
│  └─ scoring.md           # 점수 공식 (1단계 MVP에서 작성)
│
├─ scripts/                # Node 전용 (tsx로 실행). 브라우저 번들에 들어가지 않음
│  ├─ gen.ts               # npm run gen [-- --type sudoku --round 3 --count 12 --seed 42]
│  ├─ verify.ts            # npm run verify : 모든 문제 유일해 재검증 + 등급 재판정
│  └─ lib/                 # 시드 고정 RNG, JSON 입출력, 진행 로그
│
├─ src/
│  ├─ core/                # React 의존 없는 순수 TS (Node·브라우저 공용)
│  │  ├─ types.ts          # 퍼즐 공통 인터페이스 (아래 2절)
│  │  ├─ fraction.ts       # 정확한 분수 연산 (24 만들기·확률 퍼즐)
│  │  ├─ rng.ts            # 시드 고정 난수
│  │  ├─ scoring.ts        # 점수·등급(S/A/B/C) 계산
│  │  └─ config.ts         # 라운드 구성·통과 기준·감점표 (설정 파일 로더)
│  │
│  ├─ config/game.config.json   # 라운드별 문제 수, 통과 기준 70%, 감점표, 목표 시간
│  │
│  ├─ puzzles/             # 퍼즐 종류마다 폴더 하나 (같은 모양)
│  │  ├─ sudoku/
│  │  │  ├─ model.ts       # 상태·조작(Move)·정답 확인
│  │  │  ├─ validator.ts   # 백트래킹 해 개수 세기 (limit=2 → 유일성)
│  │  │  ├─ logic/         # 사람 기법만 구현한 논리 솔버
│  │  │  │  ├─ techniques/ # nakedSingle.ts, hiddenSingle.ts, pointing.ts, … xChain.ts
│  │  │  │  └─ solver.ts   # 쉬운 기법부터 한 단계씩 적용 → 풀이 기록(trace)
│  │  │  ├─ grader.ts      # trace에서 "꼭 필요한 가장 어려운 기법" → 라운드 등급
│  │  │  ├─ hints.ts       # 현재 판 → 다음 한 수 → 3단계 힌트
│  │  │  ├─ generator.ts   # Node 전용 (scripts에서만 import)
│  │  │  ├─ variants/      # diagonal.ts, killer.ts, evenOdd.ts (3단계)
│  │  │  └─ view/          # SudokuBoard.tsx, NumberPad.tsx …
│  │  ├─ nonogram/         # 같은 구조 (line solver + 모순 탐색, art/에 직접 그린 도트 그림)
│  │  ├─ pencil/<kakuro|kenken|slitherlink|nurikabe|hitori|starbattle|tents|bridges>/
│  │  ├─ brain/<matchstick|sequence|liars|logicgrid|arith24|balance|crossing|
│  │  │         sliding|spatial|cipher|probability|lateral>/
│  │  └─ registry.ts       # 종류 ID → 모듈 (뷰는 React.lazy로 지연 로딩)
│  │
│  ├─ data/                # 생성 결과 문제 풀 (커밋 대상)
│  │  ├─ sudoku.r1.json … sudoku.r4.json
│  │  ├─ nonogram.r1.json …
│  │  └─ manifest.json     # 종류·라운드별 개수, 생성기 버전, 해시
│  │
│  ├─ app/
│  │  ├─ screens/          # Home, RoundPlay, PuzzleScreen, Result, Practice, Stats, Techniques(기법 도감)
│  │  ├─ components/       # Timer, ProgressBar, RulesPanel(접기), HintPanel, ConfirmDialog …
│  │  ├─ store/            # progress.ts (localStorage, 모든 접근 try/catch, 실패 시 메모리 폴백)
│  │  ├─ router.ts         # 해시 라우팅 (GitHub Pages에서 새로고침해도 404 없음)
│  │  └─ styles/           # 디자인 토큰, 다크/라이트, Pretendard import
│  └─ main.tsx
│
└─ tests/                  # Vitest
   ├─ sudoku.techniques.test.ts   # 기법별 고정 예제 (입력 판 → 기대 소거)
   ├─ nonogram.linesolver.test.ts
   ├─ pool.uniqueness.test.ts     # src/data의 모든 문제 유일해 재검증
   ├─ pool.grade.test.ts          # 모든 문제의 등급 = 소속 라운드 기준
   ├─ scoring.test.ts
   └─ storage.test.ts             # localStorage 실패해도 동작
```

**핵심 설계**: 솔버·검증기·등급 판정은 `src/core`, `src/puzzles/*/{logic,validator,grader}`에 순수 TS로 두고 **Node 스크립트와 브라우저가 같은 코드를 씁니다.** 무거운 생성(generator)은 Node에서만 import하므로 번들에 들어가지 않고, 브라우저는 "현재 판의 다음 한 수"(가벼운 계산)만 돌립니다.

---

## 2. 퍼즐 공통 인터페이스

```ts
// src/core/types.ts
export type Round = 1 | 2 | 3 | 4;
export type Category = 'sudoku' | 'nonogram' | 'pencil' | 'brain';

/** 문제 풀(JSON)에 저장되는 한 문제 */
export interface PuzzleRecord<P = unknown, S = unknown> {
  id: string;                 // 'sudoku-r3-007'
  type: string;               // 'sudoku', 'sudoku.killer', 'kakuro', 'matchstick' …
  round: Round;
  puzzle: P;                  // 단서
  solution: S;                // 유일한 정답
  grade: GradeResult;         // 생성 시 판정 결과 (verify가 재계산해 대조)
  explanation?: string;       // 포기 시 공개할 해설
  accept?: string[];          // 자유 입력형 정답 허용 목록 (암호 등)
  authoredHints?: [Hint1, Hint2, Hint3]; // 솔버 힌트가 불가능한 유형만
  meta?: { title?: string; source: 'generated' | 'authored'; seed?: number };
}

export interface GradeResult {
  tier: Round;                // 어느 라운드에 속하는가
  hardest: string;            // 꼭 필요한 가장 어려운 기법 ID ('xwing', 'contradiction-2' …)
  techniqueCounts: Record<string, number>;
  score: number;              // 같은 라운드 안 정렬용 세부 점수
}

// ── 생성 (Node 전용) ─────────────────────────
export interface Generator<P, S> {
  /** 후보 하나를 만든다. 실패하면 null — gen.ts가 재시도 */
  generate(round: Round, rng: Rng): { puzzle: P; solution: S } | null;
}

// ── 검증 (공용) ──────────────────────────────
export interface Validator<P, S> {
  /** 해 개수를 limit까지만 센다. 유일성 = countSolutions(p, 2) === 1 */
  countSolutions(puzzle: P, limit: number): number;
  isSolution(puzzle: P, candidate: S): boolean;
}

// ── 등급 판정 (공용) ─────────────────────────
export interface Grader<P> {
  /** 사람 기법만 쓰는 논리 솔버로 풀어 보고 등급을 매긴다.
   *  기법 목록 밖이 필요하면 null → 문제 풀에서 탈락 */
  grade(puzzle: P): GradeResult | null;
}

// ── 플레이 상태 (공용) ───────────────────────
export interface PlayModel<P, S, State, Move> {
  init(rec: PuzzleRecord<P, S>): State;
  apply(state: State, move: Move): State;     // 순수 함수 → 되돌리기 스택은 공용 훅이 관리
  check(rec: PuzzleRecord<P, S>, state: State): CheckResult;
  serialize(state: State): unknown;           // 라운드 중간 저장용
  deserialize(raw: unknown): State;
}
export interface CheckResult { complete: boolean; correct: boolean; wrongCells?: CellRef[] }

// ── 힌트 (공용) ──────────────────────────────
export interface HintProvider<P, S, State> {
  /** 1) 판에 틀린 값이 있으면 그것부터  2) 아니면 논리 솔버의 다음 한 수 */
  next(rec: PuzzleRecord<P, S>, state: State): Hint | null;
}
export interface Hint {
  level1: { text: string; highlight: Region[] };               // 어디를 볼지
  level2: { text: string; techniqueId?: string };              // 어떤 기법인지 → 도감 링크
  level3: { text: string; effects: Effect[]; highlight: Region[] }; // 실제 추론 (지울 후보·채울 칸)
  kind: 'mistake' | 'deduction';
}

// ── 렌더러 (브라우저) ────────────────────────
export interface RendererProps<P, S, State, Move> {
  record: PuzzleRecord<P, S>;
  state: State;
  dispatch(move: Move): void;
  hintOverlay?: Hint['level1' | 'level3'];   // 힌트 강조 표시
  readOnly?: boolean;                        // 포기 후 정답 공개
}

// ── 모듈 등록 ────────────────────────────────
export interface PuzzleModule<P, S, State, Move> {
  type: string; category: Category;
  nameKo: string; rulesKo: string;           // 접고 펼 수 있는 규칙 설명
  validator: Validator<P, S>;
  grader: Grader<P> | null;                  // 기계 등급이 불가능하면 null
  model: PlayModel<P, S, State, Move>;
  hints: HintProvider<P, S, State> | 'authored';
  Renderer: React.LazyExoticComponent<React.ComponentType<RendererProps<P, S, State, Move>>>;
}
```

**문제 풀 파이프라인** (`npm run gen`):
`generator.generate` → `validator.countSolutions(p,2) === 1` → `grader.grade(p)` → 등급이 목표 라운드와 일치할 때만 채택 → 중복 제거 → `src/data/<type>.r<N>.json`.
`npm run verify`와 `npm run test`가 저장된 모든 문제에 대해 유일해·등급을 **다시** 계산해 대조합니다.

---

## 3. 화면·저장·점수 요약

- **라우팅**: 해시 라우터 (`#/round/2`) — 정적 호스팅에서 새로고침 안전.
- **저장**: `localStorage['brain-dojo:v1']` 하나에 `{ unlockedRound, bestScores, history[], inProgressRound? }`. 모든 읽기/쓰기 try/catch, 실패 시 메모리 저장으로 계속 진행하고 작은 안내만 표시. 스키마 버전 필드로 이후 마이그레이션.
- **라운드 중간 저장·이어하기** (확정 — 라운드 2~4는 한 번에 끝내기 어려운 분량이므로 필수 기능):
  - **저장 내용** (`inProgressRound`): 라운드 번호, 출제된 문제 ID 목록(이어할 때 같은 문제가 나옴), 현재 문제 위치, 문제별 `{ 판 상태(serialize), 되돌리기 기록(최근 200수), 누적 시간, 힌트 사용 내역, 오답 횟수, 후보 자동 채우기 사용 여부, 상태(진행 중/정답/포기) }`, 라운드 시작 시각.
  - **저장 시점**: 칸 입력 후 0.5초 디바운스, 문제 이동, 힌트·정답 확인 직후, 화면이 숨겨질 때(`visibilitychange`·`pagehide` — iPhone 사파리는 `beforeunload`가 안정적이지 않음).
  - **타이머**: 화면이 보일 때만 흐름. 탭 전환·앱 전환·잠금 화면이면 멈추고, 이어하면 누적 시간부터 다시 셈. 점수의 시간 감점은 이 "실제 푼 시간" 기준.
  - **시작 화면**: 진행 중인 라운드 카드에 "이어하기 · 7/13문제 · 52분" 표시. "처음부터 다시"는 확인 대화상자를 거친 뒤 기존 진행을 버림.
  - 진행 중 라운드는 한 번에 하나. 연습 모드(4단계)의 진행 중 문제는 따로 1개 저장.
  - **안전장치**: 문제 풀을 다시 생성해 저장된 문제 ID가 사라졌으면 그 진행만 폐기하고 안내. 저장이 실패하면 메모리에서 계속 진행하고 "이 기기에 저장되지 않아요" 표시.
- **점수 (문제당 100점, 초안)**:
  - 정답이 아니면(포기) 0점.
  - 시간: 목표 시간 이내 감점 없음 → 목표의 2배까지 선형으로 최대 −25.
  - 힌트: 1단계 −4, 2단계 −8, 3단계 −12 (문제당 힌트 감점 상한 −50).
  - 오답 제출: 회당 −5 (상한 −20).
  - 후보 자동 채우기: 감점 없음, 기록에만 남김.
  - 라운드 점수 = 문제 점수 평균(%). 통과 70%. 등급 S ≥ 90, A ≥ 80, B ≥ 70, C < 70.
  - 모두 `game.config.json`에서 조정.
- **디자인**: 다크 기본(짙은 남색 계열 배경), 포인트 색 2개(스튜디오 조명 느낌의 앰버 + 정답/진행용 시안), 라이트 모드 토글. Pretendard는 npm 패키지에서 dynamic-subset CSS를 import해 자체 호스팅. 숫자·타이머 `tabular-nums`. 효과음 기본 끔.
- **모바일**: 세로 레이아웃, 칸 최소 터치 영역 확보(9×9 스도쿠는 화면 폭 기준 ~38px), 노노그램은 칠하기/X 모드 토글 + 핀치 확대·스크롤, iOS 확대 방지(입력 글꼴 16px 이상), safe-area 여백.

---

## 4. 단계별 범위 (요청서 순서 그대로)

| 단계 | 내용 | 끝날 때 확인 |
|---|---|---|
| 1. 계획 | 이 문서 + `docs/difficulty.md` 초안 | 사용자 확인 |
| 2. MVP | 라운드 진행·점수·결과·저장, 스도쿠(클래식)·노노그램(흑백+컬러) 생성/검증/등급/힌트, 기법 도감 | test·build 통과, 라운드 1~4 통주행 |
| 3. 두뇌 예능형 | D의 12개 유형 전체 | 〃 |
| 4. 펜슬 + 변형 | C의 8종, 스도쿠 대각선·킬러·짝홀 | 〃 |
| 5. 마무리 | 연습 모드, 기록 화면, 모바일 다듬기, 배포 설정, README | 〃 (완료) |

단계마다 "라운드별 한 문제 직접 풀기"는 ① 논리 솔버의 풀이 기록을 사람이 읽을 수 있는 형태로 뽑아 기법 순서를 검토하고 ② 브라우저에서 실제로 끝까지 입력해 정답 처리·힌트·점수가 맞는지 확인하는 방식으로 하겠습니다.
