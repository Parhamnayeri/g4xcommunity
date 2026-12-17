import React, { useState, useMemo } from 'react';
import { TrendingUp } from 'lucide-react';
import { ChartDataPoint } from '../../types/dashboard';
import { EarningsOverviewChartData } from '../../types/dashboard';

interface EarningsOverviewSectionProps {
  chartData?: EarningsOverviewChartData | null;
  onRangeChange?: (range: '7d' | '30d' | '90d' | 'all') => void;
}

export const EarningsOverviewSection: React.FC<EarningsOverviewSectionProps> = ({
  chartData,
  onRangeChange,
}) => {
  const [activeRange, setActiveRange] = useState<'7D' | '30D' | '90D' | 'All'>('30D');
  const [hoveredPoint, setHoveredPoint] = useState<ChartDataPoint | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    if (!chartData?.range) return;
    const mapped =
      chartData.range === '7d'
        ? '7D'
        : chartData.range === '90d'
          ? '90D'
          : chartData.range === 'all'
            ? 'All'
            : '30D';
    setActiveRange(mapped);
  }, [chartData?.range]);

  const dataset = useMemo(() => {
    const points: ChartDataPoint[] = Array.isArray(chartData?.points)
      ? chartData!.points.map((p) => ({
          date: p.date,
          label: p.label,
          amount: Math.round((p.amountCents || 0) / 100),
          amountFormatted: p.amountUsd || `$${((p.amountCents || 0) / 100).toFixed(2)}`,
          ordersCount: p.orderCount || 0,
        }))
      : [];

    return {
      periodLabel:
        chartData?.periodLabel ||
        (activeRange === '7D'
          ? 'Last 7 Days'
          : activeRange === '90D'
            ? 'Last 90 Days'
            : activeRange === 'All'
              ? 'All-Time Revenue'
              : 'Last 30 Days'),
      totalEarnings: chartData?.currentPeriodTotalUsd || '$0.00',
      growthPercentage: chartData?.growthPercentage || '0%',
      growthPositive: chartData?.growthDirection !== 'down',
      points,
    };
  }, [chartData, activeRange]);

  const points = dataset.points;

  const chartHeight = 220;
  const chartWidth = 600;
  const paddingLeft = 45;
  const paddingRight = 20;
  const paddingTop = 25;
  const paddingBottom = 35;

  const innerWidth = chartWidth - paddingLeft - paddingRight;
  const innerHeight = chartHeight - paddingTop - paddingBottom;

  const maxVal = useMemo(() => {
    if (!points || points.length === 0) return 100;
    const raw = Math.max(...points.map((p) => p.amount), 0);
    return Math.max(100, Math.ceil((raw * 1.15) / 50) * 50);
  }, [points]);

  const coords = useMemo(() => {
    if (!points || points.length <= 1) return [];
    return points.map((p, idx) => {
      const x = paddingLeft + (idx / Math.max(1, points.length - 1)) * innerWidth;
      const y = paddingTop + innerHeight - (p.amount / maxVal) * innerHeight;
      return { x, y, point: p };
    });
  }, [points, maxVal, innerWidth, innerHeight]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return '';
    return coords.reduce((acc, curr, idx) => {
      if (idx === 0) return `M ${curr.x} ${curr.y}`;
      const prev = coords[idx - 1];
      const cx1 = prev.x + (curr.x - prev.x) / 2;
      const cy1 = prev.y;
      const cx2 = prev.x + (curr.x - prev.x) / 2;
      const cy2 = curr.y;
      return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${curr.x} ${curr.y}`;
    }, '');
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const bottomY = paddingTop + innerHeight;
    const firstX = coords[0].x;
    const lastX = coords[coords.length - 1].x;
    return `${linePath} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;
  }, [linePath, coords, paddingTop, innerHeight]);

  const yTicks = [0, Math.round(maxVal * 0.33), Math.round(maxVal * 0.66), maxVal];

  const handleRangeClick = (range: '7D' | '30D' | '90D' | 'All') => {
    setActiveRange(range);
    setHoveredPoint(null);
    if (onRangeChange) {
      onRangeChange(range === '7D' ? '7d' : range === '90D' ? '90d' : range === 'All' ? 'all' : '30d');
    }
  };

  return (
    <div
      style={{
        backgroundColor: 'rgba(25, 26, 33, 0.65)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '16px',
        padding: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        boxSizing: 'border-box',
        height: '100%',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <h3
              style={{
                margin: 0,
                fontSize: '1.15rem',
                fontWeight: 800,
                color: '#F4F4F5',
                letterSpacing: '-0.01em',
              }}
            >
              Earnings Overview
            </h3>
          </div>
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#71717A' }}>
            Track your boost performance and revenue over time
          </p>
        </div>

        <div
          style={{
            display: 'inline-flex',
            backgroundColor: 'rgba(20, 21, 27, 0.6)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '8px',
            padding: '3px',
            gap: '3px',
          }}
        >
          {(['7D', '30D', '90D', 'All'] as const).map((range) => {
            const isActive = activeRange === range;
            return (
              <button
                key={range}
                type="button"
                onClick={() => handleRangeClick(range)}
                style={{
                  padding: '4px 12px',
                  borderRadius: '6px',
                  backgroundColor: isActive ? '#D6A600' : 'transparent',
                  color: isActive ? '#0B0C10' : '#A1A1AA',
                  border: 'none',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {range}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.85rem', flexWrap: 'wrap' }}>
        <span
          style={{
            fontSize: '1.95rem',
            fontWeight: 900,
            color: '#F4F4F5',
            letterSpacing: '-0.02em',
          }}
        >
          {dataset.totalEarnings}
        </span>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            fontSize: '0.78rem',
            fontWeight: 700,
            color: dataset.growthPositive ? '#36C98F' : '#F87171',
            backgroundColor: dataset.growthPositive ? 'rgba(54, 201, 143, 0.12)' : 'rgba(248, 113, 113, 0.12)',
            border: `1px solid ${dataset.growthPositive ? 'rgba(54, 201, 143, 0.3)' : 'rgba(248, 113, 113, 0.3)'}`,
            padding: '2px 8px',
            borderRadius: '999px',
          }}
        >
          <TrendingUp size={12} />
          {dataset.growthPercentage} vs previous
        </span>

        <span style={{ fontSize: '0.78rem', color: '#71717A' }}>
          ({dataset.periodLabel})
        </span>
      </div>

      {points.length === 0 ? (
        <div
          style={{
            flex: 1,
            minHeight: '160px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#71717A',
            fontSize: '0.85rem',
            border: '1px dashed #292A33',
            borderRadius: '12px',
          }}
        >
          No earnings data recorded for this period yet.
        </div>
      ) : (
        <div
          style={{
            position: 'relative',
            width: '100%',
            marginTop: '0.5rem',
            userSelect: 'none',
          }}
        >
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              overflow: 'visible',
            }}
          >
            <defs>
              <linearGradient id="g4xGoldAreaGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D6A600" stopOpacity="0.28" />
                <stop offset="60%" stopColor="#D6A600" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#D6A600" stopOpacity="0.0" />
              </linearGradient>

              <filter id="goldLineGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#D6A600" floodOpacity="0.45" />
              </filter>
            </defs>

            {yTicks.map((val) => {
              const y = paddingTop + innerHeight - (val / maxVal) * innerHeight;
              return (
                <g key={val}>
                  <line
                    x1={paddingLeft}
                    y1={y}
                    x2={chartWidth - paddingRight}
                    y2={y}
                    stroke="#292A33"
                    strokeDasharray={val === 0 ? 'none' : '3 3'}
                    strokeWidth="1"
                  />
                  <text
                    x={paddingLeft - 8}
                    y={y + 3}
                    textAnchor="end"
                    fill="#71717A"
                    fontSize="10"
                    fontFamily="Inter, sans-serif"
                  >
                    ${val}
                  </text>
                </g>
              );
            })}

            {areaPath && <path d={areaPath} fill="url(#g4xGoldAreaGradient)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#D6A600"
                strokeWidth="2.5"
                strokeLinecap="round"
                filter="url(#goldLineGlow)"
              />
            )}

            {coords.map((c, i) => {
              const isHovered = hoveredPoint?.date === c.point.date;
              return (
                <g key={i}>
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r="14"
                    fill="transparent"
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => {
                      setHoveredPoint(c.point);
                      setTooltipPos({ x: c.x, y: c.y });
                    }}
                    onMouseLeave={() => setHoveredPoint(null)}
                  />
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isHovered ? 5.5 : 3.5}
                    fill={isHovered ? '#D6A600' : '#14151B'}
                    stroke="#D6A600"
                    strokeWidth="2"
                    style={{
                      transition: 'all 0.15s ease',
                      pointerEvents: 'none',
                    }}
                  />
                  {(i === 0 || i === coords.length - 1 || i % 2 === 0) && (
                    <text
                      x={c.x}
                      y={chartHeight - 10}
                      textAnchor="middle"
                      fill="#71717A"
                      fontSize="10"
                      fontFamily="Inter, sans-serif"
                    >
                      {c.point.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {hoveredPoint && tooltipPos && (
            <div
              style={{
                position: 'absolute',
                left: `${(tooltipPos.x / chartWidth) * 100}%`,
                top: `${(tooltipPos.y / chartHeight) * 100}%`,
                transform: 'translate(-50%, -125%)',
                backgroundColor: '#14151B',
                border: '1px solid #D6A600',
                borderRadius: '8px',
                padding: '6px 10px',
                boxShadow: '0 6px 20px rgba(0, 0, 0, 0.65)',
                pointerEvents: 'none',
                zIndex: 30,
                whiteSpace: 'nowrap',
              }}
            >
              <div style={{ fontSize: '0.68rem', color: '#A1A1AA', marginBottom: '2px' }}>
                {hoveredPoint.label}
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 900, color: '#D6A600' }}>
                {hoveredPoint.amountFormatted}
              </div>
              <div style={{ fontSize: '0.68rem', color: '#71717A' }}>
                {hoveredPoint.ordersCount} boost {hoveredPoint.ordersCount === 1 ? 'run' : 'runs'}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
