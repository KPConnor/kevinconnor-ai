// Filter sidebar, breadcrumb and active-filter chips. Filters apply instantly; Reset clears them.
import { useMemo, useState } from 'react';
import type { Table } from '../engine/data';
import { applyFilters, type Filters } from '../engine/filters';

export const ORG_FIELDS = ['BU_Name', 'Division_Name', 'Dept_Name'] as const;
export const FIELD_LABEL: Record<string, string> = {
  BU_Name: 'Business unit', Division_Name: 'Division', Dept_Name: 'Department', Level_Band: 'Job level', 'FT/PT': 'Full / part time',
  FLSA_Status: 'FLSA status', Location: 'Location', Gender: 'Gender', Ethnic_Group: 'Ethnic group', Tenure_Band: 'Tenure (years)',
  Last_Performance_Rating: 'Performance rating', Market_Position: 'Pay vs market (FTE base)', Hire_Source: 'Hire source',
  Termination_Type: 'Termination type', Termination_Reason: 'Termination reason', Regrettable_Flag: 'Regrettable', Status: 'Status',
  Job_Code: 'Job code', Is_Flagged_Manager: 'Flagged manager', Reports_To_Flagged_Manager: 'Reports to flagged manager',
  Eligible_for_Rehire: 'Eligible for rehire', Market_Demand: 'Market demand', Geo_Tier: 'Geo tier', Is_Manager: 'People manager',
};
export const ATTR_GROUPS: [string, string[]][] = [
  ['Job', ['Level_Band', 'FT/PT', 'FLSA_Status', 'Location']],
  ['People', ['Gender', 'Ethnic_Group', 'Tenure_Band', 'Hire_Source']],
  ['Performance & pay', ['Last_Performance_Rating', 'Market_Position']],
];
const ORDER: Record<string, string[]> = {
  Tenure_Band: ['<1', '1-<2', '2-<5', '5-<10', '10+'],
  Market_Position: ['Salary < P25', 'P25 <= Salary < P50', 'P50 <= Salary < P75', 'Salary >= P75'],
};
export const valueLabel = (field: string, v: string | number) =>
  field === 'Level_Band' ? `L${v}` : field === 'Market_Position' ? String(v).replace(/<=/g, '≤').replace(/>=/g, '≥') : String(v);

export function optionsFor(t: Table, field: string, within?: Filters): (string | number)[] {
  const c = t.columns[field];
  if (c.type === 'bool') return ['Yes', 'No'];
  const m = within ? applyFilters(t, within) : null; const s = new Set<number>();
  for (let i = 0; i < t.rows; i++) if (!m || m[i]) { const v = c.values[i]; if (c.type === 'cat' ? v >= 0 : !Number.isNaN(v)) s.add(v); }
  if (c.type === 'num') return [...s].sort((a, b) => a - b);
  const labels = [...s].map((k) => c.dict[k]);
  return ORDER[field] ? ORDER[field].filter((x) => labels.includes(x)) : labels.sort();
}

/** Setting an org level clears the levels below it, so the hierarchy can't contradict itself. */
export function setOrg(f: Filters, field: string, value: string | null): Filters {
  const n = { ...f }; const i = ORG_FIELDS.indexOf(field as (typeof ORG_FIELDS)[number]);
  for (const k of ORG_FIELDS.slice(i)) delete n[k];
  if (value) n[field] = [value];
  return n;
}

export function FilterSidebar({ t, filters, applicable, onChange, onReset }: {
  t: Table; filters: Filters; applicable: Set<string>; onChange: (f: Filters) => void; onReset: () => void;
}) {
  const org = useMemo(() => ({
    BU_Name: optionsFor(t, 'BU_Name'),
    Division_Name: optionsFor(t, 'Division_Name', filters.BU_Name ? { BU_Name: filters.BU_Name } : undefined),
    Dept_Name: optionsFor(t, 'Dept_Name', filters.Division_Name ? { Division_Name: filters.Division_Name } : filters.BU_Name ? { BU_Name: filters.BU_Name } : undefined),
  }), [t, filters.BU_Name, filters.Division_Name]);
  const attrs = useMemo(() => Object.fromEntries(ATTR_GROUPS.flatMap(([, fs]) => fs).map((k) => [k, optionsFor(t, k)])), [t]);
  const active = Object.values(filters).filter((v) => v?.length).length;
  return (
    <nav aria-label="Filters" className="flex h-full flex-col text-sm text-navy-200">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-navy-300">Filters</h2>
        <button type="button" onClick={onReset} disabled={!active}
          className="rounded px-2 py-0.5 text-xs font-medium text-white underline-offset-2 hover:underline disabled:text-navy-300 disabled:no-underline">Reset</button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-6">
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-semibold text-white">Organization</legend>
          {ORG_FIELDS.map((k) => (
            <label key={k} className="block">
              <span className="mb-0.5 block text-xs text-navy-300">{FIELD_LABEL[k]}</span>
              <select aria-label={FIELD_LABEL[k]} value={String(filters[k]?.[0] ?? '')} onChange={(e) => onChange(setOrg(filters, k, e.target.value || null))}
                className="w-full rounded border border-navy-700 bg-navy-800 px-2 py-1.5 text-sm text-white">
                <option value="">All</option>
                {org[k].map((v) => <option key={String(v)} value={String(v)}>{String(v)}</option>)}
              </select>
            </label>))}
        </fieldset>
        {ATTR_GROUPS.map(([g, fs]) => (
          <fieldset key={g} className="space-y-1">
            <legend className="mb-1 text-xs font-semibold text-white">{g}</legend>
            {fs.filter((k) => applicable.has(k)).map((k) => (
              <MultiSelect key={k} field={k} options={attrs[k]} selected={filters[k] ?? []}
                onChange={(sel) => { const n = { ...filters }; if (sel.length) n[k] = sel; else delete n[k]; onChange(n); }} />))}
          </fieldset>))}
      </div>
    </nav>);
}

