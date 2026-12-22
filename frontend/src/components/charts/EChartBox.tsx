import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';

interface EChartBoxProps {
  option: EChartsOption;
  height?: number | string;
  className?: string;
}

export function EChartBox({ option, height = 280, className = '' }: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    chartRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.setOption(option, { notMerge: true, lazyUpdate: true });
  }, [option]);

  return (
    <div
      ref={containerRef}
      style={{ height: typeof height === 'number' ? `${height}px` : height, width: '100%' }}
      className={className}
    />
  );
}

/** Big-tech Enterprise Light Chart Palette (Arco / AntV / Databricks inspired) */
export const CHART_THEME = {
  textColor: '#6B7785',
  titleColor: '#1D2129',
  axisLine: '#DDE2EA',
  splitLine: '#EEF1F6',
  tooltipBg: '#FFFFFF',
  tooltipBorder: '#E2E8F0',
  tooltipText: '#1D2129',
  cyan: '#1664FF', // Primary Corporate Blue
  emerald: '#00B42A', // Success Green
  crimson: '#F53F3F', // Alert Red
  amber: '#FF7D00', // Warning Orange
  violet: '#722ED1', // Accent Indigo
  slate: '#86909C', // Neutral Benchmark Gray
};
