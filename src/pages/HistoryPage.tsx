import { useMemo, useState } from 'react';
import { BookmarkPlus, Clock, ExternalLink, Play, Search, Trash2 } from 'lucide-react';
import type { HistoryEntry } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { createBlankRequest, createTabFromRequest, getMethodColorClasses } from '@/src/utils/defaults';
import { formatDuration, formatExactTime } from '@/src/utils/id';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';

const PAGE_SIZE = 25;

export function HistoryPage() {
  const history = useAppStore((s) => s.history);
  const openHistoryEntry = useAppStore((s) => s.openHistoryEntry);
  const deleteHistoryEntry = useAppStore((s) => s.deleteHistoryEntry);
  const clearHistory = useAppStore((s) => s.clearHistory);
  const setSaveRequestModalTabId = useAppStore((s) => s.setSaveRequestModalTabId);
  const navigate = useAppStore((s) => s.navigate);

  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.url.toLowerCase().includes(q) ||
        h.method.toLowerCase().includes(q) ||
        (h.name || '').toLowerCase().includes(q) ||
        String(h.status ?? '').includes(q)
    );
  }, [history, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleSaveHistoryItem = (entry: HistoryEntry) => {
    const req = createBlankRequest({
      name: entry.name || `${entry.method} ${entry.url.split('/').pop() || 'Request'}`,
      method: entry.requestSnapshot.method,
      url: entry.requestSnapshot.url,
      params: entry.requestSnapshot.params.map((p) => ({ ...p })),
      headers: entry.requestSnapshot.headers.map((h) => ({ ...h })),
      body: {
        ...entry.requestSnapshot.body,
        urlEncoded: entry.requestSnapshot.body.urlEncoded.map((r) => ({ ...r })),
        formData: entry.requestSnapshot.body.formData.map((r) => ({ ...r, file: null })),
      },
    });
    const tab = createTabFromRequest(req, true);
    useAppStore.setState((s) => ({
      tabs: [...s.tabs, tab],
      activeTabId: tab.id,
    }));
    navigate('/');
    setSaveRequestModalTabId(tab.id);
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#f8fafc] dark:bg-[#080c14]">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Request History
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Locally recorded executions. Authentication secrets are redacted by default.
            </p>
          </div>
          <button
            type="button"
            disabled={history.length === 0}
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear history
          </button>
        </div>

        <div className="relative max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by method, URL, name, or status..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] p-10 text-center space-y-2">
            <Clock className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {history.length === 0 ? 'No executed requests yet' : 'No matching history entries'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {history.length === 0
                ? 'Run any HTTP request in the workspace to record it here.'
                : 'Try clearing or broadening your search filter.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320]">
              <table className="w-full text-left border-collapse min-w-[680px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1625] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <th className="px-3 py-2.5 w-20">Method</th>
                    <th className="px-3 py-2.5">Endpoint</th>
                    <th className="px-3 py-2.5 w-24">Status</th>
                    <th className="px-3 py-2.5 w-24 text-right">Duration</th>
                    <th className="px-3 py-2.5 w-40">Time</th>
                    <th className="px-3 py-2.5 w-32 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {visible.map((entry) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50 dark:hover:bg-[#11192a] transition-colors"
                    >
                      <td className="px-3 py-2.5">
                        <span
                          className={`font-mono font-semibold ${getMethodColorClasses(
                            entry.method
                          )}`}
                        >
                          {entry.method}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 max-w-[320px]">
                        <p className="font-mono text-slate-900 dark:text-slate-100 truncate">
                          {entry.url || 'Empty URL'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {entry.status ? (
                          <span
                            className={
                              entry.status < 300
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : entry.status < 400
                                ? 'text-blue-600 dark:text-cyan-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }
                          >
                            {entry.status}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-sans text-[11px]">
                            {entry.errorKind === 'cors-or-network'
                              ? 'Blocked'
                              : entry.errorKind === 'timeout'
                              ? 'Timeout'
                              : entry.errorKind === 'aborted'
                              ? 'Cancelled'
                              : 'Error'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {entry.durationMs !== undefined ? formatDuration(entry.durationMs) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatExactTime(entry.timestamp)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openHistoryEntry(entry, false)}
                            title="Open in workspace"
                            aria-label="Open request"
                            className="p-1.5 rounded text-slate-500 hover:text-blue-600 dark:hover:text-cyan-400"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openHistoryEntry(entry, true)}
                            title="Rerun request"
                            aria-label="Rerun request"
                            className="p-1.5 rounded text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveHistoryItem(entry)}
                            title="Save to collection"
                            aria-label="Save to collection"
                            className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteHistoryEntry(entry.id)}
                            title="Delete entry"
                            aria-label="Delete history entry"
                            className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span className="tabular-nums">
                  Page {currentPage} of {totalPages} · {filtered.length} entries
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear all request history?"
        description="This will permanently remove every locally stored history entry from IndexedDB."
        confirmLabel="Clear history"
        destructive
        onConfirm={async () => {
          await clearHistory();
          setConfirmClear(false);
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
