# 두뇌 연습실

혼자 연습하는 단계별 논리 퍼즐 웹 게임. 라운드 4개(하·중·상·최상)를 차례로 통과하는 구조이고, 모든 문제는 **해가 하나뿐**이며 **사람이 쓰는 추론 기법 솔버**로 난이도를 매깁니다. 정적 사이트라 서버가 필요 없습니다.

현재 단계: **4단계(마무리) — 연습 모드·기록 화면·모바일·배포 설정** 까지 완료. 한 라운드 = 스도쿠 2(클래식 1 + 클래식/변형 1) · 노노그램 2 · 연필 퍼즐 3 · 두뇌 퍼즐 6.
- 1단계: 라운드 진행·점수·결과·저장·이어하기, 스도쿠·노노그램(논리 솔버, 3단계 힌트), 스도쿠 기법 도감.
- 2단계: 성냥개비, 수열·규칙(행렬 포함), 참말·거짓말, 논리 그리드, 숫자 연산(24), 저울·동전, 강 건너기, 슬라이딩 퍼즐, 라이트 아웃, 공간 지각, 암호·글자(한글 자모), 확률·수학.
- 3단계: 연필 퍼즐 카쿠로, 켄켄, 슬리더링크, 누리카베, 히토리, 스타 배틀, 텐트, 브릿지 — 사람 기법 솔버(P1 기본 → P2 중급 → P3 고급 → P4 가정)로 등급, 판 상태를 보고 주는 3단계 힌트. 스도쿠 변형(대각선·짝홀·킬러, 유형 `sudokuv`).
- 4단계: **연습 모드**(`#/practice` — 종류·난이도를 골라 한 문제씩, 라운드와 따로 1문제 이어하기), **기록**(`#/stats` — 라운드 결과와 연습을 합쳐 종류별 평균 시간·힌트·점수와 추이), 모바일 다듬기(두 번 탭 확대 방지, 홈 화면 아이콘), GitHub Pages·Vercel 배포 설정.

문제를 번호로 골라 점검하려면 `#/play` 로 들어가세요 (종류 → 라운드 → 번호, 기록에는 남지 않음). 보통은 연습 모드를 쓰면 됩니다.

## 실행

Node 22.12 이상이 필요합니다 (Vitest 5 기준).

```powershell
npm install
npm run dev        # http://localhost:5173
npm run test       # 솔버 단위 테스트 + 모든 문제의 유일해·등급 재확인 + 힌트만으로 끝까지 풀기
npm run build      # (prebuild: 문제 풀 확인·검증) → 타입 검사 → dist/ 생성
npm run preview    # 빌드 결과 미리 보기
```

## 배포

결과물은 `dist/` 의 정적 파일뿐입니다. 파일 경로를 상대 경로(`./`)로 빌드하고 화면 이동은 해시(`#/round/1`)로 하므로, 어느 하위 경로에 올려도 그대로 동작하고 새로고침해도 404가 나지 않습니다.

- **GitHub Pages**: `.github/workflows/deploy.yml` 이 들어 있습니다.
  1. 이 폴더를 GitHub 저장소에 올립니다 (`main` 브랜치).
  2. 저장소 **Settings → Pages → Source** 를 **GitHub Actions** 로 바꿉니다.
  3. 이후 `main` 에 push 할 때마다 테스트 → 빌드(문제 검증 포함) → `https://아이디.github.io/저장소/` 배포가 자동으로 됩니다.
- **Vercel**: 저장소를 가져오기만 하면 됩니다. `vercel.json` 에 빌드 명령(`npm run build`)과 출력 폴더(`dist`)가 들어 있습니다.
- 직접 올릴 때: `npm run build` 후 `dist/` 폴더 내용을 아무 정적 호스팅에 올리면 됩니다.

홈 화면 아이콘은 `public/` 에 있고, 그림을 바꾸려면 `scripts/make-icons.mjs` 를 고친 뒤 `npm run icons` 를 실행합니다.

## 저장

진행 상황은 브라우저 `localStorage` 의 `brain-dojo:v1` 키 하나에 저장합니다.
라운드 도중 입력할 때마다(0.4초 디바운스), 화면을 숨기거나 닫을 때 저장되므로 새로고침·앱 전환 후 **같은 문제·같은 판·같은 시간**에서 이어집니다. 타이머는 화면이 보일 때만 흐릅니다.
연습 모드는 라운드와 별개로 풀던 문제 1개를 저장하고, 끝낸 연습 문제는 최근 600개까지 기록(`practiceLog`)에 남습니다. 연습은 라운드 잠금·최고 기록에 영향을 주지 않습니다.
저장이 막힌 환경(사생활 보호 모드, 용량 초과)에서는 메모리로 계속 진행하고 상단에 "이 기기에 저장되지 않아요"를 띄웁니다.

## 계정 저장 (Google·카카오·네이버 간편 로그인)

로그인과 기록 보관은 Supabase 가 맡고, 사이트는 그대로 GitHub Pages 에서 돌아갑니다.
코드는 들어 있지만 `src/config/cloud.config.json` 이 비어 있는 동안은 꺼져 있습니다(로그인 메뉴가 안 보이고 지금처럼 이 기기에만 저장).
설정 방법은 [docs/account-setup.md](docs/account-setup.md), DB 구조는 `supabase/schema.sql`.

