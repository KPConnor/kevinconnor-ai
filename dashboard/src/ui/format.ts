import type { MetricResult, ResultState } from '../engine/metrics';

export const fmtCount = (v: number) => (Number.isInteger(v) ? v.toLocaleString('en-US') : v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
export const fmtPct = (v: number) => `${v.toFixed(1)}%`;
export const fmtRatio = (v: number) => v.toFixed(2);
export const fmtMean = (v: number) => v.toFixed(1);   // survey means: 1 dp (OD-09); calculations stay unrounded

export const STATE_LABEL: Record<ResultState, string> = {
  valid: '', zero: '', no_data: 'No matching records', not_applicable: 'Not applicable', unsupported: 'Unsupported',
  suppressed: 'Fewer than 5 respondents', invalid: 'Invalid filter', undefined: 'Not calculable',
};
export const shown = (r: MetricResult) => r.state === 'valid' || r.state === 'zero';
