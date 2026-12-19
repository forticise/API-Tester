import type { ApiRequest, CodeLanguage, Environment, HttpMethod } from '@/src/types';
import {
  createBlankRequest,
  createEmptyFormDataRow,
  createEmptyKeyValueRow,
  HTTP_METHODS,
} from '@/src/utils/defaults';
import { createId } from '@/src/utils/id';

export interface RequestOptions {
  method: HttpMethod;
  url: string;
  headers: Array<{ key: string; value: string }>;
  params: Array<{ key: string; value: string }>;
  data?: string;
  formFields: Array<{ key: string; value: string }>;
  urlEncodedFields: Array<{ key: string; value: string }>;
  bearer?: string;
  basic?: { username: string; password: string };
  apiKey?: { key: string; value: string; in: 'header' | 'query' };
  envName?: string;
  envFile?: string;
  envVars: Array<{ key: string; value: string }>;
  timeoutMs?: number;
  jsonOutput: boolean;
  verbose: boolean;
  failOnHttpError: boolean;
  printCode?: CodeLanguage;
  outputFile?: string;
  saveToCollection?: string;
  saveName?: string;
  saveFolder?: string;
}

export type CliCommand =
  | { type: 'help' }
  | { type: 'version' }
  | { type: 'shell' }
  | ({ type: 'request' } & RequestOptions)
  | {
      type: 'run';
      target: string; // file path OR saved collection name/id
      requestFilter?: string;
      folderFilter?: string;
      envName?: string;
      envFile?: string;
      envVars: Array<{ key: string; value: string }>;
      timeoutMs?: number;
      bail: boolean;
      jsonOutput: boolean;
      verbose: boolean;
      failOnHttpError: boolean;
    }
  | {
      type: 'list';
      target: string;
      jsonOutput: boolean;
    }
  | {
      type: 'snippet';
      target: string;
      requestFilter?: string;
      language: CodeLanguage;
      envName?: string;
      envFile?: string;
      envVars: Array<{ key: string; value: string }>;
    }
  | {
      type: 'col';
      sub:
        | { action: 'list'; jsonOutput: boolean }
        | { action: 'create'; name: string; description?: string }
        | { action: 'delete'; target: string }
        | { action: 'show'; target: string; jsonOutput: boolean }
        | { action: 'folder'; collection: string; folderName: string }
        | {
            action: 'run';
            target: string;
            requestFilter?: string;
            folderFilter?: string;
            envName?: string;
            envFile?: string;
            envVars: Array<{ key: string; value: string }>;
            timeoutMs?: number;
            bail: boolean;
            jsonOutput: boolean;
            verbose: boolean;
            failOnHttpError: boolean;
          };
    }
  | {
      type: 'req';
      sub:
        | { action: 'list'; collection?: string; jsonOutput: boolean }
        | ({
            action: 'save';
            collection: string;
            name: string;
            folder?: string;
          } & RequestOptions)
        | {
            action: 'run';
            target: string;
            collection?: string;
            envName?: string;
            envFile?: string;
            envVars: Array<{ key: string; value: string }>;
            timeoutMs?: number;
            jsonOutput: boolean;
            verbose: boolean;
            failOnHttpError: boolean;
          }
        | { action: 'delete'; target: string; collection?: string }
        | {
            action: 'snippet';
            target: string;
            collection?: string;
            language: CodeLanguage;
            envName?: string;
            envFile?: string;
            envVars: Array<{ key: string; value: string }>;
          };
    }
  | {
      type: 'env';
      sub:
        | { action: 'list'; jsonOutput: boolean }
        | { action: 'create'; name: string }
        | { action: 'delete'; target: string }
        | { action: 'use'; target: string }
        | { action: 'set'; target: string; key: string; value: string; secret: boolean }
        | { action: 'unset'; target: string; key: string }
        | { action: 'show'; target: string; reveal: boolean; jsonOutput: boolean };
    }
  | {
      type: 'history';
      sub:
        | { action: 'list'; limit: number; search?: string; jsonOutput: boolean }
        | { action: 'rerun'; target: string; jsonOutput: boolean; verbose: boolean; failOnHttpError: boolean }
        | { action: 'clear' };
    }
  | {
      type: 'import';
      file: string;
    }
  | {
      type: 'export';
      collection?: string;
      format: 'forticise' | 'postman';
      outputFile?: string;
    }
  | {
      type: 'config';
      sub:
        | { action: 'list'; jsonOutput: boolean }
        | { action: 'get'; key: string }
        | { action: 'set'; key: string; value: string }
        | { action: 'reset' }
        | { action: 'wipe' };
    };

