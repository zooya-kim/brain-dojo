/**
 * 확률·수학 템플릿 목록. 등급 = 템플릿의 tier:
 *  R1 단순 경우의 수 / R2 조건부 확률 / R3 기댓값·여사건 / R4 직관과 어긋나는 문제
 * 정답은 언제나 템플릿의 compute 가 표본공간을 모두 나열해 정확한 분수로 구한다.
 */
import { TIER1 } from './tpl1';
import { TIER2 } from './tpl2';
import { TIER3 } from './tpl3';
import { TIER4 } from './tpl4';
import type { Template } from './types';

export const TEMPLATES: Template[] = [...TIER1, ...TIER2, ...TIER3, ...TIER4];
export const templateOf = (id: string) => TEMPLATES.find((t) => t.id === id);
