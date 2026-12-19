import { useMemo, useState, useRef, useEffect } from 'react';
import {
  BookOpen,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Trash2,
  Variable,
  X,
} from 'lucide-react';
import type { ApiCollection, ApiRequest, CollectionFolder } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { getMethodColorClasses } from '@/src/utils/defaults';
import { formatRelativeTime } from '@/src/utils/id';

export function Sidebar() {
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const sidebarSection = useAppStore((s) => s.sidebarSection);
  const setSidebarSection = useAppStore((s) => s.setSidebarSection);
  const route = useAppStore((s) => s.route);
  const navigate = useAppStore((s) => s.navigate);

  const collections = useAppStore((s) => s.collections);
  const history = useAppStore((s) => s.history);
  const environments = useAppStore((s) => s.environments);
  const activeEnvironmentId = useAppStore((s) => s.activeEnvironmentId);
  const setActiveEnvironment = useAppStore((s) => s.setActiveEnvironment);
  const openRequestInTab = useAppStore((s) => s.openRequestInTab);
  const openHistoryEntry = useAppStore((s) => s.openHistoryEntry);
  const openNewTab = useAppStore((s) => s.openNewTab);
  const createCollection = useAppStore((s) => s.createCollection);
  const loadExampleCollection = useAppStore((s) => s.loadExampleCollection);
  const deleteHistoryEntry = useAppStore((s) => s.deleteHistoryEntry);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const tabs = useAppStore((s) => s.tabs);

  const [width, setWidth] = useState(272);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCols, setExpandedCols] = useState<Record<string, boolean>>({});
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [creatingCol, setCreatingCol] = useState(false);
  const [newColName, setNewColName] = useState('');
  const draggingRef = useRef(false);

  const activeRequestId = tabs.find((t) => t.id === activeTabId)?.request.id;

  // Auto-expand first collection
  useEffect(() => {
    if (collections.length > 0 && Object.keys(expandedCols).length === 0) {
      setExpandedCols({ [collections[0].id]: true });
    }
  }, [collections, expandedCols]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      const next = Math.min(420, Math.max(220, e.clientX));
      setWidth(next);
    };
    const onMouseUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const allSavedRequests = useMemo(() => {
    const items: Array<{ collection: ApiCollection; request: ApiRequest }> = [];
    for (const col of collections) {
      for (const req of col.requests) {
        items.push({ collection: col, request: req });
      }
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.request.name.toLowerCase().includes(q) ||
        item.request.url.toLowerCase().includes(q) ||
        item.request.method.toLowerCase().includes(q) ||
        item.collection.name.toLowerCase().includes(q)
    );
  }, [collections, searchQuery]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.url.toLowerCase().includes(q) ||
        h.method.toLowerCase().includes(q) ||
        (h.name || '').toLowerCase().includes(q)
    );
  }, [history, searchQuery]);

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    const created = await createCollection(newColName.trim());
    setExpandedCols((prev) => ({ ...prev, [created.id]: true }));
    setNewColName('');
    setCreatingCol(false);
  };

  const navItems: Array<{
    id: typeof sidebarSection;
    label: string;
    icon: typeof Layers;
    targetRoute: typeof route;
  }> = [
    { id: 'collections', label: 'Collections', icon: Layers, targetRoute: '/collections' },
    { id: 'history', label: 'History', icon: Clock, targetRoute: '/history' },
    { id: 'environments', label: 'Environments', icon: Variable, targetRoute: '/environments' },
    { id: 'saved', label: 'Saved requests', icon: Bookmark, targetRoute: '/' },
    { id: 'help', label: 'Documentation / Help', icon: BookOpen, targetRoute: '/help' },
  ];

  const renderFolderTree = (col: ApiCollection, parentId: string | null, depth: number) => {
    const folders = col.folders.filter((f) => (f.parentFolderId ?? null) === parentId);
    const reqs = col.requests.filter((r) => (r.folderId ?? null) === parentId);
    const q = searchQuery.trim().toLowerCase();

    return (
      <>
        {folders.map((folder: CollectionFolder) => {
          const isOpen = expandedFolders[folder.id] ?? true;
          const folderHasMatch =
            !q ||
            folder.name.toLowerCase().includes(q) ||
            col.requests.some(
              (r) =>
                r.folderId === folder.id &&
                (r.name.toLowerCase().includes(q) || r.url.toLowerCase().includes(q))
            );
          if (!folderHasMatch) return null;

          return (
            <div key={folder.id}>
              <button
                type="button"
                onClick={() =>
                  setExpandedFolders((prev) => ({ ...prev, [folder.id]: !isOpen }))
                }
                style={{ paddingLeft: `${depth * 12 + 12}px` }}
                className="w-full flex items-center gap-1.5 pr-2 py-1.5 text-left text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
              >
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                {isOpen ? (
                  <FolderOpen className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                ) : (
                  <Folder className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span className="truncate font-medium">{folder.name}</span>
              </button>
              {isOpen && renderFolderTree(col, folder.id, depth + 1)}
            </div>
          );
        })}

        {reqs.map((req) => {
          if (
            q &&
            !req.name.toLowerCase().includes(q) &&
            !req.url.toLowerCase().includes(q) &&
            !req.method.toLowerCase().includes(q)
          ) {
            return null;
          }
          const isActive = activeRequestId === req.id && route === '/';
          return (
            <button
              key={req.id}
              type="button"
              onClick={() => {
                openRequestInTab(req);
                if (window.innerWidth < 1024) setSidebarOpen(false);
              }}
              style={{ paddingLeft: `${depth * 12 + 22}px` }}
              className={`w-full flex items-center gap-2 pr-2.5 py-1.5 text-left text-xs transition-colors ${
                isActive
                  ? 'bg-blue-500/10 text-blue-700 dark:text-cyan-200'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              }`}
            >
              <span
                className={`font-mono text-[10px] font-semibold w-10 shrink-0 ${getMethodColorClasses(
                  req.method
                )}`}
              >
                {req.method}
              </span>
              <span className="truncate flex-1">{req.name}</span>
            </button>
          );
        })}
      </>
    );
  };

  if (!sidebarOpen) return null;

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/50 z-30 lg:hidden"
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside
        style={{ width: `${width}px` }}
        className="fixed lg:relative inset-y-0 left-0 z-40 lg:z-10 flex shrink-0 flex-col border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0b101b] h-full max-w-[85vw]"
        aria-label="Workspace sidebar"
      >
        {/* Top mobile close */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-slate-800/80 lg:hidden">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Workspace
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation rail + quick view switcher */}
        <div className="flex flex-col border-b border-slate-200 dark:border-slate-800/80 py-1.5 px-1.5 gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isSelected = sidebarSection === item.id;
            const isRouteActive =
              (item.id === 'collections' && route === '/collections') ||
              (item.id === 'history' && route === '/history') ||
              (item.id === 'environments' && route === '/environments') ||
              (item.id === 'help' && route === '/help');

            return (
              <div key={item.id} className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSidebarSection(item.id);
                    if (item.id === 'help') {
                      navigate('/help');
                      if (window.innerWidth < 1024) setSidebarOpen(false);
                    }
                  }}
                  className={`flex-1 flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    isSelected || isRouteActive
                      ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/40 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
                {item.id !== 'saved' && item.id !== 'help' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSidebarSection(item.id);
                      navigate(item.targetRoute);
                      if (window.innerWidth < 1024) setSidebarOpen(false);
                    }}
                    title={`Open full ${item.label} view`}
                    className="px-1.5 py-1 text-[11px] text-slate-400 hover:text-blue-600 dark:hover:text-cyan-400 rounded whitespace-nowrap"
                  >
                    Open
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Filter & primary action */}
        {sidebarSection !== 'help' && (
          <div className="p-2.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  sidebarSection === 'history'
                    ? 'Filter history...'
                    : sidebarSection === 'environments'
                    ? 'Filter environments...'
                    : 'Filter requests...'
                }
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#11192a] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>

            {sidebarSection === 'collections' && (
              <button
                type="button"
                onClick={() => setCreatingCol((v) => !v)}
                title="New collection"
                aria-label="New collection"
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            )}
            {sidebarSection === 'saved' && (
              <button
                type="button"
                onClick={() => openNewTab()}
                title="New request tab"
                aria-label="New request tab"
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Quick Create Collection inline form */}
        {creatingCol && sidebarSection === 'collections' && (
          <form
            onSubmit={handleCreateCollection}
            className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1729] flex flex-col gap-2"
          >
            <input
              type="text"
              autoFocus
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="Collection name"
              className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCreatingCol(false);
                  setNewColName('');
                }}
                className="px-2 py-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 text-xs font-medium rounded bg-blue-600 hover:bg-blue-500 text-white"
              >
                Create
              </button>
            </div>
          </form>
        )}

        {/* Scrollable section content */}
        <div className="flex-1 overflow-y-auto py-1.5">
          {sidebarSection === 'collections' && (
            <>
              {collections.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <Layers className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    No collections yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Group related API requests into folders stored locally in your browser.
                  </p>
                  <div className="mt-3 flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCreatingCol(true)}
                      className="w-full px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white transition-colors"
                    >
                      Create Collection
                    </button>
                    <button
                      type="button"
                      onClick={() => loadExampleCollection()}
                      className="w-full px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      Load Example Collection
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-0.5">
                  {collections.map((col) => {
                    const isExpanded = expandedCols[col.id] ?? false;
                    return (
                      <div key={col.id}>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCols((prev) => ({
                              ...prev,
                              [col.id]: !isExpanded,
                            }))
                          }
                          className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-left text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          )}
                          <span className="truncate flex-1">{col.name}</span>
                          <span className="text-[11px] font-normal text-slate-400 tabular-nums">
                            {col.requests.length}
                          </span>
                        </button>
                        {isExpanded && renderFolderTree(col, null, 1)}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {sidebarSection === 'history' && (
            <>
              {filteredHistory.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <Clock className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    No request history
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Executed requests will appear here automatically without secrets.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {filteredHistory.slice(0, 60).map((entry) => (
                    <div
                      key={entry.id}
                      className="group flex items-start gap-2 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          openHistoryEntry(entry);
                          if (window.innerWidth < 1024) setSidebarOpen(false);
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span
                            className={`font-mono font-semibold ${getMethodColorClasses(
                              entry.method
                            )}`}
                          >
                            {entry.method}
                          </span>
                          {entry.status ? (
                            <span
                              className={`font-mono tabular-nums ${
                                entry.status < 300
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : entry.status < 400
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {entry.status}
                            </span>
                          ) : (
                            <span className="text-slate-400">Error</span>
                          )}
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500 dark:text-slate-400 truncate">
                            {formatRelativeTime(entry.timestamp)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
                          {entry.url || 'Untitled'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHistoryEntry(entry.id)}
                        aria-label="Delete history entry"
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-500 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {sidebarSection === 'environments' && (
            <div className="px-2 space-y-1">
              <button
                type="button"
                onClick={() => setActiveEnvironment(null)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs transition-colors ${
                  activeEnvironmentId === null
                    ? 'bg-blue-500/10 text-blue-700 dark:text-cyan-200 font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <span>No Environment</span>
              </button>
              {environments
                .filter((env) =>
                  env.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
                )
                .map((env) => {
                  const isActive = activeEnvironmentId === env.id;
                  return (
                    <button
                      key={env.id}
                      type="button"
                      onClick={() => setActiveEnvironment(env.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs transition-colors ${
                        isActive
                          ? 'bg-blue-500/10 text-blue-700 dark:text-cyan-200 font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="truncate">{env.name}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {env.variables.filter((v) => v.enabled).length} vars
                      </span>
                    </button>
                  );
                })}
              <button
                type="button"
                onClick={() => {
                  navigate('/environments');
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                className="w-full mt-2 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Manage Environments
              </button>
            </div>
          )}

          {sidebarSection === 'saved' && (
            <>
              {allSavedRequests.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <Bookmark className="w-6 h-6 mx-auto text-slate-400 mb-2" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    No saved requests
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Save requests from the main workspace to find them quickly here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {allSavedRequests.map(({ collection, request }) => (
                    <button
                      key={request.id}
                      type="button"
                      onClick={() => {
                        openRequestInTab(request);
                        if (window.innerWidth < 1024) setSidebarOpen(false);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[10px] font-semibold w-10 shrink-0 ${getMethodColorClasses(
                            request.method
                          )}`}
                        >
                          {request.method}
                        </span>
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {request.name}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate pl-12">
                        {collection.name}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {sidebarSection === 'help' && (
            <div className="px-3 py-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <p className="font-medium text-slate-800 dark:text-slate-200">
                Quick Reference
              </p>
              <p className="leading-relaxed">
                Use <code className="font-mono text-cyan-600 dark:text-cyan-400">{'{{VAR}}'}</code>{' '}
                in URLs, headers, params, or bodies to inject environment variables.
              </p>
              <p className="leading-relaxed">
                Press <kbd className="font-mono px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px]">Ctrl/Cmd + Enter</kbd> to send the active request.
              </p>
              <button
                type="button"
                onClick={() => {
                  navigate('/help');
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                className="w-full mt-2 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Open Documentation
              </button>
            </div>
          )}
        </div>

        {/* Desktop drag resize handle */}
        <div
          onMouseDown={() => {
            draggingRef.current = true;
            document.body.style.cursor = 'col-resize';
          }}
          className="hidden lg:block absolute top-0 right-0 bottom-0 w-1 cursor-col-resize hover:bg-cyan-500/40 transition-colors"
          aria-hidden="true"
        />
      </aside>
    </>
  );
}