- 로그인하면 이 기기 기록과 계정 기록을 합쳐 양쪽에 저장 (`src/app/store/merge.ts`)
- 로그인한 동안 15초 간격·화면을 떠날 때 업로드, 돌아올 때 다른 기기 변경 반영 (`src/app/cloud/`)
- 여러 탭: 다른 탭이 저장하면 그 내용을 받아 와서 오래된 탭이 새 기록을 덮어쓰지 않음

## 문제 풀 다시 만들기

문제는 브라우저가 아니라 빌드 전에 Node 스크립트가 만들어 `src/data/*.json` 에 넣습니다. 시드가 고정이라 같은 명령은 같은 결과를 냅니다.

```powershell
npm run gen                                          # 부족한 풀만 채움 (종류·라운드별 12개)
npx tsx scripts/gen.ts --type nonogram --round 4 --fresh   # 해당 풀을 버리고 새로 생성
npx tsx scripts/gen.ts --type sudoku --count 20 --seed 7   # 개수·시드 지정
npm run verify                                       # 모든 풀의 유일해·정답·등급 재확인
```

생성한 문제는 마지막에 ① 해가 하나뿐인지 ② 저장된 정답과 같은지 ③ 다시 매긴 등급이 라운드와 같은지 확인한 뒤에만 풀에 들어갑니다. 풀을 새로 만들면 진행 중인 라운드의 문제 ID가 사라질 수 있는데, 그때는 저장된 진행을 버리고 안내합니다.
난이도 기준표는 [`docs/difficulty.md`](docs/difficulty.md) 에 있습니다.

## 새 퍼즐 종류 추가하기

1. `src/puzzles/<종류>/` 에 순수 TypeScript로 작성 (`src/core/types.ts` 의 인터페이스):
   - `validator.ts` — `Validator`: 해의 개수 세기(유일성), 정답 확인
   - `logic/` + `Grader` — 사람 기법 솔버로 필요한 가장 어려운 기법 → 단계(1~4)
   - `generator.ts` — `Generator`: 라운드별 후보 생성 (Node 스크립트에서만 import)
   - `model.ts` — `PlayModel`: 초기 상태, 조작 적용, 정답 확인, 정답 상태
   - `hints.ts` — `HintProvider`: 틀린 곳 먼저, 아니면 솔버의 다음 한 수를 3단계로
   - `view/<이름>Board.tsx` — `BoardProps` 를 받는 화면
2. `src/puzzles/catalog.ts`(스크립트·테스트용)와 `src/puzzles/registry.ts`(화면용)에 등록. 규칙 설명(`rulesKo`)도 여기에.
3. `scripts/gen.ts` 의 생성기 목록에 추가하고 `npm run gen -- --type <종류>`.
4. `tests/` 에 솔버 단위 테스트와 "힌트만으로 끝까지 풀기" 테스트 추가. 라운드 구성 개수는 `src/config/game.config.json` 의 `composition` 에서 정합니다.

### 두뇌·연필 퍼즐 종류 추가하기 (더 간단한 방법)

`src/puzzles/brain/<종류>/`(두뇌) 또는 `src/puzzles/pencil/<종류>/`(연필) 폴더 하나로 끝납니다. 분류는 폴더 위치로 정해집니다. 등록은 자동입니다(화면은 `import.meta.glob`, 스크립트는 폴더 검색).

- `kind.ts` — `export const def: BrainDef` (`common/def.ts`). `type` 은 폴더 이름과 같아야 하고, React·생성기를 import 하지 않습니다.
- `generator.ts` — `export const make: Maker`. 주어진 `rng` 만 쓰고, 부적합한 후보는 `null`.
- `view/Board.tsx` — `BoardProps` 를 받는 기본 내보내기 화면.
- 답을 입력·선택하는 퍼즐은 `common/answer.ts` 의 `answerModel` · `fixedHints` 를 쓰고 `autoCheck: false` (정답 확인 버튼을 눌러야 판정, 오답 감점).
- 어떤 맞는 답이든 인정하는 퍼즐(24, 강 건너기, 슬라이딩, 라이트 아웃, 저울)은 `countSolutions` 가 "제한 안에 풀 수 있음"을 1로 돌려줍니다.

## 설정

`src/config/game.config.json`: 라운드 이름, 종류별 문제 수, 통과 기준(기본 70%), 종류·라운드별 목표 시간, 감점(시간 최대 −25 / 힌트 단계별 −4·−8·−12, 상한 −50 / 오답 −5, 상한 −20), 등급 경계(S 90 · A 80 · B 70).

## 폴더

```
scripts/          문제 생성·검증 (Node)
src/core/         공통 타입·설정·점수·난수
src/puzzles/      퍼즐별 논리(솔버·생성·모델·힌트)와 화면
src/app/          화면, 저장, 라운드 구성
src/data/         생성된 문제 풀 (JSON)
public/           아이콘·웹 앱 매니페스트
tests/            Vitest
docs/             난이도 기준표, 계정 설정 안내
supabase/         계정 저장용 DB 스키마, 네이버 사용자 정보 중계 함수
```
