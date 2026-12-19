# Forticise API Tester

A free, open-source, local-first REST API testing platform built for developers who want a fast, clean alternative without mandatory accounts, paid tiers, or external telemetry.

## Overview

Forticise API Tester runs directly in the browser as a static web application. Execute live HTTP requests using the native Fetch API, organize requests into collections and folders stored in IndexedDB, manage reusable environment variables, inspect responses safely, generate ready-to-copy code snippets, and import or export Postman Collection v2.1 files.

## Features

- **HTTP Request Builder**: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, and `OPTIONS` with bidirectional query parameter synchronization and URL validation.
- **Request Configuration**: Query params, Headers (with Fetch-spec forbidden header warnings), Authentication (`No Auth`, `API Key`, `Bearer Token`, `Basic Auth`, and `OAuth 2.0` manual access token mode), and Body (`None`, `JSON` with CodeMirror syntax highlighting and line/column validation, `Raw Text`, `Form Data` with local file attachments, and `URL Encoded`).
- **Execution Engine**: Real browser `fetch()` execution with `AbortController` cancellation, configurable request timeouts, network/CORS diagnostics, binary response download support, and JSON/HTML/XML/JavaScript/text inspection.
- **Collections & Folders**: Create, rename, duplicate, move, reorder, and delete collections, folders, and requests persisted locally in IndexedDB.
- **Request History**: Searchable, paginated execution history with automatic secret redaction by default, rerun, open, and save-to-collection actions.
- **Environment Variables**: Create multiple environments (Development, Staging, Production) with `{{VARIABLE}}` substitution, unresolved variable validation, and secret masking.
- **Code Generator**: Generate snippets in `cURL`, `JavaScript Fetch`, `Python Requests`, and `Node.js` from the active request configuration.
- **Import & Export**: Native Forticise JSON backup/restore and Postman Collection v2.1 import/export with schema validation and compatibility warnings.
- **Dual Theme & Responsive Layout**: Dark-first developer interface with light theme support and responsive desktop, tablet, and mobile layouts.

## Screenshots

- *Workspace — Request Builder & Response Inspector (Dark)*: `[screenshot placeholder: docs/screenshots/workspace-dark.png]`
- *Collections & Folders Manager*: `[screenshot placeholder: docs/screenshots/collections.png]`
- *Environments & Variables*: `[screenshot placeholder: docs/screenshots/environments.png]`
- *Code Snippet Generator*: `[screenshot placeholder: docs/screenshots/code-generator.png]`

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Code Editor**: CodeMirror 6 (`@codemirror/state`, `@codemirror/view`, language packs)
- **State Management**: Zustand
- **Persistence**: IndexedDB (collections, environments, history) & `localStorage` (lightweight preferences)
- **Networking**: Native Fetch API + `AbortController`
- **Testing**: Vitest, React Testing Library, jsdom, fake-indexeddb
- **Deployment**: Static build compatible with Cloudflare Pages

## Installation

```bash
npm install
```

## Local Development

```bash
npm run dev
```

## Build & Preview

```bash
npm run build
npm run preview
```

## Testing

```bash
npm run test
```

## Full-Time CLI & GitHub CLI Extension (`forticise` / `gh forticise`)

Forticise API Tester includes a full-featured, persistent terminal client that runs standalone (`forticise`) or as a **GitHub CLI (`gh`)** extension (`gh forticise`), sharing the same request engine, importer, and code generator as the web app.

All local CLI collections, environments, redacted request history, and config are persisted in `~/.forticise/` (override with `FORTICISE_HOME`). Unlike browser requests, the CLI allows `User-Agent`, `Cookie`, and other Fetch-restricted headers and has no CORS restrictions.

### Install

```bash
# Build the standalone Node.js 18+ CLI bundle
npm run build:cli

# Option A: Install globally as `forticise`
npm link

# Option B: Install as a GitHub CLI extension (`gh forticise`)
gh extension install .
# Or once published to GitHub:
gh extension install <owner>/gh-forticise
```

### Usage

