import { Activity, AlertCircle, Loader2, Sparkles, Square } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { getMainlineNodes, type GameReviewSummary } from '../core/gameTree';
import { evalToWhiteBarPercent, formatEval } from '../core/gmMetrics';
import { t } from '../core/i18n';
import type { GameTree, LanguageId } from '../types/chess';

interface EvalGraphPanelProps {
  lang: LanguageId;
  tree: GameTree;
  isReviewRunning: boolean;
  reviewProgress: { completed: number; total: number } | null;
  reviewSummary: Omit<GameReviewSummary, 'tree'> | null;
  hasActiveEngine: boolean;
  onSelectNode: (nodeId: string) => void;
  onRunBatchReview: (movetimeMs: number) => void;
  onCancelBatchReview: () => void;
}

const CLASS_LABEL: Record<LanguageId, Record<string, string>> = {
  en: {
    brilliant: 'Brilliant',
    great: 'Great',
    best: 'Best move',
    good: 'Good',
    book: 'Book',
    inaccuracy: 'Inaccuracy',
    mistake: 'Mistake',
    blunder: 'Blunder',
  },
  nl: {
    brilliant: 'Briljant',
    great: 'Sterk',
    best: 'Beste zet',
    good: 'Goed',
    book: 'Boekzet',
    inaccuracy: 'Onnauwkeurigheid',
    mistake: 'Fout',
    blunder: 'Blunder',
  },
};

