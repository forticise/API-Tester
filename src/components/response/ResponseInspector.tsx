import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Loader2,
  Search,
  ShieldAlert,
  WrapText,
} from 'lucide-react';
import type { ApiResponse, RequestTab } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import {
  copyToClipboard,
  downloadBlob,
  downloadTextFile,
  formatBytes,
  formatDuration,
  formatExactTime,
  getStatusCategory,
} from '@/src/utils/id';
import { CodeEditor, type EditorLanguage } from '@/src/components/common/CodeEditor';

interface ResponseInspectorProps {
  response: ApiResponse | null;
  isLoading: boolean;
  activeTab: RequestTab['activeResponseTab'];
  onTabChange: (tab: RequestTab['activeResponseTab']) => void;
  onCancel: () => void;
  darkMode: boolean;
  fontSize: number;
  prettyPrintDefault: boolean;
  wordWrapDefault: boolean;
}

export function ResponseInspector({
  response,
  isLoading,
  activeTab,
  onTabChange,
  onCancel,
  darkMode,
  fontSize,
  prettyPrintDefault,
  wordWrapDefault,
}: ResponseInspectorProps) {
  const addToast = useAppStore((s) => s.addToast);
  const [pretty, setPretty] = useState(prettyPrintDefault);
  const [wordWrap, setWordWrap] = useState(wordWrapDefault);
  const [searchTerm, setSearchTerm] = useState('');
  const [copied, setCopied] = useState(false);

  const displayText = useMemo(() => {
    if (!response) return '';
    if (response.responseKind === 'json' && pretty && response.parsedJson !== undefined) {
      return JSON.stringify(response.parsedJson, null, 2);
    }
    return response.bodyText;
  }, [response, pretty]);

  const editorLanguage: EditorLanguage = useMemo(() => {
    if (!response) return 'text';
    switch (response.responseKind) {
      case 'json':
        return 'json';
      case 'html':
        return 'html';
      case 'xml':
        return 'xml';
      case 'javascript':
        return 'javascript';
      default:
        return 'text';
    }
  }, [response]);

  const searchMatchCount = useMemo(() => {
    const q = searchTerm.trim();
    if (!q || !displayText) return 0;
    const lowerText = displayText.toLowerCase();
    const lowerQuery = q.toLowerCase();
    let count = 0;
    let pos = 0;
    while ((pos = lowerText.indexOf(lowerQuery, pos)) !== -1) {
      count += 1;
      pos += lowerQuery.length;
    }
    return count;
  }, [searchTerm, displayText]);

  const filteredText = useMemo(() => {
    const q = searchTerm.trim();
    if (!q || !displayText) return displayText;
    const lines = displayText.split('\n');
    const lowerQuery = q.toLowerCase();
    const matched = lines
      .map((line, idx) => ({ line, num: idx + 1 }))
      .filter(({ line }) => line.toLowerCase().includes(lowerQuery));
    if (matched.length === 0) return `No matches found for "${q}".`;
    return matched.map(({ num, line }) => `${num}: ${line}`).join('\n');
  }, [searchTerm, displayText]);

  const handleCopy = async () => {
    if (!displayText) return;
    const ok = await copyToClipboard(displayText);
    if (ok) {
      setCopied(true);
      addToast({ type: 'success', title: 'Response copied to clipboard', durationMs: 2000 });
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    if (!response) return;
    if (response.responseKind === 'binary' && response.bodyBlob) {
      const ext = guessExtension(response.contentType);
      downloadBlob(`forticise-response.${ext}`, response.bodyBlob);
      return;
    }
    const ext =
      response.responseKind === 'json'
        ? 'json'
        : response.responseKind === 'html'
        ? 'html'
        : response.responseKind === 'xml'
        ? 'xml'
        : response.responseKind === 'javascript'
        ? 'js'
        : 'txt';
    downloadTextFile(
      `forticise-response.${ext}`,
      displayText,
      response.contentType || 'text/plain;charset=utf-8'
    );
  };

  if (isLoading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-cyan-400" />
        <div className="space-y-1">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Sending request...
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Waiting for response from server.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-1 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          Cancel request
        </button>
      </div>
    );
  }

  if (!response) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Ready to send
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
          Enter an endpoint URL and click <span className="font-semibold text-slate-700 dark:text-slate-200">Send</span> (or press{' '}
          <kbd className="font-mono px-1 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px]">
            Ctrl/Cmd + Enter
          </kbd>
          ) to execute a live HTTP request and inspect the response here.
        </p>
      </div>
    );
  }

  const statusCat = response.status > 0 ? getStatusCategory(response.status) : null;
  const statusColor =
    statusCat === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : statusCat === 'redirect'
      ? 'text-blue-600 dark:text-cyan-400'
      : statusCat === 'client-error'
      ? 'text-amber-600 dark:text-amber-400'
      : statusCat === 'server-error'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-rose-600 dark:text-rose-400';

  const tabs: Array<{ id: RequestTab['activeResponseTab']; label: string; count?: number }> = [
    { id: 'body', label: 'Body' },
    { id: 'headers', label: 'Headers', count: response.headers.length || undefined },
    { id: 'cookies', label: 'Cookies', count: response.cookies.length || undefined },
    { id: 'details', label: 'Request Details' },
  ];

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Response summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0b101b] shrink-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
          {response.error ? (
            <span className="font-medium text-rose-600 dark:text-rose-400">
              {response.error.kind === 'cors-or-network'
                ? 'Blocked / Network Error'
                : response.error.kind === 'timeout'
                ? 'Timed Out'
                : response.error.kind === 'aborted'
                ? 'Cancelled'
                : 'Validation Error'}
            </span>
          ) : (
            <span className={`font-mono font-semibold tabular-nums ${statusColor}`}>
              {response.status} {response.statusText}
            </span>
          )}

          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {formatDuration(response.durationMs)}
          </span>

          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
            {formatBytes(response.sizeBytes)}
          </span>

          {response.contentType && (
            <>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="hidden sm:inline font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                {response.contentType.split(';')[0]}
              </span>
            </>
          )}
        </div>

        {/* Actions */}
        {!response.error && (
          <div className="flex items-center gap-1.5 shrink-0">
            {response.responseKind !== 'binary' && response.responseKind !== 'empty' && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            )}
            {response.sizeBytes > 0 && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="w-3 h-3" />
                Download
              </button>
            )}
          </div>
        )}
      </div>

      {/* Response tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0b101b] shrink-0">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'border-blue-600 dark:border-cyan-400 text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
                {tab.count ? (
                  <span className="ml-1.5 text-[11px] font-mono tabular-nums text-cyan-600 dark:text-cyan-400">
                    {tab.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {activeTab === 'body' && !response.error && response.responseKind !== 'binary' && response.responseKind !== 'empty' && (
          <div className="flex items-center gap-1.5 py-1">
            {response.responseKind === 'json' && response.parsedJson !== undefined && (
              <button
                type="button"
                onClick={() => setPretty((v) => !v)}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                  pretty
                    ? 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-cyan-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                Pretty
              </button>
            )}
            <button
              type="button"
              onClick={() => setWordWrap((v) => !v)}
              title="Toggle word wrap"
              className={`p-1 rounded border transition-colors ${
                wordWrap
                  ? 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              <WrapText className="w-3.5 h-3.5" />
            </button>
            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search response..."
                aria-label="Search within response body"
                className="w-36 sm:w-44 pl-6 pr-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11192a] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>
            {searchTerm.trim() && (
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {searchMatchCount}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 overflow-auto bg-slate-50/60 dark:bg-[#080c14]">
        {activeTab === 'body' && (
          <>
            {response.error ? (
              <div className="p-5 max-w-2xl space-y-3">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-rose-500/10 text-rose-500">
                    {response.error.kind === 'cors-or-network' ? (
                      <ShieldAlert className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {response.error.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {response.error.message}
                    </p>
                  </div>
                </div>

                {response.error.details && response.error.details.length > 0 && (
                  <ul className="pl-11 space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-disc">
                    {response.error.details.map((detail, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {detail}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : response.responseKind === 'empty' ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                The server returned an empty response body (0 bytes).
              </div>
            ) : response.responseKind === 'binary' ? (
              <div className="p-6 max-w-lg space-y-3">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Binary response received
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Content-Type: <code className="font-mono">{response.contentType || 'application/octet-stream'}</code> · Size:{' '}
                  <span className="font-mono tabular-nums">{formatBytes(response.sizeBytes)}</span>
                </p>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download file
                </button>
              </div>
            ) : (
              <div className="flex flex-col h-full min-h-[180px]">
                {response.responseKind === 'html' && (
                  <div className="px-3 py-1.5 text-[11px] bg-slate-100 dark:bg-[#0f1625] border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                    HTML source is displayed as inert text for safety. Scripts and markup are never executed.
                  </div>
                )}
                {response.jsonParseError && (
                  <div className="px-3 py-1.5 text-[11px] bg-amber-500/10 border-b border-amber-500/20 text-amber-700 dark:text-amber-300">
                    Could not parse response as valid JSON: {response.jsonParseError}
                  </div>
                )}
                <div className="flex-1 min-h-0">
                  <CodeEditor
                    value={searchTerm.trim() ? filteredText : displayText}
                    language={searchTerm.trim() ? 'text' : editorLanguage}
                    readOnly
                    darkMode={darkMode}
                    fontSize={fontSize}
                    wordWrap={wordWrap}
                    ariaLabel="Response body viewer"
                  />
                </div>
              </div>
            )}
          </>
        )}

        {activeTab === 'headers' && (
          <div className="p-3 sm:p-4">
            {response.headers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No response headers exposed by the browser. Cross-origin servers only expose CORS-safelisted headers unless configured with Access-Control-Expose-Headers.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#0f1625] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <th className="px-3 py-2 w-[32%]">Header</th>
                      <th className="px-3 py-2">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                    {response.headers.map((h, i) => (
                      <tr key={`${h.key}-${i}`} className="bg-white dark:bg-[#0b101b]">
                        <td className="px-3 py-2 font-mono text-cyan-700 dark:text-cyan-400 break-all">
                          {h.key}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-800 dark:text-slate-200 break-all">
                          {h.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'cookies' && (
          <div className="p-3 sm:p-4 space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
              {response.cookiesNote}
            </p>
            {response.cookies.length > 0 && (
              <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#0f1625] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <th className="px-3 py-2 w-[32%]">Name</th>
                      <th className="px-3 py-2">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                    {response.cookies.map((c, i) => (
                      <tr key={`${c.name}-${i}`} className="bg-white dark:bg-[#0b101b]">
                        <td className="px-3 py-2 font-mono text-slate-900 dark:text-slate-100">
                          {c.name}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-300 break-all">
                          {c.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'details' && (
          <div className="p-3 sm:p-4 space-y-4 text-xs max-w-3xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Method</p>
                <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {response.requestSnapshot.method}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Executed at</p>
                <p className="font-mono text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                  {formatExactTime(response.requestSnapshot.startedAt)}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Resolved URL</p>
                <p className="font-mono text-slate-900 dark:text-slate-100 mt-0.5 break-all">
                  {response.requestSnapshot.url}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Duration</p>
                <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                  {formatDuration(response.durationMs)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Timeout limit</p>
                <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                  {(response.requestSnapshot.timeoutMs / 1000).toFixed(1)} s
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200 mb-2">
                Request headers sent (sensitive values redacted)
              </p>
              {response.requestSnapshot.headers.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400">No custom headers sent.</p>
              ) : (
                <div className="rounded-md border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                  {response.requestSnapshot.headers.map((h, i) => (
                    <div
                      key={`${h.key}-${i}`}
                      className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 px-3 py-1.5 bg-white dark:bg-[#0b101b]"
                    >
                      <span className="font-mono text-cyan-700 dark:text-cyan-400 sm:w-44 shrink-0 break-all">
                        {h.key}
                      </span>
                      <span className="font-mono text-slate-700 dark:text-slate-300 break-all">
                        {h.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {response.requestSnapshot.bodyPreview && (
              <div>
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200 mb-2">
                  Body preview ({response.requestSnapshot.bodyMode})
                </p>
                <pre className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b101b] font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap break-words max-h-60">
                  {response.requestSnapshot.bodyPreview}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function guessExtension(contentType: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('gif')) return 'gif';
  if (ct.includes('pdf')) return 'pdf';
  if (ct.includes('zip')) return 'zip';
  if (ct.includes('audio/mpeg')) return 'mp3';
  if (ct.includes('video/mp4')) return 'mp4';
  return 'bin';
}
