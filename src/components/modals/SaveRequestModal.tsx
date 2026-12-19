import { useEffect, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import { useAppStore } from '@/src/store/useAppStore';

export function SaveRequestModal() {
  const tabId = useAppStore((s) => s.saveRequestModalTabId);
  const setTabId = useAppStore((s) => s.setSaveRequestModalTabId);
  const tabs = useAppStore((s) => s.tabs);
  const collections = useAppStore((s) => s.collections);
  const createCollection = useAppStore((s) => s.createCollection);
  const saveTabToCollection = useAppStore((s) => s.saveTabToCollection);

  const tab = tabs.find((t) => t.id === tabId);

  const [name, setName] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [folderId, setFolderId] = useState('');
  const [newColName, setNewColName] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);

  useEffect(() => {
    if (!tab) return;
    setName(tab.request.name || 'Untitled Request');
    const initialCol =
      tab.request.collectionId && collections.some((c) => c.id === tab.request.collectionId)
        ? tab.request.collectionId
        : collections[0]?.id ?? '';
    setCollectionId(initialCol);
    setFolderId(tab.request.folderId ?? '');
    setCreatingCol(collections.length === 0);
  }, [tab, collections]);

  if (!tabId || !tab) return null;

  const selectedCol = collections.find((c) => c.id === collectionId);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    let targetColId = collectionId;
    if (creatingCol || !targetColId) {
      const col = await createCollection(newColName.trim() || 'My Collection');
      targetColId = col.id;
      setNewColName('');
      setCreatingCol(false);
    }
    await saveTabToCollection(tab.id, targetColId, folderId || null, name.trim() || 'Untitled Request');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-request-title"
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1320] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 id="save-request-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Save Request
          </h2>
          <button
            type="button"
            onClick={() => setTabId(null)}
            aria-label="Close save dialog"
            className="p-1.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Request name
            </label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>

          {!creatingCol && collections.length > 0 ? (
            <>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    Collection
                  </label>
                  <button
                    type="button"
                    onClick={() => setCreatingCol(true)}
                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-cyan-400 hover:underline"
                  >
                    <FolderPlus className="w-3 h-3" />
                    New collection
                  </button>
                </div>
                <select
                  value={collectionId}
                  onChange={(e) => {
                    setCollectionId(e.target.value);
                    setFolderId('');
                  }}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                >
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCol && selectedCol.folders.length > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Folder (optional)
                  </label>
                  <select
                    value={folderId}
                    onChange={(e) => setFolderId(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                  >
                    <option value="">Collection root</option>
                    {selectedCol.folders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium text-slate-700 dark:text-slate-300">
                  New collection name
                </label>
                {collections.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCreatingCol(false)}
                    className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Use existing
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="E-commerce API"
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0b101b]">
          <button
            type="button"
            onClick={() => setTabId(null)}
            className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white"
          >
            Save Request
          </button>
        </div>
      </form>
    </div>
  );
}
