export function HelpPage() {
  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-[#f8fafc] dark:bg-[#080c14]">
      <div className="max-w-3xl mx-auto space-y-8 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Documentation & Help
          </h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            Reference guide for using Forticise API Tester effectively in the browser.
          </p>
        </div>

        <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Keyboard Shortcuts
          </h2>
          <ul className="space-y-1.5">
            <li>
              <kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[11px] text-slate-800 dark:text-slate-200">
                Ctrl / Cmd + Enter
              </kbd>{' '}
              — Execute the active HTTP request.
            </li>
            <li>
              <kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[11px] text-slate-800 dark:text-slate-200">
                Ctrl / Cmd + S
              </kbd>{' '}
              — Save the active request to its collection (or open Save dialog).
            </li>
            <li>
              <kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[11px] text-slate-800 dark:text-slate-200">
                Ctrl / Cmd + F
              </kbd>{' '}
              — Search inside the focused CodeMirror editor.
            </li>
          </ul>
        </section>

        <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Environment Variables
          </h2>
          <p>
            Create environments such as Development, Staging, or Production from the Environments page. Reference any enabled variable using double curly braces in URLs, query parameters, headers, authentication fields, or request bodies:
          </p>
          <pre className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] font-mono text-[11px] text-cyan-700 dark:text-cyan-300 overflow-x-auto">
            {'{{BASE_URL}}/posts/{{USER_ID}}'}
          </pre>
          <p>
            If a referenced variable is missing from the active environment, Forticise halts execution and highlights the unresolved variable instead of sending a malformed request.
          </p>
        </section>

        <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Understanding CORS Limitations
          </h2>
          <p>
            Because Forticise runs directly in your browser using the native Fetch API without proxying traffic through third-party servers, cross-origin requests are governed by the browser's Cross-Origin Resource Sharing (CORS) policy.
          </p>
          <p>
            If an API server does not include <code className="font-mono">Access-Control-Allow-Origin</code> permitting this app's origin, the browser blocks JavaScript from reading the response. This is a browser security restriction rather than an HTTP failure from the server. When testing CORS-restricted endpoints, use the generated <strong>cURL</strong>, <strong>Node.js</strong>, or <strong>Python Requests</strong> snippets locally.
          </p>
        </section>

        <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Browser-Restricted Request Headers
          </h2>
          <p>
            Per the Fetch specification, browsers prohibit JavaScript from modifying certain headers including <code className="font-mono">User-Agent</code>, <code className="font-mono">Cookie</code>, <code className="font-mono">Host</code>, <code className="font-mono">Origin</code>, <code className="font-mono">Referer</code>, and headers beginning with <code className="font-mono">Sec-</code> or <code className="font-mono">Proxy-</code>. Forticise flags those headers in the Headers editor and omits them from browser execution rather than pretending they were sent.
          </p>
        </section>

        <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Authentication & OAuth 2.0
          </h2>
          <p>
            Forticise supports No Auth, API Key (header or query parameter), Bearer Token, Basic Auth (UTF-8 safe Base64 encoded locally), and OAuth 2.0 in manual access token mode. Automated browser OAuth authorization-code/PKCE redirects are not performed in this static release.
          </p>
        </section>

        <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Full-Time CLI & GitHub CLI (<code className="font-mono">forticise</code> / <code className="font-mono">gh forticise</code>)
          </h2>
          <p>
            Run Forticise natively in the terminal with persistent local storage in <code className="font-mono">~/.forticise</code> (or <code className="font-mono">$FORTICISE_HOME</code>), no CORS limits, full header control (<code className="font-mono">User-Agent</code>, <code className="font-mono">Cookie</code>), and an interactive REPL shell.
          </p>
          <pre className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d1320] font-mono text-[11px] text-cyan-700 dark:text-cyan-300 overflow-x-auto leading-relaxed">
{`npm run build:cli && npm link   # standalone: forticise
gh extension install .            # GitHub CLI: gh forticise

forticise shell
forticise col create Demo
forticise req save Demo "Get Post" GET https://jsonplaceholder.typicode.com/posts/1
forticise col run Demo --bail
forticise env create Dev && forticise env set Dev BASE_URL=https://api.example.com && forticise env use Dev
forticise history list -n 10
forticise import ./collection.json
forticise export Demo --format postman -o demo.postman_collection.json
forticise get https://api.github.com/user --bearer "$(gh auth token)"`}
          </pre>
          <p>
            Your GitHub CLI token is never read automatically; it is only sent when you explicitly pass <code className="font-mono">--bearer "$(gh auth token)"</code>.
          </p>
        </section>

        <section className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Import & Export Compatibility
          </h2>
          <p>
            You can import and export collections in both Forticise native JSON format and Postman Collection v2.1 format. Folder structure, request methods, URLs, query parameters, headers, bodies, and supported auth settings are preserved. Unsupported Postman features such as pre-request/test scripts are safely skipped with explicit compatibility warnings.
          </p>
        </section>
      </div>
    </div>
  );
}
