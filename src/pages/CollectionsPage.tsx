import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Folder,
  FolderPlus,
  Layers,
  Pencil,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ApiCollection, ApiRequest } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { getMethodColorClasses } from '@/src/utils/defaults';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';

export function CollectionsPage() {
  const collections = useAppStore((s) => s.collections);
  const createCollection = useAppStore((s) => s.createCollection);
  const renameCollection = useAppStore((s) => s.renameCollection);
  const deleteCollection = useAppStore((s) => s.deleteCollection);
  const createFolder = useAppStore((s) => s.createFolder);
  const renameFolder = useAppStore((s) => s.renameFolder);
  const deleteFolder = useAppStore((s) => s.deleteFolder);
  const openRequestInTab = useAppStore((s) => s.openRequestInTab);
  const duplicateCollectionRequest = useAppStore((s) => s.duplicateCollectionRequest);
  const renameCollectionRequest = useAppStore((s) => s.renameCollectionRequest);
  const deleteCollectionRequest = useAppStore((s) => s.deleteCollectionRequest);
  const moveCollectionRequest = useAppStore((s) => s.moveCollectionRequest);
  const reorderCollectionRequest = useAppStore((s) => s.reorderCollectionRequest);
  const loadExampleCollection = useAppStore((s) => s.loadExampleCollection);
  const setImportModalOpen = useAppStore((s) => s.setImportModalOpen);

  const [selectedColId, setSelectedColId] = useState<string | null>(
    collections[0]?.id ?? null
  );
  const [newColName, setNewColName] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [editingColName, setEditingColName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');
  const [editingReqId, setEditingReqId] = useState<string | null>(null);
  const [editingReqName, setEditingReqName] = useState('');
  const [pendingDelete, setPendingDelete] = useState<
    | { type: 'collection'; id: string; name: string }
    | { type: 'folder'; colId: string; id: string; name: string }
    | { type: 'request'; colId: string; id: string; name: string }
    | null
  >(null);

  const selectedCol: ApiCollection | undefined =
    collections.find((c) => c.id === selectedColId) ?? collections[0];

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    const created = await createCollection(newColName.trim());
    setSelectedColId(created.id);
    setNewColName('');
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCol || !newFolderName.trim()) return;
    await createFolder(selectedCol.id, newFolderName.trim(), null);
    setNewFolderName('');
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'collection') {
      await deleteCollection(pendingDelete.id);
      if (selectedColId === pendingDelete.id) setSelectedColId(null);
    } else if (pendingDelete.type === 'folder') {
      await deleteFolder(pendingDelete.colId, pendingDelete.id);
    } else {
      await deleteCollectionRequest(pendingDelete.colId, pendingDelete.id);
    }
    setPendingDelete(null);
  };

  const renderRequestRow = (col: ApiCollection, req: ApiRequest, idx: number, total: number) => (
    <div
      key={req.id}
      className="flex flex-wrap sm:flex-nowrap items-center gap-2 px-3 py-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800/70 hover:bg-slate-50 dark:hover:bg-[#11192a] transition-colors"
    >
      <span
        className={`font-mono text-[11px] font-semibold w-14 shrink-0 ${getMethodColorClasses(
          req.method
        )}`}
      >
        {req.method}
      </span>

      <div className="min-w-0 flex-1">
        {editingReqId === req.id ? (
          <input
            type="text"
            autoFocus
            value={editingReqName}
            onChange={(e) => setEditingReqName(e.target.value)}
            onBlur={async () => {
              await renameCollectionRequest(col.id, req.id, editingReqName);
              setEditingReqId(null);
            }}
            onKeyDown={async (e) => {
              if (e.key === 'Enter') {
                await renameCollectionRequest(col.id, req.id, editingReqName);
                setEditingReqId(null);
              }
              if (e.key === 'Escape') setEditingReqId(null);
            }}
            className="w-full max-w-xs px-2 py-0.5 text-xs rounded border border-cyan-500 bg-white dark:bg-[#080c14] text-slate-900 dark:text-slate-100"
          />
        ) : (
          <button
            type="button"
            onClick={() => openRequestInTab(req)}
            className="text-left block w-full"
          >
            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate hover:text-blue-600 dark:hover:text-cyan-400">
              {req.name}
            </p>
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              {req.url || 'No URL configured'}
            </p>
          </button>
        )}
      </div>

      {/* Move to folder selector */}
      <select
        aria-label={`Move ${req.name} to folder`}
        value={req.folderId ?? ''}
        onChange={(e) =>
          moveCollectionRequest(col.id, req.id, col.id, e.target.value || null)
        }
        className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b101b] text-slate-600 dark:text-slate-300 max-w-[130px]"
      >
        <option value="">Root</option>
        {col.folders.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => reorderCollectionRequest(col.id, req.id, 'up')}
          disabled={idx === 0}
          aria-label="Move request up"
          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-25"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => reorderCollectionRequest(col.id, req.id, 'down')}
          disabled={idx === total - 1}
          aria-label="Move request down"
          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-25"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => openRequestInTab(req)}
          aria-label="Open request"
          title="Open in workspace"
          className="p-1 text-slate-500 hover:text-blue-600 dark:hover:text-cyan-400"
        >
          <Play className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setEditingReqId(req.id);
            setEditingReqName(req.name);
          }}
          aria-label="Rename request"
          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => duplicateCollectionRequest(col.id, req.id)}
          aria-label="Duplicate request"
          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() =>
            setPendingDelete({
              type: 'request',
              colId: col.id,
              id: req.id,
              name: req.name,
            })
          }
          aria-label="Delete request"
          className="p-1 text-slate-400 hover:text-rose-500"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#f8fafc] dark:bg-[#080c14]">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Collections
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Organize saved REST requests into collections and folders persisted in IndexedDB.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Upload className="w-3.5 h-3.5" />
              Import
            </button>
          </div>
        </div>

        {/* Create Collection Bar */}
        <form onSubmit={handleCreateCollection} className="flex gap-2 max-w-md">
          <input
            type="text"
            value={newColName}
            onChange={(e) => setNewColName(e.target.value)}
            placeholder="New collection name (e.g., E-commerce API)"
            className="flex-1 px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Create
          </button>
        </form>

        {collections.length === 0 ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] p-10 text-center space-y-3">
            <Layers className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No collections created yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Create your first collection above, import a Postman v2.1 collection, or load the live example collection.
            </p>
            <button
              type="button"
              onClick={() => loadExampleCollection()}
              className="mt-1 px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Load Example Collection
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Collection list */}
            <div className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
              {collections.map((col) => {
                const isSelected = selectedCol?.id === col.id;
                return (
                  <div
                    key={col.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-500/10 text-blue-700 dark:text-cyan-200'
                        : 'hover:bg-slate-50 dark:hover:bg-[#11192a] text-slate-800 dark:text-slate-200'
                    }`}
                    onClick={() => setSelectedColId(col.id)}
                  >
                    {editingColId === col.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingColName}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingColName(e.target.value)}
                        onBlur={async () => {
                          await renameCollection(col.id, editingColName);
                          setEditingColId(null);
                        }}
                        onKeyDown={async (e) => {
                          if (e.key === 'Enter') {
                            await renameCollection(col.id, editingColName);
                            setEditingColId(null);
                          }
                          if (e.key === 'Escape') setEditingColId(null);
                        }}
                        className="flex-1 px-2 py-0.5 text-xs rounded border border-cyan-500 bg-white dark:bg-[#080c14] text-slate-900 dark:text-slate-100"
                      />
                    ) : (
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{col.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {col.folders.length} folders · {col.requests.length} requests
                        </p>
                      </div>
                    )}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingColId(col.id);
                          setEditingColName(col.name);
                        }}
                        aria-label={`Rename ${col.name}`}
                        className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDelete({ type: 'collection', id: col.id, name: col.name });
                        }}
                        aria-label={`Delete ${col.name}`}
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Selected collection detail */}
            {selectedCol && (
              <div className="lg:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {selectedCol.name}
                    </h2>
                    {selectedCol.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {selectedCol.description}
                      </p>
                    )}
                  </div>

                  <form onSubmit={handleCreateFolder} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="New folder name"
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d1320] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      Add folder
                    </button>
                  </form>
                </div>

                {/* Folders */}
                {selectedCol.folders.map((folder) => {
                  const reqs = selectedCol.requests.filter((r) => r.folderId === folder.id);
                  return (
                    <div
                      key={folder.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1625]">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <Folder className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                          {editingFolderId === folder.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingFolderName}
                              onChange={(e) => setEditingFolderName(e.target.value)}
                              onBlur={async () => {
                                await renameFolder(selectedCol.id, folder.id, editingFolderName);
                                setEditingFolderId(null);
                              }}
                              onKeyDown={async (e) => {
                                if (e.key === 'Enter') {
                                  await renameFolder(selectedCol.id, folder.id, editingFolderName);
                                  setEditingFolderId(null);
                                }
                                if (e.key === 'Escape') setEditingFolderId(null);
                              }}
                              className="px-2 py-0.5 text-xs rounded border border-cyan-500 bg-white dark:bg-[#080c14] text-slate-900 dark:text-slate-100"
                            />
                          ) : (
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {folder.name}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {reqs.length}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFolderId(folder.id);
                              setEditingFolderName(folder.name);
                            }}
                            aria-label={`Rename folder ${folder.name}`}
                            className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                type: 'folder',
                                colId: selectedCol.id,
                                id: folder.id,
                                name: folder.name,
                              })
                            }
                            aria-label={`Delete folder ${folder.name}`}
                            className="p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {reqs.length === 0 ? (
                        <p className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400">
                          No requests in this folder yet. Save a request here or move one using the folder dropdown.
                        </p>
                      ) : (
                        reqs.map((r, i) => renderRequestRow(selectedCol, r, i, reqs.length))
                      )}
                    </div>
                  );
                })}

                {/* Root requests */}
                {(() => {
                  const rootReqs = selectedCol.requests.filter((r) => !r.folderId);
                  return (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] overflow-hidden">
                      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1625] text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Root Requests
                        <span className="ml-2 text-[11px] font-normal text-slate-400 tabular-nums">
                          {rootReqs.length}
                        </span>
                      </div>
                      {rootReqs.length === 0 ? (
                        <p className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400">
                          No ungrouped requests at collection root.
                        </p>
                      ) : (
                        rootReqs.map((r, i) => renderRequestRow(selectedCol, r, i, rootReqs.length))
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={
          pendingDelete?.type === 'collection'
            ? `Delete collection "${pendingDelete.name}"?`
            : pendingDelete?.type === 'folder'
            ? `Delete folder "${pendingDelete.name}"?`
            : `Delete request "${pendingDelete?.name}"?`
        }
        description={
          pendingDelete?.type === 'collection'
            ? 'All folders and saved requests inside this collection will be permanently removed from local browser storage.'
            : pendingDelete?.type === 'folder'
            ? 'All nested folders and requests inside this folder will be permanently deleted.'
            : 'This saved request will be permanently removed from the collection.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
