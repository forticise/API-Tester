import { AlertCircle, Eraser, Paperclip, Plus, Trash2, Wand2 } from 'lucide-react';
import type { BodyMode, FormDataRow, HttpMethod, RequestBodyConfig } from '@/src/types';
import { createEmptyFormDataRow, METHODS_WITHOUT_BODY } from '@/src/utils/defaults';
import { COMMON_CONTENT_TYPES } from '@/src/utils/headers';
import { formatJson, minifyJson, validateJson } from '@/src/utils/json';
import { formatBytes } from '@/src/utils/id';
import { CodeEditor } from '@/src/components/common/CodeEditor';
import { KeyValueTable } from './KeyValueTable';

interface BodyPanelProps {
  method: HttpMethod;
  body: RequestBodyConfig;
  darkMode: boolean;
  fontSize: number;
  onChange: (body: RequestBodyConfig) => void;
}

const BODY_MODES: Array<{ value: BodyMode; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'json', label: 'JSON' },
  { value: 'raw', label: 'Raw Text' },
  { value: 'form-data', label: 'Form Data' },
  { value: 'urlencoded', label: 'URL Encoded' },
];

export function BodyPanel({ method, body, darkMode, fontSize, onChange }: BodyPanelProps) {
  const noBodyMethod = METHODS_WITHOUT_BODY.has(method);
  const jsonValidation = body.mode === 'json' ? validateJson(body.json) : { valid: true };

  const handleFormatJson = () => {
    const res = formatJson(body.json, 2);
    if (res.ok) {
      onChange({ ...body, json: res.value });
    }
  };

  const handleMinifyJson = () => {
    const res = minifyJson(body.json);
    if (res.ok) {
      onChange({ ...body, json: res.value });
    }
  };

  const updateFormRow = (id: string, patch: Partial<FormDataRow>) => {
    onChange({
      ...body,
      formData: body.formData.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const deleteFormRow = (id: string) => {
    onChange({
      ...body,
      formData: body.formData.filter((r) => r.id !== id),
    });
  };

  return (
    <div className="flex flex-col h-full min-h-[200px] gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-[#11192a] border border-slate-200 dark:border-slate-800">
          {BODY_MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => onChange({ ...body, mode: m.value })}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                body.mode === m.value
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {body.mode === 'json' && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleFormatJson}
              disabled={!jsonValidation.valid}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              <Wand2 className="w-3 h-3" />
              Format JSON
            </button>
            <button
              type="button"
              onClick={handleMinifyJson}
              disabled={!jsonValidation.valid}
              className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              Minify
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...body, json: '' })}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Eraser className="w-3 h-3" />
              Clear
            </button>
          </div>
        )}

        {body.mode === 'raw' && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="raw-content-type"
              className="text-[11px] text-slate-500 dark:text-slate-400"
            >
              Content-Type
            </label>
            <select
              id="raw-content-type"
              value={body.rawContentType}
              onChange={(e) => onChange({ ...body, rawContentType: e.target.value })}
              className="px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            >
              {COMMON_CONTENT_TYPES.map((ct) => (
                <option key={ct} value={ct}>
                  {ct}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {noBodyMethod && body.mode !== 'none' && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>
            {method} requests do not transmit a request body. Forticise will omit this payload when sending.
          </span>
        </div>
      )}

      {body.mode === 'none' && (
        <div className="py-6 text-xs text-slate-500 dark:text-slate-400">
          This request does not have a body payload.
        </div>
      )}

      {body.mode === 'json' && (
        <div className="flex flex-col flex-1 min-h-[160px] gap-1.5">
          <div
            className={`flex-1 min-h-[150px] rounded-md border overflow-hidden bg-slate-50/70 dark:bg-[#080c14] ${
              jsonValidation.valid
                ? 'border-slate-200 dark:border-slate-800'
                : 'border-rose-500/60'
            }`}
          >
            <CodeEditor
              value={body.json}
              onChange={(value) => onChange({ ...body, json: value })}
              language="json"
              darkMode={darkMode}
              fontSize={fontSize}
              ariaLabel="JSON request body editor"
            />
          </div>
          {!jsonValidation.valid && (
            <div className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono">{jsonValidation.error}</span>
            </div>
          )}
        </div>
      )}

      {body.mode === 'raw' && (
        <div className="flex-1 min-h-[160px] rounded-md border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50/70 dark:bg-[#080c14]">
          <CodeEditor
            value={body.raw}
            onChange={(value) => onChange({ ...body, raw: value })}
            language={
              body.rawContentType.includes('xml')
                ? 'xml'
                : body.rawContentType.includes('html')
                ? 'html'
                : body.rawContentType.includes('javascript')
                ? 'javascript'
                : body.rawContentType.includes('json')
                ? 'json'
                : 'text'
            }
            darkMode={darkMode}
            fontSize={fontSize}
            wordWrap
            ariaLabel="Raw request body editor"
          />
        </div>
      )}

      {body.mode === 'urlencoded' && (
        <KeyValueTable
          rows={body.urlEncoded}
          onChange={(urlEncoded) => onChange({ ...body, urlEncoded })}
          keyPlaceholder="Field name"
          valuePlaceholder="Field value"
          addLabel="Add field"
        />
      )}

      {body.mode === 'form-data' && (
        <div className="flex flex-col gap-2">
          <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1625] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="w-9 px-2.5 py-2 text-center">On</th>
                  <th className="px-2.5 py-2 w-[26%]">Key</th>
                  <th className="px-2.5 py-2 w-24">Type</th>
                  <th className="px-2.5 py-2">Value / File</th>
                  <th className="w-10 px-2 py-2" aria-label="Actions" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {body.formData.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      No multipart form fields yet. Add text fields or attach local files.
                    </td>
                  </tr>
                ) : (
                  body.formData.map((row) => (
                    <tr
                      key={row.id}
                      className={
                        row.enabled
                          ? 'bg-white dark:bg-[#0b101b]'
                          : 'bg-slate-50/70 dark:bg-[#090d16] opacity-65'
                      }
                    >
                      <td className="px-2.5 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={row.enabled}
                          onChange={(e) =>
                            updateFormRow(row.id, { enabled: e.target.checked })
                          }
                          aria-label={`Enable form field ${row.key || 'row'}`}
                          className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
                        />
                      </td>
                      <td className="px-1.5 py-1">
                        <input
                          type="text"
                          value={row.key}
                          onChange={(e) => updateFormRow(row.id, { key: e.target.value })}
                          placeholder="Field key"
                          className="w-full px-2 py-1 text-xs font-mono rounded bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-slate-100 dark:focus:bg-[#11192a]"
                        />
                      </td>
                      <td className="px-1.5 py-1">
                        <select
                          value={row.type}
                          onChange={(e) =>
                            updateFormRow(row.id, {
                              type: e.target.value === 'file' ? 'file' : 'text',
                              file: null,
                              fileName: undefined,
                              fileSize: undefined,
                            })
                          }
                          className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-800 dark:text-slate-200"
                        >
                          <option value="text">Text</option>
                          <option value="file">File</option>
                        </select>
                      </td>
                      <td className="px-1.5 py-1">
                        {row.type === 'file' ? (
                          <div className="flex items-center gap-2 px-1">
                            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#11192a] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                              <Paperclip className="w-3 h-3" />
                              Choose file
                              <input
                                type="file"
                                className="sr-only"
                                onChange={(e) => {
                                  const file = e.target.files?.[0] || null;
                                  updateFormRow(row.id, {
                                    file,
                                    fileName: file?.name,
                                    fileSize: file?.size,
                                    fileType: file?.type,
                                  });
                                }}
                              />
                            </label>
                            {row.fileName && (
                              <span className="text-xs font-mono text-slate-600 dark:text-slate-400 truncate max-w-[200px]">
                                {row.fileName}
                                {row.fileSize !== undefined && ` (${formatBytes(row.fileSize)})`}
                              </span>
                            )}
                          </div>
                        ) : (
                          <input
                            type="text"
                            value={row.value}
                            onChange={(e) => updateFormRow(row.id, { value: e.target.value })}
                            placeholder="Field value"
                            className="w-full px-2 py-1 text-xs font-mono rounded bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:bg-slate-100 dark:focus:bg-[#11192a]"
                          />
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => deleteFormRow(row.id)}
                          aria-label="Delete form field"
                          className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                onChange({ ...body, formData: [...body.formData, createEmptyFormDataRow()] })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add field
            </button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Attached files stay in memory for the current session only.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
