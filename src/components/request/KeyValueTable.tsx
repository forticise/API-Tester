import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import type { KeyValueRow } from '@/src/types';
import { createEmptyKeyValueRow } from '@/src/utils/defaults';
import {
  COMMON_HEADER_SUGGESTIONS,
  getForbiddenHeaderReason,
  isForbiddenHeader,
} from '@/src/utils/headers';

interface KeyValueTableProps {
  rows: KeyValueRow[];
  onChange: (rows: KeyValueRow[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  descriptionPlaceholder?: string;
  checkForbiddenHeaders?: boolean;
  addLabel?: string;
}

export function KeyValueTable({
  rows,
  onChange,
  keyPlaceholder = 'Key',
  valuePlaceholder = 'Value',
  descriptionPlaceholder = 'Description',
  checkForbiddenHeaders = false,
  addLabel = 'Add row',
}: KeyValueTableProps) {
  const listId = checkForbiddenHeaders ? 'forticise-header-suggestions' : undefined;

  const updateRow = (id: string, patch: Partial<KeyValueRow>) => {
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const deleteRow = (id: string) => {
    onChange(rows.filter((r) => r.id !== id));
  };

  const addRow = () => {
    onChange([...rows, createEmptyKeyValueRow()]);
  };

  return (
    <div className="flex flex-col gap-2">
      {checkForbiddenHeaders && (
        <datalist id={listId}>
          {COMMON_HEADER_SUGGESTIONS.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}

      <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left border-collapse min-w-[520px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1625] text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <th className="w-9 px-2.5 py-2 text-center">On</th>
              <th className="px-2.5 py-2 w-[28%]">Key</th>
              <th className="px-2.5 py-2 w-[34%]">Value</th>
              <th className="px-2.5 py-2">Description</th>
              <th className="w-10 px-2 py-2" aria-label="Actions" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400"
                >
                  No entries configured. Click "{addLabel}" to add one.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const forbidden = checkForbiddenHeaders && row.enabled && isForbiddenHeader(row.key);
                return (
                  <tr
                    key={row.id}
                    className={`group transition-colors ${
                      row.enabled
                        ? 'bg-white dark:bg-[#0b101b]'
                        : 'bg-slate-50/70 dark:bg-[#090d16] opacity-65'
                    }`}
                  >
                    <td className="px-2.5 py-1.5 text-center align-top">
                      <input
                        type="checkbox"
                        checked={row.enabled}
                        onChange={(e) => updateRow(row.id, { enabled: e.target.checked })}
                        aria-label={`Enable row ${row.key || 'entry'}`}
                        className="mt-1.5 h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-cyan-500"
                      />
                    </td>
                    <td className="px-1.5 py-1 align-top">
                      <input
                        type="text"
                        list={listId}
                        value={row.key}
                        onChange={(e) => updateRow(row.id, { key: e.target.value })}
                        placeholder={keyPlaceholder}
                        className="w-full px-2 py-1 text-xs font-mono rounded bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-slate-100 dark:focus:bg-[#11192a]"
                      />
                      {forbidden && (
                        <div className="flex items-start gap-1 px-2 pt-1 pb-0.5 text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
                          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                          <span>{getForbiddenHeaderReason(row.key)}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-1.5 py-1 align-top">
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) => updateRow(row.id, { value: e.target.value })}
                        placeholder={valuePlaceholder}
                        className="w-full px-2 py-1 text-xs font-mono rounded bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:bg-slate-100 dark:focus:bg-[#11192a]"
                      />
                    </td>
                    <td className="px-1.5 py-1 align-top">
                      <input
                        type="text"
                        value={row.description ?? ''}
                        onChange={(e) => updateRow(row.id, { description: e.target.value })}
                        placeholder={descriptionPlaceholder}
                        className="w-full px-2 py-1 text-xs rounded bg-transparent text-slate-600 dark:text-slate-400 placeholder:text-slate-400/70 focus:outline-none focus:bg-slate-100 dark:focus:bg-[#11192a]"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center align-top">
                      <button
                        type="button"
                        onClick={() => deleteRow(row.id)}
                        aria-label="Delete row"
                        className="mt-0.5 p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          {addLabel}
        </button>
        {checkForbiddenHeaders && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Browsers restrict certain headers (e.g., User-Agent, Cookie, Host, Origin).
          </p>
        )}
      </div>
    </div>
  );
}