export const CLI_VERSION = '1.0.0';

export const CLI_HELP_TEXT = `Forticise API Tester CLI  (standalone: forticise  |  GitHub CLI: gh forticise)

Usage:
  forticise <method> <url> [options]        Send an HTTP request (saved to local history)
  forticise shell                           Start interactive Forticise REPL shell
  forticise run <file|collection> [opts]    Run a collection file or saved collection
  forticise list <file|collection>          List requests in a file or saved collection
  forticise snippet <file|collection>       Generate code snippets from a collection

Resource commands (persisted in ~/.forticise or $FORTICISE_HOME):
  forticise col list|create|show|delete|folder|run
  forticise req list|save|run|delete|snippet
  forticise env list|create|use|show|set|unset|delete
  forticise history list|rerun|clear
  forticise import <collection.json>        Import Forticise or Postman v2.1 JSON
  forticise export [collection] [options]   Export saved collections (--format forticise|postman, -o file)
  forticise config list|get|set|reset|wipe  Manage CLI defaults and local storage
  forticise version                         Show version
  forticise help                            Show this help message

HTTP methods:
  get, post, put, patch, delete, head, options

Request options:
  -H, --header "Key: Value"       Add header (repeatable; User-Agent/Cookie allowed in CLI)
  -q, --query "key=value"         Add query parameter (repeatable)
  -d, --data <string|@file>       Request body (JSON auto-detected, or @path/to/file)
  -F, --form-data "k=v|k=@file"   Multipart form-data field (repeatable)
  --form "key=value"              application/x-www-form-urlencoded field (repeatable)
  --bearer <token>                Bearer token auth
  --basic <user:pass>             Basic auth credentials
  --api-key <name:value>          API key auth (combine with --api-key-in header|query)
  --api-key-in <header|query>     API key placement (default: header)
  --env <name|id>                 Use a saved environment (overrides active env)
  --env-file <path>               Load vars from JSON or .env file
  -e, --env-var <KEY=VALUE>       Inline variable override (repeatable)
  --save <collection>             Save this request into a local collection
  --name <requestName>            Name to use when saving
  --folder <folderName>           Folder to use when saving
  --code <curl|js|node|python>    Print code snippet instead of executing
  -o, --output <file>             Write response body to file
  --timeout <seconds>             Timeout override in seconds
  --fail                          Exit with code 1 on HTTP 4xx/5xx
  --json                          Machine-readable JSON output
  -v, --verbose                   Show request and response headers

Examples:
  forticise get https://jsonplaceholder.typicode.com/posts/1
  forticise post https://jsonplaceholder.typicode.com/posts -d '{"title":"Hi","userId":1}' --save Demo --name "Create Post"
  forticise env create Dev && forticise env set Dev BASE_URL=https://jsonplaceholder.typicode.com && forticise env use Dev
  forticise get '{{BASE_URL}}/posts/1'
  forticise col run Demo --bail
  forticise get https://api.github.com/user --bearer "$(gh auth token)"
  forticise shell
`;

function requireValue(argv: string[], index: number, flag: string): string {
  const val = argv[index];
  if (val === undefined) {
    throw new Error(`Option "${flag}" requires a value.`);
  }
  return val;
}

function parseHeaderArg(raw: string): { key: string; value: string } {
  const colonIdx = raw.indexOf(':');
  if (colonIdx <= 0) {
    throw new Error(`Invalid header "${raw}". Expected "Key: Value".`);
  }
  return {
    key: raw.slice(0, colonIdx).trim(),
    value: raw.slice(colonIdx + 1).trim(),
  };
}