function MultiSelect({ field, options, selected, onChange }: {
  field: string; options: (string | number)[]; selected: (string | number)[]; onChange: (s: (string | number)[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const sel = new Set(selected.map(String));
  const summary = selected.length === 0 ? 'All' : selected.length <= 2 ? selected.map((v) => valueLabel(field, v)).join(', ') : `${selected.length} selected`;
  return (
    <div className="rounded border border-navy-700 bg-navy-800/60">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label={`${FIELD_LABEL[field]}: ${summary}`}
        className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left">
        <span className="text-xs text-navy-300">{FIELD_LABEL[field]}</span>
        <span className={`truncate text-xs ${selected.length ? 'font-medium text-white' : 'text-navy-300'}`}>{summary} <span aria-hidden="true">{open ? '▴' : '▾'}</span></span>
      </button>
      {open && (
        <div role="group" aria-label={FIELD_LABEL[field]} className="max-h-48 space-y-0.5 overflow-y-auto border-t border-navy-700 px-2 py-1.5">
          {options.map((v) => (
            <label key={String(v)} className="flex cursor-pointer items-center gap-2 py-0.5 text-xs text-white">
              <input type="checkbox" checked={sel.has(String(v))} className="accent-teal-600"
                onChange={(e) => onChange(e.target.checked ? [...selected, v] : selected.filter((x) => String(x) !== String(v)))} />
              {valueLabel(field, v)}
            </label>))}
        </div>)}
    </div>);
}

/** Enterprise > BU > Division > Department, from filter state. Clicking a crumb goes back up to that level. */
export function OrgBreadcrumb({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const crumbs: { label: string; up: Filters }[] = [{ label: 'Enterprise', up: setOrg(filters, 'BU_Name', null) }];
  for (const [i, k] of ORG_FIELDS.entries()) {
    const v = filters[k]; if (!v?.length) break;
    crumbs.push({ label: v.length === 1 ? String(v[0]) : `${v.length} ${FIELD_LABEL[k].toLowerCase()}s`,
      up: ORG_FIELDS[i + 1] ? setOrg(filters, ORG_FIELDS[i + 1], null) : filters });
  }
  return (
    <nav aria-label="Organization" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1 text-muted">
        {crumbs.map((c, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true">›</span>}
            {i === crumbs.length - 1
              ? <span aria-current="page" className="font-semibold text-ink">{c.label}</span>
              : <button type="button" onClick={() => onChange(c.up)} className="text-blue-600 hover:underline">{c.label}</button>}
          </li>))}
      </ol>
    </nav>);
}

/** Active non-org filters, plus any URL filters this view can't use (shown, never silently dropped). */
export function FilterChips({ filters, applicable, invalid, onChange }: {
  filters: Filters; applicable: Set<string>; invalid: Set<string>; onChange: (f: Filters) => void;
}) {
  const items = Object.entries(filters).filter(([k, v]) => v?.length && (invalid.has(k) || !(ORG_FIELDS as readonly string[]).includes(k)));
  if (!items.length) return null;
  const drop = (k: string) => { const n = { ...filters }; delete n[k]; onChange(n); };
  return (
    <ul aria-label="Active filters" className="flex flex-wrap gap-1.5">
      {items.map(([k, v]) => {
        const kind = invalid.has(k) ? 'invalid' : applicable.has(k) ? 'on' : 'na';
        return (
          <li key={k} data-testid="chip" data-kind={kind}
            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${kind === 'on' ? 'border-teal-600/30 bg-teal-50 text-ink' : 'border-dashed border-muted bg-surface text-muted'}`}>
            <span>{FIELD_LABEL[k] ?? k}: {v.map((x) => valueLabel(k, x)).join(', ')}</span>
            {kind === 'na' && <span className="font-medium">· not applicable on this view</span>}
            {kind === 'invalid' && <span className="font-medium">· invalid, not applied</span>}
            <button type="button" aria-label={`Remove ${FIELD_LABEL[k] ?? k} filter`} onClick={() => drop(k)} className="ml-0.5 text-muted hover:text-ink">×</button>
          </li>);
      })}
    </ul>);
}
