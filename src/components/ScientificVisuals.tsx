import React from 'react';
import {
  E2EPactStep,
  RelianceVerdict,
  TENSION_AXES,
  TensionAxis,
  TensionVector,
  VERDICT_ORDER,
} from '../core/types';

export function verdictTextTone(v: RelianceVerdict): string {
  switch (v) {
    case RelianceVerdict.RELY:
      return 'text-emerald-400';
    case RelianceVerdict.RELY_ON_RECORDS:
      return 'text-cyan-400';
    case RelianceVerdict.SUPERSEDED:
    case RelianceVerdict.NOT_DONE:
    case RelianceVerdict.WAITING:
      return 'text-amber-400';
    case RelianceVerdict.DO_NOT_RELY:
      return 'text-rose-400';
  }
}

interface TensionRadarProps {
  tensions: TensionVector;
  selectedAxis: TensionAxis;
  onSelectAxis: (axis: TensionAxis) => void;
}

const AXIS_SHORT: Record<TensionAxis, string> = {
  FRAGILITY: 'FRAGILITY',
  INCOMPLETENESS: 'INCOMPLETE',
  CONTRADICTION: 'CONTRADICT',
  UNREALIZED_POSSIBILITY: 'UNREALIZED',
  MONOCULTURE: 'MONOCULTURE',
};

