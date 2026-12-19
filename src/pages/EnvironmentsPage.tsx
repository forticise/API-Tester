import { useState } from 'react';
import { Check, Eye, EyeOff, Plus, Trash2, Variable } from 'lucide-react';
import type { Environment, EnvironmentVariable } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { createId } from '@/src/utils/id';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';

export function EnvironmentsPage() {
  const environments = useAppStore((s) => s.environments);
  const activeEnvironmentId = useAppStore((s) => s.activeEnvironmentId);
  const setActiveEnvironment = useAppStore((s) => s.setActiveEnvironment);
  const createEnvironment = useAppStore((s) => s.createEnvironment);
  const updateEnvironment = useAppStore((s) => s.updateEnvironment);
  const deleteEnvironment = useAppStore((s) => s.deleteEnvironment);

  const [selectedId, setSelectedId] = useState<string | null>(
    activeEnvironmentId ?? environments[0]?.id ?? null
  );
  const [newEnvName, setNewEnvName] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<Environment | null>(null);

  const selectedEnv =
    environments.find((e) => e.id === selectedId) ?? environments[0] ?? null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEnvName.trim()) return;
    const created = await createEnvironment(newEnvName.trim());
    setSelectedId(created.id);
    setNewEnvName('');
  };

  const updateVar = async (varId: string, patch: Partial<EnvironmentVariable>) => {
    if (!selectedEnv) return;
    await updateEnvironment({
      ...selectedEnv,
      variables: selectedEnv.variables.map((v) =>
        v.id === varId ? { ...v, ...patch } : v
      ),
    });
  };

  const addVar = async () => {
    if (!selectedEnv) return;
    await updateEnvironment({
      ...selectedEnv,
      variables: [
        ...selectedEnv.variables,
        {
          id: createId('var'),
          key: '',
          value: '',
          secret: false,
          enabled: true,
          description: '',
        },
      ],
    });
  };

  const deleteVar = async (varId: string) => {
    if (!selectedEnv) return;
    await updateEnvironment({
      ...selectedEnv,
      variables: selectedEnv.variables.filter((v) => v.id !== varId),
    });
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#f8fafc] dark:bg-[#080c14]">
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Environments
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Define reusable variables like <code className="font-mono text-cyan-600 dark:text-cyan-400">BASE_URL</code> or{' '}
            <code className="font-mono text-cyan-600 dark:text-cyan-400">API_TOKEN</code> and reference them with{' '}
            <code className="font-mono">{'{{VARIABLE_NAME}}'}</code>.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex gap-2 max-w-md">
          <input
            type="text"
            value={newEnvName}
            onChange={(e) => setNewEnvName(e.target.value)}
            placeholder="New environment (e.g., Staging, Production)"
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

        {environments.length === 0 ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] p-10 text-center space-y-2">
            <Variable className="w-8 h-8 mx-auto text-slate-400" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No environments yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create Development, Staging, or Production environments to switch endpoints and tokens quickly.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
              {environments.map((env) => {
                const isSelected = selectedEnv?.id === env.id;
                const isActive = activeEnvironmentId === env.id;
                return (
                  <div
                    key={env.id}
                    onClick={() => setSelectedId(env.id)}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-500/10 text-blue-700 dark:text-cyan-200'
                        : 'hover:bg-slate-50 dark:hover:bg-[#11192a] text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold truncate">{env.name}</p>
                        {isActive && (
                          <span className="text-[11px] font-normal text-emerald-600 dark:text-emerald-400">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {env.variables.length} variable{env.variables.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(env);
                      }}
                      aria-label={`Delete ${env.name}`}
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedEnv && (
              <div className="lg:col-span-8 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={selectedEnv.name}
                    onChange={(e) =>
                      updateEnvironment({ ...selectedEnv, name: e.target.value })
                    }
                    aria-label="Environment name"
                    className="px-2.5 py-1.5 text-sm font-semibold rounded-md border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setActiveEnvironment(
                        activeEnvironmentId === selectedEnv.id ? null : selectedEnv.id
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      activeEnvironmentId === selectedEnv.id
                        ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                        : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {activeEnvironmentId === selectedEnv.id && <Check className="w-3.5 h-3.5" />}
                    {activeEnvironmentId === selectedEnv.id ? 'Active Environment' : 'Set as Active'}
                  </button>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320]">
                  <table className="w-full text-left border-collapse min-w-[560px] text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1625] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        <th className="w-9 px-2.5 py-2 text-center">On</th>
                        <th className="px-2.5 py-2 w-[26%]">Variable</th>
                        <th className="px-2.5 py-2 w-[36%]">Value</th>
                        <th className="w-20 px-2.5 py-2 text-center">Secret</th>
                        <th className="w-10 px-2 py-2" aria-label="Delete" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                      {selectedEnv.variables.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-3 py-6 text-center text-slate-500 dark:text-slate-400"
                          >
                            No variables yet. Click "Add variable" below.
                          </td>
                        </tr>
                      ) : (
                        selectedEnv.variables.map((v) => {
                          const isMasked = v.secret && !revealedIds[v.id];
                          return (
                            <tr key={v.id}>
                              <td className="px-2.5 py-1.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={v.enabled}
                                  onChange={(e) =>
                                    updateVar(v.id, { enabled: e.target.checked })
                                  }
                                  aria-label={`Enable ${v.key || 'variable'}`}
                                  className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
                                />
                              </td>
                              <td className="px-1.5 py-1">
                                <input
                                  type="text"
                                  value={v.key}
                                  onChange={(e) => updateVar(v.id, { key: e.target.value })}
                                  placeholder="BASE_URL"
                                  className="w-full px-2 py-1 font-mono rounded bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-slate-100 dark:focus:bg-[#11192a]"
                                />
                              </td>
                              <td className="px-1.5 py-1">
                                <div className="flex items-center gap-1">
                                  <input
                                    type={isMasked ? 'password' : 'text'}
                                    value={v.value}
                                    onChange={(e) => updateVar(v.id, { value: e.target.value })}
                                    placeholder="Value"
                                    autoComplete="off"
                                    className="flex-1 min-w-0 px-2 py-1 font-mono rounded bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-slate-100 dark:focus:bg-[#11192a]"
                                  />
                                  {v.secret && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRevealedIds((prev) => ({
                                          ...prev,
                                          [v.id]: !prev[v.id],
                                        }))
                                      }
                                      aria-label={isMasked ? 'Reveal secret' : 'Hide secret'}
                                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                    >
                                      {isMasked ? (
                                        <Eye className="w-3.5 h-3.5" />
                                      ) : (
                                        <EyeOff className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="px-2.5 py-1.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={v.secret}
                                  onChange={(e) =>
                                    updateVar(v.id, { secret: e.target.checked })
                                  }
                                  aria-label={`Mask ${v.key || 'variable'} as secret`}
                                  className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
                                />
                              </td>
                              <td className="px-2 py-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => deleteVar(v.id)}
                                  aria-label="Delete variable"
                                  className="p-1 text-slate-400 hover:text-rose-500"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={addVar}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add variable
                  </button>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Browser IndexedDB is not encrypted vault storage. Avoid storing long-lived production secrets.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Delete environment "${deleteTarget?.name}"?`}
        description="All variables inside this environment will be permanently deleted from local storage."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteEnvironment(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