```bash
# Interactive REPL shell
forticise shell

# Direct requests (saved automatically to local history)
forticise get https://jsonplaceholder.typicode.com/posts/1
forticise post https://jsonplaceholder.typicode.com/posts -d '{"title":"Hello","userId":1}' -H "User-Agent: ForticiseCLI/1.0"
forticise get https://api.github.com/user --bearer "$(gh auth token)"

# Manage collections, folders, and saved requests
forticise col create Demo
forticise col folder Demo Posts
forticise req save Demo "Get Post" GET 'https://jsonplaceholder.typicode.com/posts/1' --folder Posts
forticise col run Demo --bail

# Manage environments and masked secrets
forticise env create Dev
forticise env set Dev BASE_URL=https://jsonplaceholder.typicode.com
forticise env set Dev API_TOKEN=your_token --secret
forticise env use Dev
forticise get '{{BASE_URL}}/posts/1'

# History, import/export, snippets, and config
forticise history list -n 10
forticise history rerun 1
forticise import ./my-api.postman_collection.json
forticise export Demo --format postman -o demo.postman_collection.json
forticise snippet Demo --request "Get Post" --code curl
forticise config list
```

Every command also works via `gh forticise ...` and `npm run cli -- ...`.

## Deployment (Cloudflare Pages)

Forticise API Tester requires no backend server and deploys directly as a static site:

1. Connect your repository to **Cloudflare Pages**.
2. Configure the build settings:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. SPA routing fallback and baseline security headers are pre-configured via `public/_redirects` and `public/_headers`.

## Project Structure

```text
public/
  _redirects              # Cloudflare Pages SPA fallback
  _headers                # Security headers
src/
  components/
    common/               # CodeEditor, ConfirmDialog, ToastContainer, ForticiseLogo
    layout/               # TopNav, Sidebar
    modals/               # CodeGeneratorModal, ImportModal, ExportModal, SaveRequestModal
    request/              # RequestWorkspace, KeyValueTable, AuthPanel, BodyPanel
    response/             # ResponseInspector
  features/
    code-generator/       # cURL, JS Fetch, Node.js, Python snippet builders
    import-export/        # Forticise v1 & Postman v2.1 converters
  pages/                  # CollectionsPage, HistoryPage, EnvironmentsPage, SettingsPage, HelpPage
  services/
    requestEngine.ts      # Native Fetch execution engine
    storage/              # IndexedDB and localStorage modules
  store/
    useAppStore.ts        # Zustand workspace store
  types/                  # Domain models
  utils/                  # URL, env, headers, JSON, auth, ID helpers
  App.tsx
  index.css
  main.tsx
tests/
  setup.ts
  core.test.ts
```

## Privacy and Security Model

- No registration, account, or backend database is required.
- No collections, requests, authentication secrets, or telemetry are sent to Forticise servers.
- Requests are sent directly from your browser to the target endpoint you specify.
- HTML responses are always displayed as inert source code and never executed.
- Imported collections are strictly validated and never executed automatically.
- **Important**: Browser `IndexedDB` and `localStorage` are **not encrypted vault storage**. Do not store long-lived production secrets on shared devices. Use **Settings -> Clear all local application data** to wipe all local records at any time.

## CORS Limitations

Cross-Origin Resource Sharing (CORS) is enforced by web browsers. When an API server does not return `Access-Control-Allow-Origin` permitting the application origin, JavaScript cannot read the response status, headers, or body. Forticise reports this clearly as a browser security restriction rather than fabricating an HTTP error status. For CORS-restricted APIs, use the generated **cURL**, **Node.js**, or **Python Requests** snippets locally.

## Browser Compatibility

Supported on modern evergreen browsers: Chrome, Edge, Firefox, and Safari (with IndexedDB and Fetch API support).

## Known Limitations

- Automated OAuth 2.0 authorization-code/PKCE redirects are not yet implemented; manual access token entry is supported.
- Pre-request and test script execution is intentionally excluded in this static release to avoid unsafe client-side code evaluation.
- Browser-controlled headers (`User-Agent`, `Cookie`, `Host`, `Origin`, `Referer`, `Sec-*`, `Proxy-*`) cannot be overridden by browser JavaScript.
- Cross-origin `Set-Cookie` headers are hidden by browsers.
- Attached files in `multipart/form-data` remain in memory for the current session and are not persisted across reloads.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

Released under the [MIT License](LICENSE).