function parseKeyValArg(raw: string, sep: string, label: string): { key: string; value: string } {
  const idx = raw.indexOf(sep);
  if (idx <= 0) {
    throw new Error(`Invalid ${label} "${raw}". Expected "KEY${sep}VALUE".`);
  }
  return {
    key: raw.slice(0, idx).trim(),
    value: raw.slice(idx + 1),
  };
}

function parseTimeout(raw: string): number {
  const sec = Number(raw);
  if (!Number.isFinite(sec) || sec <= 0) {
    throw new Error(`Invalid --timeout value "${raw}". Must be a positive number of seconds.`);
  }
  return Math.round(sec * 1000);
}

export function parseCodeLang(raw: string): CodeLanguage {
  const lower = raw.trim().toLowerCase();
  if (lower === 'curl') return 'curl';
  if (lower === 'js' || lower === 'javascript' || lower === 'javascript-fetch' || lower === 'fetch') {
    return 'javascript-fetch';
  }
  if (lower === 'node' || lower === 'nodejs' || lower === 'nodejs-fetch') {
    return 'nodejs-fetch';
  }
  if (lower === 'py' || lower === 'python' || lower === 'python-requests') {
    return 'python-requests';
  }
  throw new Error(`Unsupported snippet language "${raw}". Use curl, js, node, or python.`);
}

function parseRequestOptions(method: HttpMethod, url: string, rest: string[]): RequestOptions {
  const headers: Array<{ key: string; value: string }> = [];
  const params: Array<{ key: string; value: string }> = [];
  const formFields: Array<{ key: string; value: string }> = [];
  const urlEncodedFields: Array<{ key: string; value: string }> = [];
  const envVars: Array<{ key: string; value: string }> = [];

  let data: string | undefined;
  let bearer: string | undefined;
  let basic: { username: string; password: string } | undefined;
  let apiKeyRaw: { key: string; value: string } | undefined;
  let apiKeyIn: 'header' | 'query' = 'header';
  let envName: string | undefined;
  let envFile: string | undefined;
  let timeoutMs: number | undefined;
  let jsonOutput = false;
  let verbose = false;
  let failOnHttpError = false;
  let printCode: CodeLanguage | undefined;
  let outputFile: string | undefined;
  let saveToCollection: string | undefined;
  let saveName: string | undefined;
  let saveFolder: string | undefined;

  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '-H' || arg === '--header') {
      headers.push(parseHeaderArg(requireValue(rest, ++i, arg)));
    } else if (arg === '-q' || arg === '--query') {
      params.push(parseKeyValArg(requireValue(rest, ++i, arg), '=', 'query parameter'));
    } else if (arg === '-d' || arg === '--data') {
      data = requireValue(rest, ++i, arg);
    } else if (arg === '-F' || arg === '--form-data') {
      formFields.push(parseKeyValArg(requireValue(rest, ++i, arg), '=', 'form-data field'));
    } else if (arg === '--form') {
      urlEncodedFields.push(parseKeyValArg(requireValue(rest, ++i, arg), '=', 'form field'));
    } else if (arg === '--bearer') {
      bearer = requireValue(rest, ++i, '--bearer');
    } else if (arg === '--basic') {
      const pair = parseKeyValArg(requireValue(rest, ++i, '--basic'), ':', 'basic auth');
      basic = { username: pair.key, password: pair.value };
    } else if (arg === '--api-key') {
      apiKeyRaw = parseKeyValArg(requireValue(rest, ++i, '--api-key'), ':', 'api-key');
    } else if (arg === '--api-key-in') {
      const loc = requireValue(rest, ++i, '--api-key-in').toLowerCase();
      if (loc !== 'header' && loc !== 'query') {
        throw new Error(`Invalid --api-key-in value "${loc}". Use "header" or "query".`);
      }
      apiKeyIn = loc;
    } else if (arg === '--env') {
      envName = requireValue(rest, ++i, '--env');
    } else if (arg === '-e' || arg === '--env-var') {
      envVars.push(parseKeyValArg(requireValue(rest, ++i, arg), '=', 'environment variable'));
    } else if (arg === '--env-file') {
      envFile = requireValue(rest, ++i, '--env-file');
    } else if (arg === '--timeout') {
      timeoutMs = parseTimeout(requireValue(rest, ++i, '--timeout'));
    } else if (arg === '--code') {
      printCode = parseCodeLang(requireValue(rest, ++i, '--code'));
    } else if (arg === '-o' || arg === '--output') {
      outputFile = requireValue(rest, ++i, arg);
    } else if (arg === '--save') {
      saveToCollection = requireValue(rest, ++i, '--save');
    } else if (arg === '--name') {
      saveName = requireValue(rest, ++i, '--name');
    } else if (arg === '--folder') {
      saveFolder = requireValue(rest, ++i, '--folder');
    } else if (arg === '--fail') {
      failOnHttpError = true;
    } else if (arg === '--json') {
      jsonOutput = true;
    } else if (arg === '-v' || arg === '--verbose') {
      verbose = true;
    } else {
      throw new Error(`Unknown option "${arg}". Run "forticise help" for usage.`);
    }
  }

  return {
    method,
    url,
    headers,
    params,
    data,
    formFields,
    urlEncodedFields,
    bearer,
    basic,
    apiKey: apiKeyRaw ? { ...apiKeyRaw, in: apiKeyIn } : undefined,
    envName,
    envFile,
    envVars,
    timeoutMs,
    jsonOutput,
    verbose,
    failOnHttpError,
    printCode,
    outputFile,
    saveToCollection,
    saveName,
    saveFolder,
  };
}

