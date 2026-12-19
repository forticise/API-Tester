import { useState } from 'react';
import { ShieldAlert, Trash2 } from 'lucide-react';
import type { HttpMethod } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { HTTP_METHODS } from '@/src/utils/defaults';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';

export function SettingsPage() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const clearAllLocalData = useAppStore((s) => s.clearAllLocalData);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#f8fafc] dark:bg-[#080c14]">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Preferences are saved locally in your browser via localStorage.
          </p>
        </div>

        {/* Workspace & Appearance */}
        <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Workspace & Appearance
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label
                htmlFor="setting-workspace-name"
                className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Workspace name
              </label>
              <input
                id="setting-workspace-name"
                type="text"
                value={settings.workspaceName}
                onChange={(e) => updateSettings({ workspaceName: e.target.value })}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>

            <div>
              <label
                htmlFor="setting-theme"
                className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Theme preference
              </label>
              <select
                id="setting-theme"
                value={settings.theme}
                onChange={(e) =>
                  updateSettings({ theme: e.target.value === 'light' ? 'light' : 'dark' })
                }
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              >
                <option value="dark">Dark (Default)</option>
                <option value="light">Light</option>
              </select>
            </div>
          </div>
        </section>

        {/* Request Defaults */}
        <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Request Execution & History
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label
                htmlFor="setting-default-method"
                className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Default HTTP method
              </label>
              <select
                id="setting-default-method"
                value={settings.defaultMethod}
                onChange={(e) =>
                  updateSettings({ defaultMethod: e.target.value as HttpMethod })
                }
                className="w-full px-3 py-2 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100"
              >
                {HTTP_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="setting-timeout"
                className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Default request timeout (seconds)
              </label>
              <input
                id="setting-timeout"
                type="number"
                min={1}
                max={300}
                value={Math.round(settings.defaultTimeoutMs / 1000)}
                onChange={(e) => {
                  const sec = Math.max(1, Math.min(300, Number(e.target.value) || 30));
                  updateSettings({ defaultTimeoutMs: sec * 1000 });
                }}
                className="w-full px-3 py-2 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="setting-retention"
                className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                History retention (days)
              </label>
              <input
                id="setting-retention"
                type="number"
                min={1}
                max={365}
                value={settings.historyRetentionDays}
                onChange={(e) => {
                  const days = Math.max(1, Math.min(365, Number(e.target.value) || 30));
                  updateSettings({ historyRetentionDays: days });
                }}
                className="w-full px-3 py-2 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="setting-max-history"
                className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Max history entries
              </label>
              <input
                id="setting-max-history"
                type="number"
                min={25}
                max={2000}
                value={settings.maxHistoryEntries}
                onChange={(e) => {
                  const count = Math.max(25, Math.min(2000, Number(e.target.value) || 250));
                  updateSettings({ maxHistoryEntries: count });
                }}
                className="w-full px-3 py-2 font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={settings.storeSecretsInHistory}
              onChange={(e) => updateSettings({ storeSecretsInHistory: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
            />
            <span>
              Allow saving sensitive header values in request history (disabled by default to avoid exposing tokens).
            </span>
          </label>
        </section>

        {/* Editor & Formatting */}
        <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Editor & Response Formatting
          </h2>

          <div className="space-y-3 text-xs">
            <div className="max-w-xs">
              <label
                htmlFor="setting-font-size"
                className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Editor font size ({settings.editorFontSize}px)
              </label>
              <input
                id="setting-font-size"
                type="range"
                min={11}
                max={18}
                step={1}
                value={settings.editorFontSize}
                onChange={(e) => updateSettings({ editorFontSize: Number(e.target.value) })}
                className="w-full accent-blue-600"
              />
            </div>

            <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.prettyPrintJsonByDefault}
                onChange={(e) =>
                  updateSettings({ prettyPrintJsonByDefault: e.target.checked })
                }
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
              />
              Pretty-print JSON responses by default
            </label>

            <label className="flex items-center gap-2.5 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.wordWrapResponse}
                onChange={(e) => updateSettings({ wordWrapResponse: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
              />
              Wrap long lines in response viewer by default
            </label>
          </div>
        </section>

        {/* Privacy & Local Data */}
        <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Privacy & Local Data
          </h2>

          <div className="flex items-start gap-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <p className="font-medium text-slate-900 dark:text-slate-100">
                Local-only storage notice
              </p>
              <p>
                Forticise API Tester requires no account and sends no collections, requests, authentication tokens, or telemetry to Forticise servers. All saved collections, environments, and history reside exclusively in your browser's IndexedDB and localStorage.
              </p>
              <p>
                Please note that browser storage is <strong className="font-semibold text-slate-800 dark:text-slate-200">not encrypted vault storage</strong>. Anyone with local access to this browser profile could inspect stored values. Do not store sensitive long-lived production secrets unless you understand that risk.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear all local application data
          </button>
        </section>

        {/* About */}
        <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-5 text-xs text-slate-500 dark:text-slate-400">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            About Forticise API Tester
          </h2>
          <p>
            Version 1.0.0 · MIT License · Free and open-source local-first REST API testing client built by Forticise.
          </p>
        </section>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Delete all local data?"
        description="This permanently removes all collections, folders, saved requests, environments, history entries, and preferences stored in this browser. Export any collections you want to keep first."
        confirmLabel="Delete everything"
        destructive
        onConfirm={async () => {
          await clearAllLocalData();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
