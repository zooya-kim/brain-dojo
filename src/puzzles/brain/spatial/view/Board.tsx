import type { ReactNode } from 'react';
import type { BoardProps } from '../../../registry';
import type { AnswerState } from '../../common/answer';
import { ChoiceGrid, Prompt, Stage } from '../../common/view/parts';
import { heightCells } from '../cube';
import { glyphName, questionText } from '../texts';
import type { Cell3, SpatialPuzzle } from '../types';
import { DirectionLegend, ElevationGrid, GlyphCube, GlyphIcon, NetSvg, PolyCubes, TopGrid, polyBox } from './iso';
import './spatial.css';

const UNIT = 22;

/** 여러 쌓기나무 그림을 같은 크기 틀에 맞춘다 */
function commonBox(list: Cell3[][], s: number, floor?: { nx: number; ny: number }) {
  const bs = list.map((c) => polyBox(c, s, floor));
  return { w: Math.max(...bs.map((b) => b.x1 - b.x0)), h: Math.max(...bs.map((b) => b.y1 - b.y0)) };
}

export default function SpatialBoard({ rec, state, dispatch, readOnly, hintMark }: BoardProps) {
  const p = rec.puzzle as SpatialPuzzle;
  const st = state as AnswerState;
  const selected = st.value === '' ? null : Number(st.value);
  const choose = (i: number) => dispatch({ t: 'answer', value: String(i) });

  let stage = null;
  let count = 4;
  let render: (i: number) => ReactNode = () => null;
  let columns = 4;

  if (p.mode === 'opposite' || p.mode === 'fold') {
    stage = (
      <Stage className="sp-stage">
        <NetSvg net={p.net} marks={hintMark?.cells ?? (p.mode === 'opposite' ? [p.target] : [])} />
      </Stage>
    );
  }
  if (p.mode === 'opposite') {
    count = p.options.length;
    columns = 5;
    render = (i) => {
      const f = p.net[p.options[i]];
      return (
        <span className="sp-opt-glyph">
          <GlyphIcon id={f.glyph} />
          <span className="sp-opt-name">{glyphName(f.glyph)}</span>
        </span>
      );
    };
  } else if (p.mode === 'fold') {
    render = (i) => <GlyphCube net={p.net} view={p.options[i]} s={50} />;
  } else if (p.mode === 'rotate' || p.mode === 'odd') {
    const all = p.mode === 'rotate' ? [p.ref, ...p.options] : p.options;
    const box = commonBox(all, UNIT);
    if (p.mode === 'rotate') {
      stage = (
        <Stage className="sp-stage">
          <PolyCubes cells={p.ref} s={UNIT} box={box} label="기준 쌓기나무 모양" />
        </Stage>
      );
    }
    render = (i) => <PolyCubes cells={p.options[i]} s={UNIT} box={box} />;
  } else if (p.mode === 'views') {
    const floor = { nx: p.nx, ny: p.ny };
    const cells = p.options.map((h) => heightCells(h, p.ny));
    const box = commonBox(cells, UNIT, floor);
    const rows = Math.max(3, ...p.front, ...p.side);
    stage = (
      <Stage className="sp-stage">
        <div className="sp-views">
          <figure><ElevationGrid heights={p.front} rows={rows} /><figcaption>앞에서 본 모양</figcaption></figure>
          <figure><ElevationGrid heights={p.side} rows={rows} /><figcaption>오른쪽에서 본 모양</figcaption></figure>
          <figure><TopGrid top={p.top} nx={p.nx} ny={p.ny} /><figcaption>위에서 본 모양<br /><small>(아래쪽이 앞)</small></figcaption></figure>
          <figure><DirectionLegend /><figcaption>방향</figcaption></figure>
        </div>
      </Stage>
    );
    render = (i) => <PolyCubes cells={cells[i]} s={UNIT} floor={floor} box={box} />;
  }

  return (
    <div className="bp-board">
      <Prompt text={questionText(p)} />
      {stage}
      <ChoiceGrid count={count} selected={selected} onSelect={choose} render={render} readOnly={readOnly} columns={columns} />
    </div>
  );
}