function parseRunOptions(target: string, rest: string[]) {
  let requestFilter: string | undefined;
  let folderFilter: string | undefined;
  let envName: string | undefined;
  let envFile: string | undefined;
  const envVars: Array<{ key: string; value: string }> = [];
  let timeoutMs: number | undefined;
  let bail = false;
  let jsonOutput = false;
  let verbose = false;
  let failOnHttpError = true;

  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--request') {
      requestFilter = requireValue(rest, ++i, '--request');
    } else if (arg === '--folder') {
      folderFilter = requireValue(rest, ++i, '--folder');
    } else if (arg === '--env') {
      envName = requireValue(rest, ++i, '--env');
    } else if (arg === '--env-file') {
      envFile = requireValue(rest, ++i, '--env-file');
    } else if (arg === '-e' || arg === '--env-var') {
      envVars.push(parseKeyValArg(requireValue(rest, ++i, arg), '=', 'environment variable'));
    } else if (arg === '--timeout') {
      timeoutMs = parseTimeout(requireValue(rest, ++i, '--timeout'));
    } else if (arg === '--bail') {
      bail = true;
    } else if (arg === '--json') {
      jsonOutput = true;
    } else if (arg === '-v' || arg === '--verbose') {
      verbose = true;
    } else if (arg === '--fail') {
      failOnHttpError = true;
    } else if (arg === '--no-fail') {
      failOnHttpError = false;
    } else {
      throw new Error(`Unknown option "${arg}". Run "forticise help" for usage.`);
    }
  }

  return {
    target,
    requestFilter,
    folderFilter,
    envName,
    envFile,
    envVars,
    timeoutMs,
    bail,
    jsonOutput,
    verbose,
    failOnHttpError,
  };
}

