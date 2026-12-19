import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileJson, Upload, X } from 'lucide-react';
import { useAppStore } from '@/src/store/useAppStore';
import { importCollectionsFromJson } from '@/src/features/import-export/converter';
import type { ImportResult } from '@/src/types';

export function ImportModal() {
  const open = useAppStore((s) => s.importModalOpen);
  const setOpen = useAppStore((s) => s.setImportModalOpen);
  const importCollections = useAppStore((s) => s.importCollections);
  const addToast = useAppStore((s) => s.addToast);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);

  if (!open) return null;

  const reset = () => {
    setRawText('');
    setError(null);
    setPreview(null);
  };

  const close = () => {
    reset();
    setOpen(false);
  };

  const handleValidate = (text: string) => {
    setRawText(text);
    setError(null);
    setPreview(null);
    if (!text.trim()) return;
    try {
      const result = importCollectionsFromJson(text);
      setPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse imported file.');
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      handleValidate(text);
    } catch {
      setError('Failed to read the selected file.');
    }
  };

  const handleImport = async () => {
    if (!preview) return;
    await importCollections(preview.collections);
    const totalReqs = preview.collections.reduce((sum, c) => sum + c.requests.length, 0);
    addToast({
      type: preview.warnings.length > 0 ? 'warning' : 'success',
      title: `Imported ${preview.collections.length} collection${preview.collections.length === 1 ? '' : 's'}`,
      description: `${totalReqs} request${totalReqs === 1 ? '' : 's'} added locally.${
        preview.warnings.length > 0 ? ` ${preview.warnings.length} compatibility warning(s).` : ''
      }`,
    });
    close();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-xl rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1320] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 id="import-modal-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Import Collections
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Supports Forticise native JSON and Postman Collection v2.1. Imported requests are never executed automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close import modal"
            className="p-1.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#11192a] text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Upload className="w-3.5 h-3.5" />
              Choose JSON file
            </button>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              or paste JSON content below
            </span>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => handleValidate(e.target.value)}
            placeholder='{"info": {"name": "My API", "schema": "..."}, "item": [...]}'
            rows={7}
            spellCheck={false}
            className="w-full p-3 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080c14] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500 resize-y"
          />

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {preview && (
            <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11192a] p-3 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Valid {preview.format === 'postman-v2.1' ? 'Postman Collection v2.1' : 'Forticise JSON'} detected
                </span>
              </div>
              <div className="space-y-1 text-slate-700 dark:text-slate-300">
                {preview.collections.map((c) => (
                  <div key={c.id} className="flex items-center gap-2">
                    <FileJson className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                    <span className="font-medium truncate">{c.name}</span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      ({c.folders.length} folders · {c.requests.length} requests)
                    </span>
                  </div>
                ))}
              </div>
              {preview.warnings.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                  <p className="font-medium text-amber-600 dark:text-amber-400">
                    Compatibility warnings
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                    {preview.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b101b]">
          <button
            type="button"
            onClick={close}
            className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview}
            onClick={handleImport}
            className="px-3.5 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40"
          >
            Import Collection
          </button>
        </div>
      </div>
    </div>
  );
}
