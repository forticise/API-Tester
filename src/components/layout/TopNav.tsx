import {
  Download,
  Menu,
  Moon,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { useAppStore } from '@/src/store/useAppStore';
import { ForticiseLogo } from '@/src/components/common/ForticiseLogo';

export function TopNav() {
  const settings = useAppStore((s) => s.settings);
  const saveState = useAppStore((s) => s.saveState);
  const route = useAppStore((s) => s.route);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const navigate = useAppStore((s) => s.navigate);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const setImportModalOpen = useAppStore((s) => s.setImportModalOpen);
  const setExportModalOpen = useAppStore((s) => s.setExportModalOpen);

  const saveLabel =
    saveState === 'saving' ? 'Saving' : saveState === 'unsaved' ? 'Unsaved changes' : 'Saved locally';

  return (
    <header className="h-12 shrink-0 border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0b101b] px-3 sm:px-4 flex items-center justify-between gap-4 z-20">
      {/* Left zone: Sidebar toggle + Brand + Workspace */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
        >
          <Menu className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded-md pr-1"
        >
          <ForticiseLogo className="w-6 h-6 shrink-0" />
          <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Forticise API Tester
          </span>
        </button>

        <span
          aria-hidden="true"
          className="hidden md:inline text-slate-300 dark:text-slate-700 select-none"
        >
          /
        </span>
        <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px] whitespace-nowrap">
          {settings.workspaceName}
        </span>

        <span
          aria-hidden="true"
          className="hidden lg:inline text-slate-300 dark:text-slate-700 select-none"
        >
          ·
        </span>
        <span
          className={`hidden lg:inline text-xs whitespace-nowrap shrink-0 ${
            saveState === 'unsaved'
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {saveLabel}
        </span>
      </div>

      {/* Right zone: Actions */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setImportModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Import</span>
        </button>

        <button
          type="button"
          onClick={() => setExportModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>

        <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

        <button
          type="button"
          onClick={() => navigate('/settings')}
          aria-label="Settings"
          title="Settings"
          className={`p-1.5 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 ${
            route === '/settings'
              ? 'bg-blue-500/10 text-blue-600 dark:text-cyan-400'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
          className="p-1.5 rounded-md text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
        >
          {settings.theme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
