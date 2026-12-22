// Filter sidebar, breadcrumb and active-filter chips. Filters apply instantly; Reset clears them.
import { useMemo, useState } from 'react';
import type { Table } from '../engine/data';
import { applyFilters, type Filters } from '../engine/filters';
import { IconOrg, IconSliders, IconChevronDown, IconSearch } from './icons';

export const ORG_FIELDS = ['BU_Name', 'Division_Name', 'Dept_Name'] as const;
export const FIELD_LABEL: Record<string, string> = {
  BU_Name: 'Business unit', Division_Name: 'Division', Dept_Name: 'Department', Level_Band: 'Job level', 'FT/PT': 'Full / part time',
  FLSA_Status: 'FLSA status', Location: 'Location', Gender: 'Gender', Ethnic_Group: 'Ethnic group', Tenure_Band: 'Tenure (years)',
  Last_Performance_Rating: 'Performance rating', Market_Position: 'Pay vs market (FTE base)', Hire_Source: 'Hire source',
  Termination_Type: 'Termination type', Termination_Reason: 'Termination reason', Regrettable_Flag: 'Regrettable', Status: 'Status',
  Job_Code: 'Job code', Is_Flagged_Manager: 'Manager identified for review', Reports_To_Flagged_Manager: 'Reports to manager identified for review',
  Eligible_for_Rehire: 'Eligible for rehire', Market_Demand: 'Market demand', Geo_Tier: 'Geo tier', Is_Manager: 'People manager',
};
/** Employee attributes, in sidebar order. A view shows the ones it can use (V-4); others in the URL become chips. */
export const ATTR_FIELDS = [
  'Job_Code', 'Gender', 'Last_Performance_Rating', 'Tenure_Band', 'Level_Band', 'Market_Position', 'Ethnic_Group',
  'FT/PT', 'FLSA_Status', 'Location', 'Hire_Source', 'Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Eligible_for_Rehire',
  'Is_Flagged_Manager', 'Reports_To_Flagged_Manager',
] as const;
/** Termination filters (D-T1): on the Turnover & Retention view only. Status is not a user filter (D-T1c). */
export const TERM_ATTRS = ['Termination_Type', 'Termination_Reason', 'Regrettable_Flag', 'Eligible_for_Rehire'];
/** Employee attributes every view uses. */
export const OVERVIEW_ATTRS = ATTR_FIELDS.filter((f) => !TERM_ATTRS.includes(f));
/** Job code -> job title, for labels (filters, chips, reports). */
export function jobTitles(t: Table): Map<string, string> {
  const c = t.columns.Job_Code, ti = t.columns.Job_Title, m = new Map<string, string>();
  if (c && ti?.type === 'cat') for (let i = 0; i < t.rows; i++) { const k = String(c.values[i]); if (!m.has(k) && ti.values[i] >= 0) m.set(k, ti.dict[ti.values[i]]); }
  return m;
}
/** A filter's values as text, with job titles beside job codes. */
export const filterText = (field: string, v: (string | number)[], titles?: Map<string, string>) =>
  v.map((x) => (field === 'Job_Code' && titles?.get(String(x)) ? `${x} · ${titles.get(String(x))}` : valueLabel(field, x))).join(', ');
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
  const attrs = useMemo(() => Object.fromEntries(ATTR_FIELDS.map((k) => [k, optionsFor(t, k)])), [t]);
  // UAT-017/038: people assigned directly to a business unit (no division), e.g. the BU executive, count in the BU total
  // but in no division; say so, so division totals reconcile.
  const orgNote = useMemo(() => {
    const bu = filters.BU_Name?.[0]; if (!bu || filters.Division_Name?.length) return null;
    const b = t.columns.BU_Name, d = t.columns.Division_Name; if (b.type !== 'cat') return null; const code = b.dict.indexOf(String(bu)); let n = 0;
    for (let i = 0; i < t.rows; i++) if (b.values[i] === code && d.values[i] < 0) n++;
    if (!n) return null;
    const who = n === 1 ? '1 person is' : `${n.toLocaleString('en-US')} people are`;
    return org.Division_Name.length
      ? `${who} assigned to ${bu} directly, with no division (business-unit leadership). They are in the ${bu} total but in no division.`
      : `${bu} has no divisions. ${who} assigned to it directly.`;
  }, [t, filters.BU_Name, filters.Division_Name, org.Division_Name]);
  const jobTitle = useMemo(() => jobTitles(t), [t]);
  const nAttr = ATTR_FIELDS.filter((k) => applicable.has(k) && filters[k]?.length).length;
  const nOrg = ORG_FIELDS.filter((k) => filters[k]?.length).length;
  const active = Object.values(filters).filter((v) => v?.length).length;
  return (
    <nav aria-label="Filters" className="flex h-full flex-col text-sm text-navy-200">
      <div className="flex items-center justify-between px-5 pb-3 pt-5">
        <h2 className="text-2xl font-bold text-white">Filters</h2>
        <button type="button" onClick={onReset} disabled={!active}
          className="rounded px-2 py-0.5 text-sm font-semibold text-white underline-offset-2 hover:underline disabled:text-navy-300 disabled:no-underline">Reset</button>
      </div>
      <div className="mx-5 border-t border-navy-700" />
      <div className="relative z-10 flex-1 space-y-5 overflow-y-auto px-5 pb-8 pt-4">
        <fieldset className="space-y-2.5">
          <legend className="mb-2 flex items-center gap-2 text-[15px] font-bold text-white"><span className="text-teal-300 [&_svg]:h-5 [&_svg]:w-5"><IconOrg /></span>Organization{nOrg > 0 && <span className="rounded-full bg-teal-500 px-1.5 text-[11px] font-bold text-white">{nOrg}</span>}</legend>
          {ORG_FIELDS.map((k) => (
            <label key={k} className="block">
              <span className="mb-1 block text-[13px] font-medium text-white">{FIELD_LABEL[k]}</span>
              <span className="relative block">
                <select aria-label={FIELD_LABEL[k]} value={String(filters[k]?.[0] ?? '')} onChange={(e) => onChange(setOrg(filters, k, e.target.value || null))}
                  className={`w-full appearance-none rounded-md border bg-white py-1.5 pl-2.5 pr-8 text-sm font-medium text-ink ${filters[k]?.length ? 'border-teal-300 ring-2 ring-teal-300' : 'border-white'}`}>
                  <option value="">All</option>
                  {org[k].map((v) => <option key={String(v)} value={String(v)}>{String(v)}</option>)}
                </select>
                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink"><IconChevronDown /></span>
              </span>
            </label>))}
          {orgNote && <p data-testid="org-note" className="text-[12px] leading-snug text-navy-200">{orgNote}</p>}
        </fieldset>
        <div className="border-t border-navy-700" />
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 text-[15px] font-bold text-white"><span className="text-teal-300 [&_svg]:h-5 [&_svg]:w-5"><IconSliders /></span>Employee attributes{nAttr > 0 && <span className="rounded-full bg-teal-500 px-1.5 text-[11px] font-bold text-white">{nAttr}</span>}</legend>
          <div className="divide-y divide-navy-800">
            {ATTR_FIELDS.filter((k) => applicable.has(k)).map((k) => (
              <MultiSelect key={k} field={k} options={attrs[k]} selected={filters[k] ?? []} searchable={k === 'Job_Code'}
                labelOf={k === 'Job_Code' ? (v) => `${v} · ${jobTitle.get(String(v)) ?? ''}` : undefined}
                onChange={(sel) => { const n = { ...filters }; if (sel.length) n[k] = sel; else delete n[k]; onChange(n); }} />))}
          </div>
        </fieldset>
      </div>
      <div aria-hidden="true" className="sidebar-wave pointer-events-none absolute inset-x-0 bottom-0 h-40 rounded-b-xl" />
    </nav>);
}