export function parseCliArgs(argv: string[]): CliCommand {
  if (argv.length === 0) return { type: 'help' };

  const first = argv[0];
  const lower = first.toLowerCase();

  if (lower === 'help' || first === '-h' || first === '--help') return { type: 'help' };
  if (lower === 'version' || first === '-V' || first === '--version') return { type: 'version' };
  if (lower === 'shell' || lower === 'repl' || lower === 'interactive') return { type: 'shell' };

  if (lower === 'list') {
    const target = argv[1];
    if (!target) throw new Error('Usage: forticise list <file|collection> [--json]');
    return { type: 'list', target, jsonOutput: argv.slice(2).includes('--json') };
  }

  if (lower === 'run') {
    const target = argv[1];
    if (!target) throw new Error('Usage: forticise run <file|collection> [options]');
    return { type: 'run', ...parseRunOptions(target, argv.slice(2)) };
  }

  if (lower === 'snippet') {
    const target = argv[1];
    if (!target) throw new Error('Usage: forticise snippet <file|collection> [--code curl]');
    let requestFilter: string | undefined;
    let language: CodeLanguage = 'curl';
    let envName: string | undefined;
    let envFile: string | undefined;
    const envVars: Array<{ key: string; value: string }> = [];

    for (let i = 2; i < argv.length; i += 1) {
      const arg = argv[i];
      if (arg === '--request') requestFilter = requireValue(argv, ++i, '--request');
      else if (arg === '--code' || arg === '--lang') language = parseCodeLang(requireValue(argv, ++i, arg));
      else if (arg === '--env') envName = requireValue(argv, ++i, '--env');
      else if (arg === '--env-file') envFile = requireValue(argv, ++i, '--env-file');
      else if (arg === '-e' || arg === '--env-var') {
        envVars.push(parseKeyValArg(requireValue(argv, ++i, arg), '=', 'environment variable'));
      } else {
        throw new Error(`Unknown option "${arg}".`);
      }
    }
    return { type: 'snippet', target, requestFilter, language, envName, envFile, envVars };
  }

  // Collections CRUD
  if (lower === 'col' || lower === 'collection' || lower === 'collections') {
    const action = (argv[1] || 'list').toLowerCase();
    if (action === 'list') {
      return { type: 'col', sub: { action: 'list', jsonOutput: argv.includes('--json') } };
    }
    if (action === 'create') {
      const name = argv[2];
      if (!name) throw new Error('Usage: forticise col create <name> [--desc "description"]');
      const descIdx = argv.indexOf('--desc');
      const description = descIdx >= 0 ? argv[descIdx + 1] : undefined;
      return { type: 'col', sub: { action: 'create', name, description } };
    }
    if (action === 'delete' || action === 'rm') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise col delete <name|id>');
      return { type: 'col', sub: { action: 'delete', target } };
    }
    if (action === 'show') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise col show <name|id> [--json]');
      return { type: 'col', sub: { action: 'show', target, jsonOutput: argv.includes('--json') } };
    }
    if (action === 'folder') {
      const collection = argv[2];
      const folderName = argv[3];
      if (!collection || !folderName) {
        throw new Error('Usage: forticise col folder <collection> <folderName>');
      }
      return { type: 'col', sub: { action: 'folder', collection, folderName } };
    }
    if (action === 'run') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise col run <name|id> [options]');
      return { type: 'col', sub: { action: 'run', ...parseRunOptions(target, argv.slice(3)) } };
    }
    throw new Error(`Unknown collection action "${action}". Use list, create, show, delete, folder, or run.`);
  }

  // Saved Requests CRUD
  if (lower === 'req' || lower === 'request' || lower === 'requests') {
    const action = (argv[1] || 'list').toLowerCase();
    if (action === 'list') {
      const rest = argv.slice(2);
      const collection = rest.find((a) => !a.startsWith('-'));
      return { type: 'req', sub: { action: 'list', collection, jsonOutput: rest.includes('--json') } };
    }
    if (action === 'save') {
      const collection = argv[2];
      const name = argv[3];
      const methodRaw = argv[4];
      const url = argv[5];
      if (!collection || !name || !methodRaw || !url) {
        throw new Error('Usage: forticise req save <collection> <name> <method> <url> [options]');
      }
      const method = methodRaw.toUpperCase() as HttpMethod;
      if (!(HTTP_METHODS as string[]).includes(method)) {
        throw new Error(`Unsupported HTTP method "${methodRaw}".`);
      }
      const opts = parseRequestOptions(method, url, argv.slice(6));
      return {
        type: 'req',
        sub: { action: 'save', collection, name, folder: opts.saveFolder, ...opts },
      };
    }
    if (action === 'run') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise req run <name|id> [--collection <name>] [options]');
      const rest = argv.slice(3);
      let collection: string | undefined;
      let envName: string | undefined;
      let envFile: string | undefined;
      const envVars: Array<{ key: string; value: string }> = [];
      let timeoutMs: number | undefined;
      let jsonOutput = false;
      let verbose = false;
      let failOnHttpError = true;

      for (let i = 0; i < rest.length; i += 1) {
        const arg = rest[i];
        if (arg === '--collection' || arg === '-c') collection = requireValue(rest, ++i, arg);
        else if (arg === '--env') envName = requireValue(rest, ++i, '--env');
        else if (arg === '--env-file') envFile = requireValue(rest, ++i, '--env-file');
        else if (arg === '-e' || arg === '--env-var') {
          envVars.push(parseKeyValArg(requireValue(rest, ++i, arg), '=', 'environment variable'));
        } else if (arg === '--timeout') timeoutMs = parseTimeout(requireValue(rest, ++i, '--timeout'));
        else if (arg === '--json') jsonOutput = true;
        else if (arg === '-v' || arg === '--verbose') verbose = true;
        else if (arg === '--fail') failOnHttpError = true;
        else if (arg === '--no-fail') failOnHttpError = false;
        else throw new Error(`Unknown option "${arg}".`);
      }
      return {
        type: 'req',
        sub: { action: 'run', target, collection, envName, envFile, envVars, timeoutMs, jsonOutput, verbose, failOnHttpError },
      };
    }
    if (action === 'delete' || action === 'rm') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise req delete <name|id> [--collection <name>]');
      const colIdx = argv.indexOf('--collection');
      const collection = colIdx >= 0 ? argv[colIdx + 1] : undefined;
      return { type: 'req', sub: { action: 'delete', target, collection } };
    }
    if (action === 'snippet') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise req snippet <name|id> [--code curl]');
      const rest = argv.slice(3);
      let collection: string | undefined;
      let language: CodeLanguage = 'curl';
      let envName: string | undefined;
      let envFile: string | undefined;
      const envVars: Array<{ key: string; value: string }> = [];
      for (let i = 0; i < rest.length; i += 1) {
        const arg = rest[i];
        if (arg === '--collection' || arg === '-c') collection = requireValue(rest, ++i, arg);
        else if (arg === '--code' || arg === '--lang') language = parseCodeLang(requireValue(rest, ++i, arg));
        else if (arg === '--env') envName = requireValue(rest, ++i, '--env');
        else if (arg === '--env-file') envFile = requireValue(rest, ++i, '--env-file');
        else if (arg === '-e' || arg === '--env-var') {
          envVars.push(parseKeyValArg(requireValue(rest, ++i, arg), '=', 'environment variable'));
        } else throw new Error(`Unknown option "${arg}".`);
      }
      return {
        type: 'req',
        sub: { action: 'snippet', target, collection, language, envName, envFile, envVars },
      };
    }
    throw new Error(`Unknown request action "${action}". Use list, save, run, delete, or snippet.`);
  }

  // Environments CRUD
  if (lower === 'env' || lower === 'environment' || lower === 'environments') {
    const action = (argv[1] || 'list').toLowerCase();
    if (action === 'list') {
      return { type: 'env', sub: { action: 'list', jsonOutput: argv.includes('--json') } };
    }
    if (action === 'create') {
      const name = argv[2];
      if (!name) throw new Error('Usage: forticise env create <name>');
      return { type: 'env', sub: { action: 'create', name } };
    }
    if (action === 'delete' || action === 'rm') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise env delete <name|id>');
      return { type: 'env', sub: { action: 'delete', target } };
    }
    if (action === 'use') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise env use <name|id|none>');
      return { type: 'env', sub: { action: 'use', target } };
    }
    if (action === 'set') {
      const target = argv[2];
      const kvRaw = argv[3];
      if (!target || !kvRaw) {
        throw new Error('Usage: forticise env set <envName> <KEY=VALUE> [--secret]');
      }
      const { key, value } = parseKeyValArg(kvRaw, '=', 'environment variable');
      return {
        type: 'env',
        sub: { action: 'set', target, key, value, secret: argv.includes('--secret') },
      };
    }
    if (action === 'unset' || action === 'rmvar') {
      const target = argv[2];
      const key = argv[3];
      if (!target || !key) throw new Error('Usage: forticise env unset <envName> <KEY>');
      return { type: 'env', sub: { action: 'unset', target, key } };
    }
    if (action === 'show') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise env show <envName> [--reveal] [--json]');
      return {
        type: 'env',
        sub: {
          action: 'show',
          target,
          reveal: argv.includes('--reveal'),
          jsonOutput: argv.includes('--json'),
        },
      };
    }
    throw new Error(`Unknown env action "${action}". Use list, create, use, show, set, unset, or delete.`);
  }

  // History
  if (lower === 'history' || lower === 'hist') {
    const action = (argv[1] || 'list').toLowerCase();
    if (action === 'list') {
      const rest = argv.slice(2);
      let limit = 20;
      let search: string | undefined;
      for (let i = 0; i < rest.length; i += 1) {
        if (rest[i] === '--limit' || rest[i] === '-n') {
          limit = Math.max(1, Number(requireValue(rest, ++i, rest[i])) || 20);
        } else if (rest[i] === '--search' || rest[i] === '-s') {
          search = requireValue(rest, ++i, rest[i]);
        }
      }
      return {
        type: 'history',
        sub: { action: 'list', limit, search, jsonOutput: rest.includes('--json') },
      };
    }
    if (action === 'rerun') {
      const target = argv[2];
      if (!target) throw new Error('Usage: forticise history rerun <index|id>');
      const rest = argv.slice(3);
      return {
        type: 'history',
        sub: {
          action: 'rerun',
          target,
          jsonOutput: rest.includes('--json'),
          verbose: rest.includes('-v') || rest.includes('--verbose'),
          failOnHttpError: rest.includes('--fail'),
        },
      };
    }
    if (action === 'clear') {
      return { type: 'history', sub: { action: 'clear' } };
    }
    throw new Error(`Unknown history action "${action}". Use list, rerun, or clear.`);
  }

  // Import & Export
  if (lower === 'import') {
    const file = argv[1];
    if (!file) throw new Error('Usage: forticise import <collection.json>');
    return { type: 'import', file };
  }

  if (lower === 'export') {
    const rest = argv.slice(1);
    let collection: string | undefined;
    let format: 'forticise' | 'postman' = 'forticise';
    let outputFile: string | undefined;

    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === '--format' || arg === '-f') {
        const f = requireValue(rest, ++i, arg).toLowerCase();
        if (f !== 'forticise' && f !== 'postman' && f !== 'postman-v2.1') {
          throw new Error(`Invalid export format "${f}". Use "forticise" or "postman".`);
        }
        format = f === 'forticise' ? 'forticise' : 'postman';
      } else if (arg === '-o' || arg === '--output') {
        outputFile = requireValue(rest, ++i, arg);
      } else if (!arg.startsWith('-') && !collection) {
        collection = arg;
      } else {
        throw new Error(`Unknown option "${arg}".`);
      }
    }
    return { type: 'export', collection, format, outputFile };
  }

  // Config
  if (lower === 'config') {
    const action = (argv[1] || 'list').toLowerCase();
    if (action === 'list') {
      return { type: 'config', sub: { action: 'list', jsonOutput: argv.includes('--json') } };
    }
    if (action === 'get') {
      const key = argv[2];
      if (!key) throw new Error('Usage: forticise config get <key>');
      return { type: 'config', sub: { action: 'get', key } };
    }
    if (action === 'set') {
      const key = argv[2];
      const value = argv[3];
      if (!key || value === undefined) throw new Error('Usage: forticise config set <key> <value>');
      return { type: 'config', sub: { action: 'set', key, value } };
    }
    if (action === 'reset') return { type: 'config', sub: { action: 'reset' } };
    if (action === 'wipe') return { type: 'config', sub: { action: 'wipe' } };
    throw new Error(`Unknown config action "${action}". Use list, get, set, reset, or wipe.`);
  }

  // Direct HTTP method
  if ((HTTP_METHODS as string[]).includes(first.toUpperCase())) {
    const method = first.toUpperCase() as HttpMethod;
    const url = argv[1];
    if (!url || url.startsWith('-')) {
      throw new Error(`Missing URL. Usage: forticise ${lower} <url> [options]`);
    }
    return {
      type: 'request',
      ...parseRequestOptions(method, url, argv.slice(2)),
    };
  }

  throw new Error(`Unknown command "${first}". Run "forticise help" for usage.`);
}

