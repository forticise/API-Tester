import { useState } from 'react';
import { Eye, EyeOff, Info, ShieldAlert } from 'lucide-react';
import type { AuthConfig, AuthType } from '@/src/types';

interface AuthPanelProps {
  auth: AuthConfig;
  onChange: (auth: AuthConfig) => void;
}

const AUTH_OPTIONS: Array<{ value: AuthType; label: string }> = [
  { value: 'none', label: 'No Auth' },
  { value: 'api-key', label: 'API Key' },
  { value: 'bearer', label: 'Bearer Token' },
  { value: 'basic', label: 'Basic Auth' },
  { value: 'oauth2', label: 'OAuth 2.0' },
];

export function AuthPanel({ auth, onChange }: AuthPanelProps) {
  const [showSecret, setShowSecret] = useState(false);

  const setType = (type: AuthType) => {
    onChange({
      ...auth,
      type,
      apiKey: auth.apiKey ?? { key: 'X-API-Key', value: '', in: 'header' },
      bearer: auth.bearer ?? { token: '' },
      basic: auth.basic ?? { username: '', password: '' },
      oauth2: auth.oauth2 ?? {
        token: '',
        headerPrefix: 'Bearer',
        authUrl: '',
        tokenUrl: '',
        clientId: '',
        scope: '',
        redirectUri: typeof window !== 'undefined' ? `${window.location.origin}/oauth/callback` : '',
        grantType: 'manual',
      },
    });
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <div className="flex flex-wrap items-center gap-3">
        <label
          htmlFor="auth-type-select"
          className="text-xs font-medium text-slate-600 dark:text-slate-400"
        >
          Authentication type
        </label>
        <select
          id="auth-type-select"
          value={auth.type}
          onChange={(e) => setType(e.target.value as AuthType)}
          className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
        >
          {AUTH_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {auth.type !== 'none' && (
          <button
            type="button"
            onClick={() => setShowSecret((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 ml-auto"
          >
            {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showSecret ? 'Hide secrets' : 'Show secrets'}
          </button>
        )}
      </div>

      {auth.type === 'none' && (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
          This request will be sent without automatically adding authentication headers or query parameters.
        </p>
      )}

      {auth.type === 'api-key' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Key name
            </label>
            <input
              type="text"
              value={auth.apiKey?.key ?? ''}
              onChange={(e) =>
                onChange({
                  ...auth,
                  apiKey: { ...auth.apiKey!, key: e.target.value },
                })
              }
              placeholder="X-API-Key"
              className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Add to
            </label>
            <select
              value={auth.apiKey?.in ?? 'header'}
              onChange={(e) =>
                onChange({
                  ...auth,
                  apiKey: {
                    ...auth.apiKey!,
                    in: e.target.value === 'query' ? 'query' : 'header',
                  },
                })
              }
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            >
              <option value="header">Header</option>
              <option value="query">Query Params</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Key value
            </label>
            <input
              type={showSecret ? 'text' : 'password'}
              value={auth.apiKey?.value ?? ''}
              onChange={(e) =>
                onChange({
                  ...auth,
                  apiKey: { ...auth.apiKey!, value: e.target.value },
                })
              }
              placeholder="Enter API key or {{API_KEY}}"
              autoComplete="off"
              className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>
        </div>
      )}

      {auth.type === 'bearer' && (
        <div className="space-y-2 pt-1">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Token
          </label>
          <input
            type={showSecret ? 'text' : 'password'}
            value={auth.bearer?.token ?? ''}
            onChange={(e) =>
              onChange({
                ...auth,
                bearer: { token: e.target.value },
              })
            }
            placeholder="Paste bearer token or {{API_TOKEN}}"
            autoComplete="off"
            className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Sends <code className="font-mono">Authorization: Bearer &lt;token&gt;</code> with the request.
          </p>
        </div>
      )}

      {auth.type === 'basic' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Username
            </label>
            <input
              type="text"
              value={auth.basic?.username ?? ''}
              onChange={(e) =>
                onChange({
                  ...auth,
                  basic: { ...auth.basic!, username: e.target.value },
                })
              }
              placeholder="Username"
              autoComplete="off"
              className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Password
            </label>
            <input
              type={showSecret ? 'text' : 'password'}
              value={auth.basic?.password ?? ''}
              onChange={(e) =>
                onChange({
                  ...auth,
                  basic: { ...auth.basic!, password: e.target.value },
                })
              }
              placeholder="Password"
              autoComplete="off"
              className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>
          <p className="sm:col-span-2 text-[11px] text-slate-500 dark:text-slate-400">
            Credentials are encoded locally in the browser as UTF-8 Base64 in the{' '}
            <code className="font-mono">Authorization: Basic</code> header.
          </p>
        </div>
      )}

      {auth.type === 'oauth2' && (
        <div className="space-y-4 pt-1">
          <div className="flex items-start gap-2.5 rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#11192a] p-3 text-xs text-slate-600 dark:text-slate-300">
            <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium text-slate-900 dark:text-slate-100">
                Manual access token mode
              </p>
              <p className="leading-relaxed">
                This release supports manual bearer access token entry and storing OAuth 2.0 metadata. Automated browser authorization-code/PKCE redirects and token exchange are not executed yet in this client-only build.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Access token
              </label>
              <input
                type={showSecret ? 'text' : 'password'}
                value={auth.oauth2?.token ?? ''}
                onChange={(e) =>
                  onChange({
                    ...auth,
                    oauth2: { ...auth.oauth2!, token: e.target.value },
                  })
                }
                placeholder="Paste access token or {{OAUTH_TOKEN}}"
                autoComplete="off"
                className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Header prefix
              </label>
              <input
                type="text"
                value={auth.oauth2?.headerPrefix ?? 'Bearer'}
                onChange={(e) =>
                  onChange({
                    ...auth,
                    oauth2: { ...auth.oauth2!, headerPrefix: e.target.value },
                  })
                }
                placeholder="Bearer"
                className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192a] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2.5">
              OAuth 2.0 endpoint reference (stored with request)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Authorization URL
                </label>
                <input
                  type="text"
                  value={auth.oauth2?.authUrl ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...auth,
                      oauth2: { ...auth.oauth2!, authUrl: e.target.value },
                    })
                  }
                  placeholder="https://provider.example.com/oauth/authorize"
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b101b] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Token URL
                </label>
                <input
                  type="text"
                  value={auth.oauth2?.tokenUrl ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...auth,
                      oauth2: { ...auth.oauth2!, tokenUrl: e.target.value },
                    })
                  }
                  placeholder="https://provider.example.com/oauth/token"
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b101b] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Client ID
                </label>
                <input
                  type="text"
                  value={auth.oauth2?.clientId ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...auth,
                      oauth2: { ...auth.oauth2!, clientId: e.target.value },
                    })
                  }
                  placeholder="Client ID"
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b101b] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Scope
                </label>
                <input
                  type="text"
                  value={auth.oauth2?.scope ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...auth,
                      oauth2: { ...auth.oauth2!, scope: e.target.value },
                    })
                  }
                  placeholder="read write"
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b101b] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {auth.type !== 'none' && (
        <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
          <span>
            Credentials stay in your browser and are sent only directly to the endpoint URL you execute. They are never logged or transmitted to Forticise servers.
          </span>
        </div>
      )}
    </div>
  );
}