function MultiSelect({ field, options, selected, onChange, searchable, labelOf }: {
  field: string; options: (string | number)[]; selected: (string | number)[]; onChange: (s: (string | number)[]) => void;
  searchable?: boolean; labelOf?: (v: string | number) => string;
}) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const sel = new Set(selected.map(String));
  const lab = labelOf ?? ((v: string | number) => valueLabel(field, v));
  const summary = selected.length === 0 ? 'All' : selected.length <= 2 ? selected.map((v) => valueLabel(field, v)).join(', ') : `${selected.length} selected`;
  const shownOpts = q ? options.filter((v) => lab(v).toLowerCase().includes(q.toLowerCase())) : options;
  return (
    <div data-active={selected.length ? 'true' : undefined} className={selected.length ? '-mx-2 rounded-md border-l-4 border-teal-300 bg-teal-500/15 px-2' : ''}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label={`${FIELD_LABEL[field]}: ${summary}`}
        className="flex w-full items-center justify-between gap-2 py-2 text-left hover:text-white">
        <span className="min-w-0 text-[14px] font-medium leading-snug text-white">{FIELD_LABEL[field]}</span>
        <span className="flex min-w-[2.5rem] max-w-[55%] shrink-0 items-center justify-end gap-1">
          <span className={`truncate text-xs ${selected.length ? 'rounded bg-teal-600 px-1.5 py-0.5 font-semibold text-white' : 'text-navy-300'}`}>{summary}</span>
          <span aria-hidden="true" className={`text-navy-200 transition-transform ${open ? 'rotate-180' : ''}`}><IconChevronDown /></span>
        </span>
      </button>
      {open && (
        <div className="pb-2">
          {searchable && (
            <label className="mb-1.5 flex items-center gap-1.5 rounded-md bg-white px-2 py-1 text-ink">
              <IconSearch /><span className="sr-only">Search {FIELD_LABEL[field]}</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code or title" className="w-full bg-transparent text-xs outline-none" />
            </label>)}
          <div role="group" aria-label={FIELD_LABEL[field]} className="max-h-52 space-y-0.5 overflow-y-auto rounded-md bg-navy-950/40 px-2 py-1.5">
            {shownOpts.map((v) => (
              <label key={String(v)} className="flex cursor-pointer items-center gap-2 py-0.5 text-xs text-white">
                <input type="checkbox" checked={sel.has(String(v))} className="accent-teal-500"
                  onChange={(e) => onChange(e.target.checked ? [...selected, v] : selected.filter((x) => String(x) !== String(v)))} />
                {lab(v)}
              </label>))}
            {!shownOpts.length && <p className="py-1 text-xs text-navy-300">No matches</p>}
          </div>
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
    <nav aria-label="Organization" className="text-[15px]">
      <ol className="flex flex-wrap items-center gap-1 text-muted">
        {crumbs.map((c, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true">›</span>}
            {i === crumbs.length - 1
              ? <span aria-current="page" className="font-bold text-ink">{c.label}</span>
              : <button type="button" onClick={() => onChange(c.up)} className="font-medium text-blue-600 hover:underline">{c.label}</button>}
          </li>))}
      </ol>
    </nav>);
}

/** Active filters strip: every filter in the URL as a chip (count, remove one, Clear all). Applicable filters are solid teal;
 *  filters this view doesn't use are dashed "not applicable on this view"; unknown fields or values are "invalid, not applied".
 *  None is ever dropped silently. */
export function ActiveFilters({ filters, applicable, invalid, onChange, titles }: {
  filters: Filters; applicable: Set<string>; invalid: Set<string>; onChange: (f: Filters) => void; titles?: Map<string, string>;
}) {
  const items = Object.entries(filters).filter(([, v]) => v?.length);
  const drop = (k: string) => onChange((ORG_FIELDS as readonly string[]).includes(k) && !invalid.has(k) ? setOrg(filters, k, null) : (() => { const n = { ...filters }; delete n[k]; return n; })());
  const nOn = items.filter(([k]) => !invalid.has(k) && applicable.has(k)).length;
  return (
    <section aria-label="Active filters" data-testid="active-filters"
      className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 ${items.length ? 'border-teal-300 bg-teal-50' : 'border-line bg-surface'}`}>
      <span className="text-[13px] font-bold text-ink">Active filters <span data-testid="filter-count" className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] ${items.length ? 'bg-teal-600 text-white' : 'bg-line text-ink-2'}`}>{items.length}</span></span>
      {!items.length && <span className="text-[13px] text-ink-2">None. Showing the whole enterprise.</span>}
      <ul className="flex flex-wrap gap-1.5">
        {items.map(([k, v]) => {
          const kind = invalid.has(k) ? 'invalid' : applicable.has(k) ? 'on' : 'na';
          return (
            <li key={k} data-testid="chip" data-kind={kind}
              className={`flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[13px] ${kind === 'on' ? 'border-teal-600 bg-teal-600 font-medium text-white'
                : kind === 'na' ? 'border-dashed border-muted bg-surface text-ink-2' : 'border-band-high bg-surface text-band-high'}`}>
              <span><span className={kind === 'on' ? 'font-bold' : 'font-semibold'}>{FIELD_LABEL[k] ?? k}:</span> {filterText(k, v, titles)}</span>
              {kind === 'na' && <span className="text-[12px] font-medium">· not applicable on this view</span>}
              {kind === 'invalid' && <span className="text-[12px] font-medium">· invalid, not applied</span>}
              <button type="button" aria-label={`Remove ${FIELD_LABEL[k] ?? k} filter`} onClick={() => drop(k)}
                className={`ml-0.5 text-base leading-none ${kind === 'on' ? 'text-teal-100 hover:text-white' : 'text-muted hover:text-ink'}`}>×</button>
            </li>);
        })}
      </ul>
      {items.length > 0 && <button type="button" onClick={() => onChange({})} className="ml-auto text-[13px] font-semibold text-blue-600 hover:underline">Clear all</button>}
      <span className="sr-only" aria-live="polite">{nOn} filters applied</span>
    </section>);
}