export function parseEnvFileContent(content: string): Array<{ key: string; value: string }> {
  const trimmed = content.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (Array.isArray(parsed.variables)) {
      return parsed.variables
        .filter(
          (v): v is { key: string; value?: unknown; enabled?: boolean } =>
            Boolean(v) &&
            typeof v === 'object' &&
            typeof (v as { key?: unknown }).key === 'string' &&
            (v as { enabled?: boolean }).enabled !== false
        )
        .map((v) => ({ key: v.key, value: String(v.value ?? '') }));
    }
    if (Array.isArray(parsed.values)) {
      return parsed.values
        .filter(
          (v): v is { key: string; value?: unknown; enabled?: boolean } =>
            Boolean(v) &&
            typeof v === 'object' &&
            typeof (v as { key?: unknown }).key === 'string' &&
            (v as { enabled?: boolean }).enabled !== false
        )
        .map((v) => ({ key: v.key, value: String(v.value ?? '') }));
    }
    return Object.entries(parsed).map(([key, value]) => ({
      key,
      value: value === null || value === undefined ? '' : String(value),
    }));
  }

  const pairs: Array<{ key: string; value: string }> = [];
  for (const line of content.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eqIdx = t.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = t.slice(0, eqIdx).trim();
    let value = t.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    pairs.push({ key, value });
  }
  return pairs;
}