export const TensionRadarSvg: React.FC<TensionRadarProps> = ({
  tensions,
  selectedAxis,
  onSelectAxis,
}) => {
  const cx = 180;
  const cy = 155;
  const radius = 104;
  const rings = [0.25, 0.5, 0.75, 1.0];

  const pointAt = (index: number, value: number) => {
    const angle = (Math.PI * 2 * index) / TENSION_AXES.length - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius * value,
      y: cy + Math.sin(angle) * radius * value,
      angle,
    };
  };

  const dataPolygon = TENSION_AXES.map((axis, i) => {
    const p = pointAt(i, Math.min(1, Math.max(0.04, tensions[axis])));
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg
      viewBox="0 0 360 310"
      className="w-full h-auto max-h-[300px] select-none"
      role="img"
      aria-label="5D Tension Vector Radar"
    >
      {rings.map((r) => {
        const pts = TENSION_AXES.map((_, i) => {
          const p = pointAt(i, r);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={r}
            points={pts}
            fill="none"
            stroke="#1E293B"
            strokeWidth={r === 1 ? 1.2 : 0.8}
          />
        );
      })}

      {TENSION_AXES.map((axis, i) => {
        const edge = pointAt(i, 1);
        const labelPos = pointAt(i, 1.24);
        const isSelected = axis === selectedAxis;
        return (
          <g
            key={axis}
            onClick={() => onSelectAxis(axis)}
            className="cursor-pointer"
          >
            <line
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              stroke={isSelected ? '#06B6D4' : '#1E293B'}
              strokeWidth={isSelected ? 1.5 : 1}
            />
            <text
              x={labelPos.x}
              y={labelPos.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className={`font-mono text-[9px] transition-colors ${
                isSelected ? 'fill-cyan-300 font-semibold' : 'fill-slate-400 hover:fill-slate-200'
              }`}
            >
              {AXIS_SHORT[axis]}
            </text>
            <text
              x={labelPos.x}
              y={labelPos.y + 12}
              textAnchor="middle"
              dominantBaseline="middle"
              className="font-mono text-[9px] fill-slate-500 tabular-nums"
            >
              {tensions[axis].toFixed(2)}
            </text>
          </g>
        );
      })}

      <polygon
        points={dataPolygon}
        fill="rgba(6, 182, 212, 0.16)"
        stroke="#06B6D4"
        strokeWidth={1.8}
      />

      {TENSION_AXES.map((axis, i) => {
        const p = pointAt(i, Math.min(1, Math.max(0.04, tensions[axis])));
        const isSelected = axis === selectedAxis;
        return (
          <circle
            key={axis}
            cx={p.x}
            cy={p.y}
            r={isSelected ? 4.5 : 3}
            fill={isSelected ? '#06B6D4' : '#0F1623'}
            stroke="#06B6D4"
            strokeWidth={1.6}
            onClick={() => onSelectAxis(axis)}
            className="cursor-pointer"
          />
        );
      })}
    </svg>
  );
};

interface RelianceLatticeProps {
  activeVerdict: RelianceVerdict;
  ceilingVerdict?: RelianceVerdict;
}

export const RelianceLatticeSvg: React.FC<RelianceLatticeProps> = ({ activeVerdict }) => {
  const orderedTopDown = [...VERDICT_ORDER].reverse();
  const activeIdx = VERDICT_ORDER.indexOf(activeVerdict);

  return (
    <svg
      viewBox="0 0 320 265"
      className="w-full h-auto max-h-[265px] select-none"
      role="img"
      aria-label="Constructive Reliance Lattice L"
    >
      {orderedTopDown.map((verdict, row) => {
        const y = 26 + row * 42;
        const rank = VERDICT_ORDER.indexOf(verdict);
        const isActive = verdict === activeVerdict;
        const isBelowOrEqual = rank <= activeIdx;

        const strokeColor = isActive
          ? verdict === RelianceVerdict.RELY
            ? '#16A34A'
            : verdict === RelianceVerdict.DO_NOT_RELY
            ? '#DC2626'
            : '#06B6D4'
          : '#1E293B';

        return (
          <g key={verdict}>
            {row < orderedTopDown.length - 1 && (
              <line
                x1={160}
                y1={y + 14}
                x2={160}
                y2={y + 28}
                stroke={rank <= activeIdx ? '#334155' : '#1E293B'}
                strokeWidth={1.2}
                strokeDasharray={rank > activeIdx ? '3 3' : undefined}
              />
            )}
            <rect
              x={44}
              y={y - 14}
              width={232}
              height={28}
              fill={isActive ? 'rgba(6, 182, 212, 0.10)' : '#0B101B'}
              stroke={strokeColor}
              strokeWidth={isActive ? 1.5 : 1}
            />
            <text
              x={56}
              y={y + 1}
              dominantBaseline="middle"
              className="font-mono text-[10px] fill-slate-500 tabular-nums"
            >
              {rank === 5 ? '⊤' : rank === 0 ? '⊥' : `L${rank}`}
            </text>
            <text
              x={160}
              y={y + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              className={`font-mono text-[11px] ${
                isActive
                  ? 'fill-slate-100 font-semibold'
                  : isBelowOrEqual
                  ? 'fill-slate-400'
                  : 'fill-slate-600'
              }`}
            >
              {verdict}
            </text>
            {isActive && (
              <text
                x={264}
                y={y + 1}
                textAnchor="end"
                dominantBaseline="middle"
                className="font-mono text-[9px] fill-cyan-400"
              >
                ACTIVE
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

interface BlackConeDecayProps {
  steps: E2EPactStep[];
}

export const BlackConeDecaySvg: React.FC<BlackConeDecayProps> = ({ steps }) => {
  if (steps.length === 0) return null;
  const width = 560;
  const height = 165;
  const padL = 44;
  const padR = 24;
  const padT = 20;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxO = 2.6;

  const coords = steps.map((s, idx) => {
    const x = padL + (steps.length === 1 ? 0 : (idx / (steps.length - 1)) * plotW);
    const y = padT + (1 - Math.min(maxO, s.oBound) / maxO) * plotH;
    return { x, y, step: s };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const yTicks = [0, 0.5, 1.5, 2.4];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto select-none"
      role="img"
      aria-label="Black Cone Verification Compression Curve ô to 0"
    >
      {yTicks.map((tick) => {
        const y = padT + (1 - tick / maxO) * plotH;
        return (
          <g key={tick}>
            <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1E293B" strokeWidth={1} />
            <text
              x={padL - 8}
              y={y + 1}
              textAnchor="end"
              dominantBaseline="middle"
              className="font-mono text-[9px] fill-slate-500 tabular-nums"
            >
              {tick.toFixed(1)}
            </text>
          </g>
        );
      })}

      <polyline
        points={polyline}
        fill="none"
        stroke="#06B6D4"
        strokeWidth={2}
      />

      {coords.map((c) => (
        <g key={c.step.step}>
          <circle
            cx={c.x}
            cy={c.y}
            r={4}
            fill={c.step.oBound === 0 ? '#16A34A' : '#090D16'}
            stroke={c.step.oBound === 0 ? '#16A34A' : '#06B6D4'}
            strokeWidth={1.8}
          />
          <text
            x={c.x}
            y={c.y - 10}
            textAnchor="middle"
            className="font-mono text-[9px] fill-slate-200 tabular-nums"
          >
            ô={c.step.oBound.toFixed(2)}
          </text>
          <text
            x={c.x}
            y={height - 12}
            textAnchor="middle"
            className="font-mono text-[9px] fill-slate-400"
          >
            S{c.step.step} · {c.step.primitive.split('(')[0]}
          </text>
        </g>
      ))}
    </svg>
  );
};
