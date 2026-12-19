import { useMemo, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { CodeLanguage } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { generateCodeSnippet } from '@/src/features/code-generator/generator';
import { copyToClipboard } from '@/src/utils/id';
import { CodeEditor, type EditorLanguage } from '@/src/components/common/CodeEditor';

const LANGUAGES: Array<{ id: CodeLanguage; label: string; editorLang: EditorLanguage }> = [
  { id: 'curl', label: 'cURL', editorLang: 'bash' },
  { id: 'javascript-fetch', label: 'JavaScript Fetch', editorLang: 'javascript' },
  { id: 'python-requests', label: 'Python Requests', editorLang: 'python' },
  { id: 'nodejs-fetch', label: 'Node.js', editorLang: 'javascript' },
];

export function CodeGeneratorModal() {
  const open = useAppStore((s) => s.codeModalOpen);
  const setOpen = useAppStore((s) => s.setCodeModalOpen);
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const environments = useAppStore((s) => s.environments);
  const activeEnvironmentId = useAppStore((s) => s.activeEnvironmentId);
  const settings = useAppStore((s) => s.settings);
  const addToast = useAppStore((s) => s.addToast);

  const [language, setLanguage] = useState<CodeLanguage>('curl');
  const [resolveEnv, setResolveEnv] = useState(true);
  const [copied, setCopied] = useState(false);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const activeEnv = environments.find((e) => e.id === activeEnvironmentId) ?? null;

  const snippet = useMemo(() => {
    if (!open || !activeTab) return '';
    return generateCodeSnippet(activeTab.request, language, activeEnv, resolveEnv);
  }, [open, activeTab, language, activeEnv, resolveEnv]);

  if (!open || !activeTab) return null;

  const currentLang = LANGUAGES.find((l) => l.id === language) ?? LANGUAGES[0];

  const handleCopy = async () => {
    const ok = await copyToClipboard(snippet);
    if (ok) {
      setCopied(true);
      addToast({ type: 'success', title: `${currentLang.label} snippet copied` });
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="code-gen-title"
    >
      <div className="w-full max-w-3xl h-[80vh] max-h-[640px] flex flex-col rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1320] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 id="code-gen-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Code Snippet Generator
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generated directly from the current request configuration. Disabled headers and parameters are omitted.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close code generator"
            className="p-1.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-slate-50 dark:bg-[#0b101b]">
          <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-md bg-slate-200/70 dark:bg-[#11192a]">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => setLanguage(lang.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  language === lang.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={resolveEnv}
                onChange={(e) => setResolveEnv(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
              />
              Resolve variables
            </label>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-slate-50/70 dark:bg-[#080c14]">
          <CodeEditor
            value={snippet}
            language={currentLang.editorLang}
            readOnly
            darkMode={settings.theme === 'dark'}
            fontSize={settings.editorFontSize}
            wordWrap
            ariaLabel={`${currentLang.label} generated code`}
          />
        </div>
      </div>
    </div>
  );
}