export function buildEnvironment(
  baseVars: Array<{ key: string; value: string }>,
  overrides: Array<{ key: string; value: string }>
): Environment | null {
  const merged = new Map<string, string>();
  for (const v of baseVars) merged.set(v.key, v.value);
  for (const v of overrides) merged.set(v.key, v.value);
  if (merged.size === 0) return null;

  const now = Date.now();
  return {
    id: createId('env'),
    name: 'CLI Environment',
    createdAt: now,
    updatedAt: now,
    variables: Array.from(merged.entries()).map(([key, value]) => ({
      id: createId('var'),
      key,
      value,
      secret: false,
      enabled: true,
    })),
  };
}

export function buildRequestFromCli(
  opts: RequestOptions,
  bodyText?: string,
  formFiles?: Array<{ key: string; value: string; file?: File | null; fileName?: string; type: 'text' | 'file' }>
): ApiRequest {
  const req = createBlankRequest({
    name: opts.saveName || `${opts.method} ${opts.url}`,
    method: opts.method,
    url: opts.url,
    params: opts.params.map((p) => createEmptyKeyValueRow({ key: p.key, value: p.value })),
    headers: opts.headers.map((h) => createEmptyKeyValueRow({ key: h.key, value: h.value })),
  });

  if (opts.bearer) {
    req.auth = { type: 'bearer', bearer: { token: opts.bearer } };
  } else if (opts.basic) {
    req.auth = { type: 'basic', basic: opts.basic };
  } else if (opts.apiKey) {
    req.auth = { type: 'api-key', apiKey: opts.apiKey };
  }

  if (formFiles && formFiles.length > 0) {
    req.body.mode = 'form-data';
    req.body.formData = formFiles.map((f) =>
      createEmptyFormDataRow({
        key: f.key,
        value: f.value,
        type: f.type,
        file: f.file ?? null,
        fileName: f.fileName,
      })
    );
  } else if (opts.urlEncodedFields.length > 0) {
    req.body.mode = 'urlencoded';
    req.body.urlEncoded = opts.urlEncodedFields.map((r) =>
      createEmptyKeyValueRow({ key: r.key, value: r.value })
    );
  } else if (bodyText !== undefined) {
    const trimmed = bodyText.trim();
    const looksJson =
      (trimmed.startsWith('{') || trimmed.startsWith('[')) && isValidJsonString(trimmed);
    if (looksJson) {
      req.body.mode = 'json';
      req.body.json = bodyText;
    } else {
      req.body.mode = 'raw';
      req.body.raw = bodyText;
      req.body.rawContentType = 'text/plain';
    }
  }

  return req;
}

/** Tokenizes a shell-like line for the interactive REPL */
export function tokenizeLine(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaping = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (escaping) {
      current += ch;
      escaping = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escaping = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current) tokens.push(current);
  return tokens;
}

function isValidJsonString(value: string): boolean {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}