export const EvalGraphPanel: React.FC<EvalGraphPanelProps> = ({
  lang,
  tree,
  isReviewRunning,
  reviewProgress,
  reviewSummary,
  hasActiveEngine,
  onSelectNode,
  onRunBatchReview,
  onCancelBatchReview,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const mainline = useMemo(() => getMainlineNodes(tree), [tree]);

  const points = useMemo(() => {
    if (mainline.length <= 1) return [];
    const total = mainline.length - 1;
    return mainline.map((node, idx) => {
      const hasEval = node.evalCp !== undefined || node.evalMate !== undefined;
      const whitePct = hasEval
        ? evalToWhiteBarPercent(node.evalCp ?? null, node.evalMate ?? null)
        : 50;
      const x = (idx / Math.max(1, total)) * 1000;
      const y = 100 - whitePct;
      const moveLabel =
        idx === 0
          ? 'Start'
          : node.turnBefore === 'w'
            ? `${node.moveNumber}. ${node.san}`
            : `${node.moveNumber}... ${node.san}`;
      return {
        node,
        idx,
        x,
        y,
        hasEval,
        moveLabel,
        evalLabel: hasEval ? formatEval(node.evalCp, node.evalMate) : '—',
      };
    });
  }, [mainline]);

  const criticalNodes = useMemo(
    () =>
      mainline.filter(
        (n) =>
          n.classification === 'blunder' ||
          n.classification === 'mistake' ||
          n.classification === 'inaccuracy'
      ),
    [mainline]
  );

  const svgPaths = useMemo(() => {
    if (points.length < 2) return null;
    const lineCoords = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ');
    const linePath = `M ${lineCoords}`;
    const areaPath = `M 0,50 L ${lineCoords} L 1000,50 Z`;
    return { linePath, areaPath };
  }, [points]);

  const yAxisTicks = useMemo(
    () => [
      { label: '+3', topPct: 100 - evalToWhiteBarPercent(300, null) },
      { label: '0', topPct: 50 },
      { label: '−3', topPct: 100 - evalToWhiteBarPercent(-300, null) },
    ],
    []
  );

  const currentIdx = mainline.findIndex((n) => n.id === tree.currentNodeId);
  const currentPoint = currentIdx >= 0 ? points[currentIdx] : null;
  const hoveredPoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  const getIndexFromEvent = (e: React.MouseEvent<SVGSVGElement>): number => {
    if (points.length === 0) return 0;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(ratio * (points.length - 1));
  };

  const handleJumpNextCritical = () => {
    if (criticalNodes.length === 0) return;
    const curPos = mainline.findIndex((n) => n.id === tree.currentNodeId);
    const nextCrit =
      criticalNodes.find((cn) => mainline.findIndex((n) => n.id === cn.id) > curPos) ??
      criticalNodes[0];
    if (nextCrit) onSelectNode(nextCrit.id);
  };

  return (
    <div className="flex h-full w-full flex-col bg-[#1E1D1B] text-[#ECE7DF]">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2B28] bg-[#1A1917] px-3 py-1.5">
        <div className="flex items-center gap-2">
          <Activity className="h-3.5 w-3.5 text-[#C99A5B]" />
          <span className="text-xs font-medium text-[#D8D1C7]">{t(lang, 'gameFlowReview')}</span>
          {reviewSummary && (
            <div className="ml-1 flex items-center gap-1.5 font-mono text-[11px]">
              <span className="rounded bg-[#E5DDD0] px-1.5 py-0.5 font-semibold text-[#181614]">
                {t(lang, 'white')} {reviewSummary.whiteAccuracy}%
              </span>
              <span className="rounded border border-[#3B3630] bg-[#25221F] px-1.5 py-0.5 font-semibold text-[#E5DDD0]">
                {t(lang, 'black')} {reviewSummary.blackAccuracy}%
              </span>
              {criticalNodes.length > 0 && (
                <button
                  onClick={handleJumpNextCritical}
                  className="ml-1 flex items-center gap-1 rounded border border-[#C85A53]/45 bg-[#2A1D1C] px-2 py-0.5 font-sans text-[10.5px] text-[#F2A49E] hover:bg-[#382322]"
                >
                  <AlertCircle className="h-3 w-3" />
                  <span>
                    {t(lang, 'criticalPoint')} ({criticalNodes.length})
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isReviewRunning ? (
            <button
              onClick={onCancelBatchReview}
              className="flex items-center gap-1.5 rounded border border-[#C85A53]/50 bg-[#2C1D1C] px-2.5 py-1 text-[11px] text-[#F2A39E] hover:bg-[#3A2322]"
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>
                {t(lang, 'stopBtn')} ({reviewProgress?.completed ?? 0}/
                {reviewProgress?.total ?? mainline.length})
              </span>
              <Square className="h-2.5 w-2.5" />
            </button>
          ) : (
            <>
              <button
                disabled={!hasActiveEngine || mainline.length <= 1}
                onClick={() => onRunBatchReview(600)}
                className="flex items-center gap-1 rounded-[4px] border border-[#3A342E] bg-[#25221E] px-2.5 py-1 text-[11px] font-medium text-[#ECE7DF] transition hover:border-[#C99A5B] disabled:opacity-40"
              >
                <Sparkles className="h-3 w-3 text-[#C99A5B]" />
                <span>{lang === 'nl' ? 'Analyseer partij' : 'Analyze Game'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Interactive SVG Evaluation Area Chart */}
      <div className="relative flex-1 p-2">
        {points.length < 2 ? (
          <div className="flex h-full items-center justify-center text-xs text-[#7E776E]">
            {t(lang, 'graphEmpty')}
          </div>
        ) : (
          <div className="relative h-full w-full">
            <svg
              viewBox="0 0 1000 100"
              preserveAspectRatio="none"
              onClick={(e) => {
                const pt = points[getIndexFromEvent(e)];
                if (pt) onSelectNode(pt.node.id);
              }}
              onMouseMove={(e) => setHoveredIdx(getIndexFromEvent(e))}
              onMouseLeave={() => setHoveredIdx(null)}
              className="h-full w-full cursor-pointer overflow-visible rounded border border-[#2B2824] bg-[#161514]"
            >
              <defs>
                <clipPath id="shamata-white-half">
                  <rect x="0" y="0" width="1000" height="50" />
                </clipPath>
                <clipPath id="shamata-black-half">
                  <rect x="0" y="50" width="1000" height="50" />
                </clipPath>
              </defs>

              <line
                x1="0"
                y1={yAxisTicks[0].topPct}
                x2="1000"
                y2={yAxisTicks[0].topPct}
                stroke="var(--dv-separator-border, #5C554C)"
                strokeOpacity="0.28"
                strokeWidth="1"
                strokeDasharray="3 6"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1="0"
                y1="50"
                x2="1000"
                y2="50"
                stroke="var(--dv-separator-border, #5C554C)"
                strokeOpacity="0.65"
                strokeWidth="1"
                strokeDasharray="6 6"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1="0"
                y1={yAxisTicks[2].topPct}
                x2="1000"
                y2={yAxisTicks[2].topPct}
                stroke="var(--dv-separator-border, #5C554C)"
                strokeOpacity="0.28"
                strokeWidth="1"
                strokeDasharray="3 6"
                vectorEffect="non-scaling-stroke"
              />

              {svgPaths && (
                <>
                  <path
                    d={svgPaths.areaPath}
                    fill="var(--dv-activegroup-visiblepanel-tab-color, #9A938A)"
                    fillOpacity="0.14"
                    clipPath="url(#shamata-white-half)"
                  />
                  <path
                    d={svgPaths.areaPath}
                    fill="var(--shamata-accent, #C99A5B)"
                    fillOpacity="0.16"
                    clipPath="url(#shamata-black-half)"
                  />
                  <path
                    d={svgPaths.linePath}
                    fill="none"
                    stroke="var(--shamata-accent, #C99A5B)"
                    strokeWidth="2.2"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}

              {hoveredPoint && (
                <line
                  x1={hoveredPoint.x}
                  y1="0"
                  x2={hoveredPoint.x}
                  y2="100"
                  stroke="var(--shamata-accent, #C99A5B)"
                  strokeOpacity="0.55"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              )}

              {currentPoint && (
                <line
                  x1={currentPoint.x}
                  y1="0"
                  x2={currentPoint.x}
                  y2="100"
                  stroke="var(--dv-activegroup-visiblepanel-tab-color, #C99A5B)"
                  strokeWidth="1.75"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>

            {/* Subtle HTML y-axis reference labels (+3 / 0 / -3) so text never distorts */}
            <div className="pointer-events-none absolute inset-0 select-none" aria-hidden="true">
              {yAxisTicks.map((tick) => (
                <span
                  key={tick.label}
                  className="eval-axis-tick absolute left-1.5 -translate-y-1/2 font-mono text-[9.5px] leading-none text-[#8E877E]"
                  style={{ top: `${tick.topPct}%` }}
                >
                  {tick.label}
                </span>
              ))}
            </div>

            {/* Non-distorted colorblind-safe HTML classification markers */}
            <div className="pointer-events-none absolute inset-0">
              {points.map((pt) => {
                const cls = pt.node.classification;
                if (cls !== 'blunder' && cls !== 'mistake' && cls !== 'inaccuracy') {
                  return null;
                }
                const label = `${pt.moveLabel} (${pt.evalLabel}) — ${CLASS_LABEL[lang][cls]}`;
                const shapeClass =
                  cls === 'blunder'
                    ? 'h-2.5 w-2.5 rounded-full bg-[#C85A53] ring-1 ring-[var(--dv-group-view-background-color,#161514)]'
                    : cls === 'mistake'
                      ? 'h-2 w-2 rotate-45 rounded-[1px] bg-[#D27D56] ring-1 ring-[var(--dv-group-view-background-color,#161514)]'
                      : 'h-1.5 w-1.5 rounded-[1px] bg-[#D4AF5A] ring-1 ring-[var(--dv-group-view-background-color,#161514)]';
                return (
                  <button
                    key={pt.node.id}
                    type="button"
                    aria-label={label}
                    title={label}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectNode(pt.node.id);
                    }}
                    onMouseEnter={() => setHoveredIdx(pt.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform hover:scale-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--shamata-accent,#C99A5B)] ${shapeClass}`}
                    style={{
                      left: `${(pt.x / 1000) * 100}%`,
                      top: `${pt.y}%`,
                    }}
                  />
                );
              })}
            </div>

            {/* Hover Tooltip Badge */}
            {hoveredPoint && (
              <div
                className="pointer-events-none absolute top-1.5 z-20 rounded border border-[#3B352E] bg-[#1A1917]/95 px-2 py-1 font-mono text-[11px] text-[#ECE7DF] shadow-lg"
                style={{
                  left:
                    hoveredPoint.x > 750
                      ? undefined
                      : `${Math.max(6, (hoveredPoint.x / 1000) * 100 + 1.5)}%`,
                  right:
                    hoveredPoint.x > 750
                      ? `${Math.max(1, ((1000 - hoveredPoint.x) / 1000) * 100 + 1.5)}%`
                      : undefined,
                }}
              >
                <span className="font-semibold text-[#F4EFE6]">{hoveredPoint.moveLabel}</span>
                <span className="ml-2 text-[#C99A5B]">{hoveredPoint.evalLabel}</span>
                {hoveredPoint.node.classification && (
                  <span className="ml-2 font-sans text-[10px] text-[#A8A095]">
                    {CLASS_LABEL[lang][hoveredPoint.node.classification]}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
