import { useEffect } from 'react';
import { useAppStore } from '@/src/store/useAppStore';
import { TopNav } from '@/src/components/layout/TopNav';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { RequestWorkspace } from '@/src/components/request/RequestWorkspace';
import { CollectionsPage } from '@/src/pages/CollectionsPage';
import { HistoryPage } from '@/src/pages/HistoryPage';
import { EnvironmentsPage } from '@/src/pages/EnvironmentsPage';
import { SettingsPage } from '@/src/pages/SettingsPage';
import { HelpPage } from '@/src/pages/HelpPage';
import { CodeGeneratorModal } from '@/src/components/modals/CodeGeneratorModal';
import { ImportModal } from '@/src/components/modals/ImportModal';
import { ExportModal } from '@/src/components/modals/ExportModal';
import { SaveRequestModal } from '@/src/components/modals/SaveRequestModal';
import { ToastContainer } from '@/src/components/common/ToastContainer';
import type { AppRoute } from '@/src/types';

export default function App() {
  const initialize = useAppStore((s) => s.initialize);
  const route = useAppStore((s) => s.route);
  const navigate = useAppStore((s) => s.navigate);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);

  useEffect(() => {
    initialize();

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }

    const onPopState = () => {
      const path = window.location.pathname as AppRoute;
      const valid: AppRoute[] = [
        '/',
        '/collections',
        '/history',
        '/environments',
        '/settings',
        '/help',
      ];
      navigate(valid.includes(path) ? path : '/');
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [initialize, navigate, setSidebarOpen]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#f8fafc] dark:bg-[#080c14] text-slate-900 dark:text-slate-100">
      <TopNav />

      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        <Sidebar />

        <main className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
          {route === '/' && <RequestWorkspace />}
          {route === '/collections' && <CollectionsPage />}
          {route === '/history' && <HistoryPage />}
          {route === '/environments' && <EnvironmentsPage />}
          {route === '/settings' && <SettingsPage />}
          {route === '/help' && <HelpPage />}
        </main>
      </div>

      <CodeGeneratorModal />
      <ImportModal />
      <ExportModal />
      <SaveRequestModal />
      <ToastContainer />
    </div>
  );
}
