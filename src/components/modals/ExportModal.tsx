import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { useAppStore } from '@/src/store/useAppStore';
import {
  exportForticiseCollections,
  exportPostmanV21Collection,
} from '@/src/features/import-export/converter';
import { downloadTextFile, sanitizeFilename } from '@/src/utils/id';

export function ExportModal() {
  const open = useAppStore((s) => s.exportModalOpen);
  const setOpen = useAppStore((s) => s.setExportModalOpen);
  const collections = useAppStore((s) => s.collections);
  const addToast = useAppStore((s) => s.addToast);

  const [format, setFormat] = useState<'forticise' | 'postman'>('forticise');
  const [selectedId, setSelectedId] = useState<string>('all');

  if (!open) return null;

  const handleExport = () => {
    if (collections.length === 0) return;

    if (format === 'forticise') {
      const target =
        selectedId === 'all'
          ? collections
          : collections.filter((c) => c.id === selectedId);
      const json = exportForticiseCollections(target);
      const name =
        selectedId === 'all'
          ? 'forticise-collections.json'
          : `${sanitizeFilename(target[0]?.name || 'collection')}.forticise.json`;
      downloadTextFile(name, json, 'application/json');
      addToast({ type: 'success', title: 'Export completed', description: name });
    } else {
      const col =
        collections.find((c) => c.id === selectedId) ?? collections[0];
      const json = exportPostmanV21Collection(col);
      const name = `${sanitizeFilename(col.name)}.postman_collection.json`;
      downloadTextFile(name, json, 'application/json');
      addToast({
        type: 'success',
        title: 'Postman v2.1 export completed',
        description: name,
      });
    }
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1320] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 id="export-modal-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Export Collections
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close export modal"
            className="p-1.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {collections.length === 0 ? (
            <p className="text-slate-500 dark:text-slate-400 py-4 text-center">
              There are no collections to export yet.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300">
                  Export format
                </label>
                <div className="grid grid-cols-1 gap-2">
                  <label className="flex items-start gap-2.5 p-2.5 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#11192a]">
                    <input
                      type="radio"
                      name="export-format"
                      checked={format === 'forticise'}
                      onChange={() => setFormat('forticise')}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        Forticise Native JSON
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Lossless backup of one or all collections including folders, headers, auth, and bodies.
                      </p>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 p-2.5 rounded-md border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#11192a]">
                    <input
                      type="radio"
                      name="export-format"
                      checked={format === 'postman'}
                      onChange={() => {
                        setFormat('postman');
                        if (selectedId === 'all' && collections[0]) {
                          setSelectedId(collections[0].id);
                        }
                      }}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        Postman Collection v2.1
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Compatible with Postman and other OpenAPI / REST clients. Exports a single collection per file.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              <div>
                <label
                  htmlFor="export-collection-select"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Collection
                </label>
                <select
                  id="export-collection-select"
                  value={format === 'postman' && selectedId === 'all' ? collections[0].id : selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                >
                  {format === 'forticise' && (
                    <option value="all">All collections ({collections.length})</option>
                  )}
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.requests.length} requests)
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b101b]">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={collections.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON
          </button>
        </div>
      </div>
    </div>
  );
}
