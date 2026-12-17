/** 저장 데이터 구조와 읽기/쓰기. 화면 상태와 분리된 순수 함수 위주. */
import type { LetterGrade } from '../../core/scoring';
import type { Round } from '../../core/types';
import { readItem, writeItem } from './storage';

export const STORAGE_KEY = 'brain-dojo:v1';

export interface PuzzleProgress {
  recId: string;
  type: string;
  category: string;
  status: 'active' | 'solved' | 'gaveup';
  elapsedMs: number;
  /** 공개한 힌트 단계 (감점 계산용) */
  hintLevels: number[];
  wrong: number;
  autoCandidates: boolean;
  /** 지금까지의 조작 기록. 판 상태는 이것을 다시 적용해 만든다 (되돌리기 = 마지막 조작 제거) */
  moves: unknown[];
}

export interface RoundProgress {
  round: Round;
  startedAt: number;
  current: number;
  puzzles: PuzzleProgress[];
}

export interface PuzzleResult {
  type: string;
  category: string;
  recId: string;
  elapsedMs: number;
  hintLevels: number[];
  wrong: number;
  solved: boolean;
  gaveUp: boolean;
  autoCandidates: boolean;
  score: number;
}

export interface RoundResult {
  round: Round;
  finishedAt: number;
  percent: number;
  grade: LetterGrade;
  passed: boolean;
  puzzles: PuzzleResult[];
}

/** 연습 모드 한 문제의 기록 (라운드 점수와 따로) */
export interface PracticeEntry extends PuzzleResult {
  round: Round;
  at: number;
}

/** 연습 모드에서 풀고 있는 문제 하나 (라운드 진행과 따로 저장) */
export interface PracticeProgress {
  round: Round;
  puzzle: PuzzleProgress;
}

/** 연습 기록은 최근 이만큼만 남긴다 (저장 용량) */
export const PRACTICE_LOG_MAX = 600;

export interface SaveData {
  version: 1;
  settings: { theme: 'dark' | 'light'; sound: boolean };
  unlocked: Round;
  best: Partial<Record<Round, { percent: number; grade: LetterGrade; at: number }>>;
  history: RoundResult[];
  /** 종류별 최근에 푼 문제 ID (다시 플레이할 때 다른 문제가 나오도록) */
  played: Record<string, string[]>;
  inProgress: RoundProgress | null;
  practice: PracticeProgress | null;
  practiceLog: PracticeEntry[];
  /** 마지막으로 바뀐 시각 (기기·계정 사이 병합 때 어느 쪽이 최신인지 판단) */
  savedAt?: number;
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    settings: { theme: 'dark', sound: false },
    unlocked: 1,
    best: {},
    history: [],
    played: {},
    inProgress: null,
    practice: null,
    practiceLog: [],
  };
}

/** 저장본을 읽는다. 깨졌거나 버전이 다르면 기본값과 합친다. */
export function loadSave(): SaveData {
  const raw = readItem(STORAGE_KEY);
  if (!raw) return defaultSave();
  try {
    const d = JSON.parse(raw) as Partial<SaveData>;
    if (d.version !== 1) return defaultSave();
    const base = defaultSave();
    return {
      ...base,
      ...d,
      settings: { ...base.settings, ...(d.settings ?? {}) },
      history: Array.isArray(d.history) ? d.history : [],
      played: d.played ?? {},
      inProgress: d.inProgress ?? null,
      practice: d.practice ?? null,
      practiceLog: Array.isArray(d.practiceLog) ? d.practiceLog : [],
    };
  } catch {
    return defaultSave();
  }
}

export function persist(data: SaveData): boolean {
  try {
    return writeItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    return false;
  }
}
