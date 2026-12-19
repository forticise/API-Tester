import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Code2,
  Copy,
  Plus,
  Save,
  Send,
  Square,
  X,
} from 'lucide-react';
import type { HttpMethod, KeyValueRow, RequestTab } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { getMethodColorClasses, HTTP_METHODS } from '@/src/utils/defaults';
import { buildVariableMap, extractTemplateVariables } from '@/src/utils/env';
import { parseQueryParamsFromUrl, syncUrlWithParams } from '@/src/utils/url';
import { KeyValueTable } from './KeyValueTable';
import { AuthPanel } from './AuthPanel';
import { BodyPanel } from './BodyPanel';
import { ResponseInspector } from '@/src/components/response/ResponseInspector';

export function RequestWorkspace() {
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openNewTab = useAppStore((s) => s.openNewTab);
  const closeTab = useAppStore((s) => s.closeTab);
  const duplicateTab = useAppStore((s) => s.duplicateTab);
  const updateTabRequest = useAppStore((s) => s.updateTabRequest);
  const setTabConfigTab = useAppStore((s) => s.setTabConfigTab);
  const setTabResponseTab = useAppStore((s) => s.setTabResponseTab);
  const sendTabRequest = useAppStore((s) => s.sendTabRequest);
  const cancelTabRequest = useAppStore((s) => s.cancelTabRequest);
  const saveTabInPlace = useAppStore((s) => s.saveTabInPlace);
  const setCodeModalOpen = useAppStore((s) => s.setCodeModalOpen);

  const environments = useAppStore((s) => s.environments);
  const activeEnvironmentId = useAppStore((s) => s.activeEnvironmentId);
  const setActiveEnvironment = useAppStore((s) => s.setActiveEnvironment);
  const settings = useAppStore((s) => s.settings);

  const [editingName, setEditingName] = useState(false);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const activeEnv = useMemo(
    () => environments.find((e) => e.id === activeEnvironmentId) ?? null,
    [environments, activeEnvironmentId]
  );

  const unresolvedInUrl = useMemo(() => {
    if (!activeTab) return [];
    const vars = buildVariableMap(activeEnv);
    return extractTemplateVariables(activeTab.request.url).filter((name) => !vars.has(name));
  }, [activeTab, activeEnv]);

  // Ctrl/Cmd + Enter shortcut to send request
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && activeTab) {
        e.preventDefault();
        if (!activeTab.isLoading) {
          sendTabRequest(activeTab.id);
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && activeTab) {
        e.preventDefault();
        saveTabInPlace(activeTab.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, sendTabRequest, saveTabInPlace]);

  if (!activeTab) return null;

  const req = activeTab.request;

  const handleUrlChange = (nextUrl: string) => {
    updateTabRequest(activeTab.id, (prev) => ({
      ...prev,
      url: nextUrl,
      params: parseQueryParamsFromUrl(nextUrl, prev.params),
    }));
  };

  const handleParamsChange = (nextParams: KeyValueRow[]) => {
    updateTabRequest(activeTab.id, (prev) => ({
      ...prev,
      params: nextParams,
      url: syncUrlWithParams(prev.url, nextParams),
    }));
  };

  const enabledParamCount = req.params.filter((p) => p.enabled && p.key.trim()).length;
  const enabledHeaderCount = req.headers.filter((h) => h.enabled && h.key.trim()).length;

  const configTabs: Array<{ id: RequestTab['activeConfigTab']; label: string; count?: number }> = [
    { id: 'params', label: 'Params', count: enabledParamCount || undefined },
    { id: 'auth', label: 'Authorization' },
    { id: 'headers', label: 'Headers', count: enabledHeaderCount || undefined },
    { id: 'body', label: 'Body' },
    { id: 'scripts', label: 'Scripts' },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeTab.isLoading) {
      cancelTabRequest(activeTab.id);
    } else {
      sendTabRequest(activeTab.id);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-[#f8fafc] dark:bg-[#080c14]">
      {/* Request tab strip */}
      <div className="flex items-center border-b border-slate-200 dark:border-slate-800/90 bg-slate-100/70 dark:bg-[#0a0f1a] overflow-x-auto shrink-0">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setActiveTab(tab.id);
              }}
              className={`group flex items-center gap-2 px-3 py-2 text-xs border-r border-slate-200 dark:border-slate-800/80 cursor-pointer max-w-[210px] min-w-[110px] shrink-0 transition-colors ${
                isActive
                  ? 'bg-white dark:bg-[#080c14] text-slate-900 dark:text-slate-100 border-b-2 border-b-blue-600 dark:border-b-cyan-400'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-white/60 dark:hover:bg-[#0d1320]'
              }`}
            >
              <span
                className={`font-mono text-[10px] font-semibold shrink-0 ${getMethodColorClasses(
                  tab.request.method
                )}`}
              >
                {tab.request.method}
              </span>
              <span className="truncate flex-1">
                {tab.request.name || 'Untitled'}
              </span>
              {tab.isDirty && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title="Unsaved changes" />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.id);
                }}
                aria-label={`Close ${tab.request.name}`}
                className="p-0.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => openNewTab()}
          aria-label="New request tab"
          title="New request tab"
          className="px-2.5 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-slate-800/60 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Request title, actions & environment selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0b101b] shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {editingName ? (
            <input
              type="text"
              autoFocus
              value={req.name}
              onChange={(e) =>
                updateTabRequest(activeTab.id, (prev) => ({ ...prev, name: e.target.value }))
              }
              onBlur={() => setEditingName(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') setEditingName(false);
              }}
              aria-label="Request name"
              className="px-2 py-0.5 text-sm font-medium rounded border border-cyan-500 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none max-w-xs w-full"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingName(true)}
              title="Click to rename request"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-cyan-400 truncate max-w-xs text-left"
            >
              {req.name || 'Untitled Request'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <select
            aria-label="Active environment"
            value={activeEnvironmentId ?? ''}
            onChange={(e) => setActiveEnvironment(e.target.value || null)}
            className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#11192a] text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-cyan-500 max-w-[160px]"
          >
            <option value="">No environment</option>
            {environments.map((env) => (
              <option key={env.id} value={env.id}>
                {env.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => saveTabInPlace(activeTab.id)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>

          <button
            type="button"
            onClick={() => duplicateTab(activeTab.id)}
            title="Duplicate request"
            aria-label="Duplicate request"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setCodeModalOpen(true)}
            title="Generate code snippet"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Code</span>
          </button>
        </div>
      </div>

      {/* URL bar */}
      <form
        onSubmit={handleSubmit}
        className="px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0b101b] shrink-0"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#080c14] focus-within:ring-2 focus-within:ring-cyan-500/70 focus-within:border-cyan-500 overflow-hidden">
            <select
              aria-label="HTTP method"
              value={req.method}
              onChange={(e) =>
                updateTabRequest(activeTab.id, (prev) => ({
                  ...prev,
                  method: e.target.value as HttpMethod,
                }))
              }
              className={`px-3 py-2 text-xs font-mono font-semibold bg-transparent border-r border-slate-200 dark:border-slate-800 focus:outline-none cursor-pointer shrink-0 ${getMethodColorClasses(
                req.method
              )}`}
            >
              {HTTP_METHODS.map((m) => (
                <option key={m} value={m} className="bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100">
                  {m}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={req.url}
              onChange={(e) => handleUrlChange(e.target.value)}
              placeholder="https://api.example.com/v1/resource or {{BASE_URL}}/posts/1"
              aria-label="Request URL"
              spellCheck={false}
              className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-[13px] font-mono bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          {activeTab.isLoading ? (
            <button
              type="button"
              onClick={() => cancelTabRequest(activeTab.id)}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-md bg-rose-600 hover:bg-rose-500 text-white transition-colors shrink-0 whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Cancel
            </button>
          ) : (
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white transition-colors shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          )}
        </div>

        {unresolvedInUrl.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>
              Unresolved variable{unresolvedInUrl.length > 1 ? 's' : ''}:{' '}
              <span className="font-mono">
                {unresolvedInUrl.map((v) => `{{${v}}}`).join(', ')}
              </span>
              {activeEnv ? ` in "${activeEnv.name}"` : ' (no active environment selected)'}.
            </span>
          </div>
        )}
      </form>

      {/* Split Workspace: Request Config (top) & Response Inspector (bottom) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden">
        {/* Request Configuration Panel */}
        <section
          className="flex flex-col lg:h-[44%] min-h-[240px] border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0b101b]"
          aria-label="Request configuration"
        >
          <div className="flex items-center gap-0.5 px-3 sm:px-4 border-b border-slate-200 dark:border-slate-800/80 overflow-x-auto shrink-0">
            {configTabs.map((ct) => {
              const isSelected = activeTab.activeConfigTab === ct.id;
              return (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => setTabConfigTab(activeTab.id, ct.id)}
                  className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'border-blue-600 dark:border-cyan-400 text-slate-900 dark:text-slate-100'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {ct.label}
                  {ct.count ? (
                    <span className="ml-1.5 text-[11px] font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                      {ct.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-4 min-h-0">
            {activeTab.activeConfigTab === 'params' && (
              <KeyValueTable
                rows={req.params}
                onChange={handleParamsChange}
                keyPlaceholder="Query key"
                valuePlaceholder="Value"
                addLabel="Add parameter"
              />
            )}

            {activeTab.activeConfigTab === 'auth' && (
              <AuthPanel
                auth={req.auth}
                onChange={(auth) => updateTabRequest(activeTab.id, (prev) => ({ ...prev, auth }))}
              />
            )}

            {activeTab.activeConfigTab === 'headers' && (
              <KeyValueTable
                rows={req.headers}
                onChange={(headers) =>
                  updateTabRequest(activeTab.id, (prev) => ({ ...prev, headers }))
                }
                keyPlaceholder="Header name"
                valuePlaceholder="Header value"
                checkForbiddenHeaders
                addLabel="Add header"
              />
            )}

            {activeTab.activeConfigTab === 'body' && (
              <BodyPanel
                method={req.method}
                body={req.body}
                darkMode={settings.theme === 'dark'}
                fontSize={settings.editorFontSize}
                onChange={(body) => updateTabRequest(activeTab.id, (prev) => ({ ...prev, body }))}
              />
            )}

            {activeTab.activeConfigTab === 'scripts' && (
              <div className="max-w-xl py-4 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Pre-request and test scripts
                </p>
                <p className="leading-relaxed">
                  Arbitrary script execution is intentionally omitted in this initial release to avoid unsafe client-side code evaluation and keep the static browser runtime hardened. A sandboxed Web Worker runner is planned for a future version.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Response Inspector Panel */}
        <section
          className="flex-1 min-h-[280px] flex flex-col bg-[#f8fafc] dark:bg-[#080c14]"
          aria-label="API response inspector"
        >
          <ResponseInspector
            response={activeTab.response}
            isLoading={activeTab.isLoading}
            activeTab={activeTab.activeResponseTab}
            onTabChange={(tab) => setTabResponseTab(activeTab.id, tab)}
            onCancel={() => cancelTabRequest(activeTab.id)}
            darkMode={settings.theme === 'dark'}
            fontSize={settings.editorFontSize}
            prettyPrintDefault={settings.prettyPrintJsonByDefault}
            wordWrapDefault={settings.wordWrapResponse}
          />
        </section>
      </div>
    </div>
  );
}
