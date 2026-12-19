#!/usr/bin/env node

// src/cli/index.ts
import fs2 from "fs";
import path2 from "path";

// src/utils/id.ts
function createId(prefix = "id") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value < 10 && idx > 0 ? value.toFixed(2) : value < 100 && idx > 0 ? value.toFixed(1) : Math.round(value)} ${units[idx]}`;
}
function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "0 ms";
  if (ms < 1e3) return `${Math.round(ms)} ms`;
  return `${(ms / 1e3).toFixed(2)} s`;
}

// src/utils/defaults.ts
var HTTP_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS"
];
var METHODS_WITHOUT_BODY = /* @__PURE__ */ new Set(["GET", "HEAD"]);
function createEmptyKeyValueRow(overrides = {}) {
  return {
    id: createId("kv"),
    key: "",
    value: "",
    description: "",
    enabled: true,
    ...overrides
  };
}
function createEmptyFormDataRow(overrides = {}) {
  return {
    id: createId("fd"),
    key: "",
    value: "",
    type: "text",
    description: "",
    enabled: true,
    file: null,
    ...overrides
  };
}
function createDefaultAuth() {
  return {
    type: "none",
    apiKey: { key: "X-API-Key", value: "", in: "header" },
    bearer: { token: "" },
    basic: { username: "", password: "" },
    oauth2: {
      token: "",
      headerPrefix: "Bearer",
      authUrl: "",
      tokenUrl: "",
      clientId: "",
      scope: "",
      redirectUri: typeof window !== "undefined" ? `${window.location.origin}/oauth/callback` : "",
      grantType: "manual"
    }
  };
}
function createBlankRequest(overrides = {}) {
  const now = Date.now();
  return {
    id: createId("req"),
    name: "Untitled Request",
    method: "GET",
    url: "",
    params: [],
    headers: [
      createEmptyKeyValueRow({ key: "Accept", value: "application/json", description: "Expected response format" })
    ],
    auth: createDefaultAuth(),
    body: {
      mode: "none",
      json: "{\n  \n}",
      raw: "",
      rawContentType: "text/plain",
      formData: [],
      urlEncoded: []
    },
    collectionId: null,
    folderId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

// src/cli/args.ts
var CLI_VERSION = "1.0.0";
var CLI_HELP_TEXT = `Forticise API Tester CLI  (standalone: forticise  |  GitHub CLI: gh forticise)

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
function requireValue(argv, index, flag) {
  const val = argv[index];
  if (val === void 0) {
    throw new Error(`Option "${flag}" requires a value.`);
  }
  return val;
}
function parseHeaderArg(raw) {
  const colonIdx = raw.indexOf(":");
  if (colonIdx <= 0) {
    throw new Error(`Invalid header "${raw}". Expected "Key: Value".`);
  }
  return {
    key: raw.slice(0, colonIdx).trim(),
    value: raw.slice(colonIdx + 1).trim()
  };
}
function parseKeyValArg(raw, sep, label) {
  const idx = raw.indexOf(sep);
  if (idx <= 0) {
    throw new Error(`Invalid ${label} "${raw}". Expected "KEY${sep}VALUE".`);
  }
  return {
    key: raw.slice(0, idx).trim(),
    value: raw.slice(idx + 1)
  };
}
function parseTimeout(raw) {
  const sec = Number(raw);
  if (!Number.isFinite(sec) || sec <= 0) {
    throw new Error(`Invalid --timeout value "${raw}". Must be a positive number of seconds.`);
  }
  return Math.round(sec * 1e3);
}
function parseCodeLang(raw) {
  const lower = raw.trim().toLowerCase();
  if (lower === "curl") return "curl";
  if (lower === "js" || lower === "javascript" || lower === "javascript-fetch" || lower === "fetch") {
    return "javascript-fetch";
  }
  if (lower === "node" || lower === "nodejs" || lower === "nodejs-fetch") {
    return "nodejs-fetch";
  }
  if (lower === "py" || lower === "python" || lower === "python-requests") {
    return "python-requests";
  }
  throw new Error(`Unsupported snippet language "${raw}". Use curl, js, node, or python.`);
}
function parseRequestOptions(method, url, rest) {
  const headers = [];
  const params = [];
  const formFields = [];
  const urlEncodedFields = [];
  const envVars = [];
  let data;
  let bearer;
  let basic;
  let apiKeyRaw;
  let apiKeyIn = "header";
  let envName;
  let envFile;
  let timeoutMs;
  let jsonOutput = false;
  let verbose = false;
  let failOnHttpError = false;
  let printCode;
  let outputFile;
  let saveToCollection;
  let saveName;
  let saveFolder;
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "-H" || arg === "--header") {
      headers.push(parseHeaderArg(requireValue(rest, ++i, arg)));
    } else if (arg === "-q" || arg === "--query") {
      params.push(parseKeyValArg(requireValue(rest, ++i, arg), "=", "query parameter"));
    } else if (arg === "-d" || arg === "--data") {
      data = requireValue(rest, ++i, arg);
    } else if (arg === "-F" || arg === "--form-data") {
      formFields.push(parseKeyValArg(requireValue(rest, ++i, arg), "=", "form-data field"));
    } else if (arg === "--form") {
      urlEncodedFields.push(parseKeyValArg(requireValue(rest, ++i, arg), "=", "form field"));
    } else if (arg === "--bearer") {
      bearer = requireValue(rest, ++i, "--bearer");
    } else if (arg === "--basic") {
      const pair = parseKeyValArg(requireValue(rest, ++i, "--basic"), ":", "basic auth");
      basic = { username: pair.key, password: pair.value };
    } else if (arg === "--api-key") {
      apiKeyRaw = parseKeyValArg(requireValue(rest, ++i, "--api-key"), ":", "api-key");
    } else if (arg === "--api-key-in") {
      const loc = requireValue(rest, ++i, "--api-key-in").toLowerCase();
      if (loc !== "header" && loc !== "query") {
        throw new Error(`Invalid --api-key-in value "${loc}". Use "header" or "query".`);
      }
      apiKeyIn = loc;
    } else if (arg === "--env") {
      envName = requireValue(rest, ++i, "--env");
    } else if (arg === "-e" || arg === "--env-var") {
      envVars.push(parseKeyValArg(requireValue(rest, ++i, arg), "=", "environment variable"));
    } else if (arg === "--env-file") {
      envFile = requireValue(rest, ++i, "--env-file");
    } else if (arg === "--timeout") {
      timeoutMs = parseTimeout(requireValue(rest, ++i, "--timeout"));
    } else if (arg === "--code") {
      printCode = parseCodeLang(requireValue(rest, ++i, "--code"));
    } else if (arg === "-o" || arg === "--output") {
      outputFile = requireValue(rest, ++i, arg);
    } else if (arg === "--save") {
      saveToCollection = requireValue(rest, ++i, "--save");
    } else if (arg === "--name") {
      saveName = requireValue(rest, ++i, "--name");
    } else if (arg === "--folder") {
      saveFolder = requireValue(rest, ++i, "--folder");
    } else if (arg === "--fail") {
      failOnHttpError = true;
    } else if (arg === "--json") {
      jsonOutput = true;
    } else if (arg === "-v" || arg === "--verbose") {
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
    apiKey: apiKeyRaw ? { ...apiKeyRaw, in: apiKeyIn } : void 0,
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
    saveFolder
  };
}
function parseRunOptions(target, rest) {
  let requestFilter;
  let folderFilter;
  let envName;
  let envFile;
  const envVars = [];
  let timeoutMs;
  let bail = false;
  let jsonOutput = false;
  let verbose = false;
  let failOnHttpError = true;
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--request") {
      requestFilter = requireValue(rest, ++i, "--request");
    } else if (arg === "--folder") {
      folderFilter = requireValue(rest, ++i, "--folder");
    } else if (arg === "--env") {
      envName = requireValue(rest, ++i, "--env");
    } else if (arg === "--env-file") {
      envFile = requireValue(rest, ++i, "--env-file");
    } else if (arg === "-e" || arg === "--env-var") {
      envVars.push(parseKeyValArg(requireValue(rest, ++i, arg), "=", "environment variable"));
    } else if (arg === "--timeout") {
      timeoutMs = parseTimeout(requireValue(rest, ++i, "--timeout"));
    } else if (arg === "--bail") {
      bail = true;
    } else if (arg === "--json") {
      jsonOutput = true;
    } else if (arg === "-v" || arg === "--verbose") {
      verbose = true;
    } else if (arg === "--fail") {
      failOnHttpError = true;
    } else if (arg === "--no-fail") {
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
    failOnHttpError
  };
}
function parseCliArgs(argv) {
  if (argv.length === 0) return { type: "help" };
  const first = argv[0];
  const lower = first.toLowerCase();
  if (lower === "help" || first === "-h" || first === "--help") return { type: "help" };
  if (lower === "version" || first === "-V" || first === "--version") return { type: "version" };
  if (lower === "shell" || lower === "repl" || lower === "interactive") return { type: "shell" };
  if (lower === "list") {
    const target = argv[1];
    if (!target) throw new Error("Usage: forticise list <file|collection> [--json]");
    return { type: "list", target, jsonOutput: argv.slice(2).includes("--json") };
  }
  if (lower === "run") {
    const target = argv[1];
    if (!target) throw new Error("Usage: forticise run <file|collection> [options]");
    return { type: "run", ...parseRunOptions(target, argv.slice(2)) };
  }
  if (lower === "snippet") {
    const target = argv[1];
    if (!target) throw new Error("Usage: forticise snippet <file|collection> [--code curl]");
    let requestFilter;
    let language = "curl";
    let envName;
    let envFile;
    const envVars = [];
    for (let i = 2; i < argv.length; i += 1) {
      const arg = argv[i];
      if (arg === "--request") requestFilter = requireValue(argv, ++i, "--request");
      else if (arg === "--code" || arg === "--lang") language = parseCodeLang(requireValue(argv, ++i, arg));
      else if (arg === "--env") envName = requireValue(argv, ++i, "--env");
      else if (arg === "--env-file") envFile = requireValue(argv, ++i, "--env-file");
      else if (arg === "-e" || arg === "--env-var") {
        envVars.push(parseKeyValArg(requireValue(argv, ++i, arg), "=", "environment variable"));
      } else {
        throw new Error(`Unknown option "${arg}".`);
      }
    }
    return { type: "snippet", target, requestFilter, language, envName, envFile, envVars };
  }
  if (lower === "col" || lower === "collection" || lower === "collections") {
    const action = (argv[1] || "list").toLowerCase();
    if (action === "list") {
      return { type: "col", sub: { action: "list", jsonOutput: argv.includes("--json") } };
    }
    if (action === "create") {
      const name = argv[2];
      if (!name) throw new Error('Usage: forticise col create <name> [--desc "description"]');
      const descIdx = argv.indexOf("--desc");
      const description = descIdx >= 0 ? argv[descIdx + 1] : void 0;
      return { type: "col", sub: { action: "create", name, description } };
    }
    if (action === "delete" || action === "rm") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise col delete <name|id>");
      return { type: "col", sub: { action: "delete", target } };
    }
    if (action === "show") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise col show <name|id> [--json]");
      return { type: "col", sub: { action: "show", target, jsonOutput: argv.includes("--json") } };
    }
    if (action === "folder") {
      const collection = argv[2];
      const folderName = argv[3];
      if (!collection || !folderName) {
        throw new Error("Usage: forticise col folder <collection> <folderName>");
      }
      return { type: "col", sub: { action: "folder", collection, folderName } };
    }
    if (action === "run") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise col run <name|id> [options]");
      return { type: "col", sub: { action: "run", ...parseRunOptions(target, argv.slice(3)) } };
    }
    throw new Error(`Unknown collection action "${action}". Use list, create, show, delete, folder, or run.`);
  }
  if (lower === "req" || lower === "request" || lower === "requests") {
    const action = (argv[1] || "list").toLowerCase();
    if (action === "list") {
      const rest = argv.slice(2);
      const collection = rest.find((a) => !a.startsWith("-"));
      return { type: "req", sub: { action: "list", collection, jsonOutput: rest.includes("--json") } };
    }
    if (action === "save") {
      const collection = argv[2];
      const name = argv[3];
      const methodRaw = argv[4];
      const url = argv[5];
      if (!collection || !name || !methodRaw || !url) {
        throw new Error("Usage: forticise req save <collection> <name> <method> <url> [options]");
      }
      const method = methodRaw.toUpperCase();
      if (!HTTP_METHODS.includes(method)) {
        throw new Error(`Unsupported HTTP method "${methodRaw}".`);
      }
      const opts = parseRequestOptions(method, url, argv.slice(6));
      return {
        type: "req",
        sub: { action: "save", collection, name, folder: opts.saveFolder, ...opts }
      };
    }
    if (action === "run") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise req run <name|id> [--collection <name>] [options]");
      const rest = argv.slice(3);
      let collection;
      let envName;
      let envFile;
      const envVars = [];
      let timeoutMs;
      let jsonOutput = false;
      let verbose = false;
      let failOnHttpError = true;
      for (let i = 0; i < rest.length; i += 1) {
        const arg = rest[i];
        if (arg === "--collection" || arg === "-c") collection = requireValue(rest, ++i, arg);
        else if (arg === "--env") envName = requireValue(rest, ++i, "--env");
        else if (arg === "--env-file") envFile = requireValue(rest, ++i, "--env-file");
        else if (arg === "-e" || arg === "--env-var") {
          envVars.push(parseKeyValArg(requireValue(rest, ++i, arg), "=", "environment variable"));
        } else if (arg === "--timeout") timeoutMs = parseTimeout(requireValue(rest, ++i, "--timeout"));
        else if (arg === "--json") jsonOutput = true;
        else if (arg === "-v" || arg === "--verbose") verbose = true;
        else if (arg === "--fail") failOnHttpError = true;
        else if (arg === "--no-fail") failOnHttpError = false;
        else throw new Error(`Unknown option "${arg}".`);
      }
      return {
        type: "req",
        sub: { action: "run", target, collection, envName, envFile, envVars, timeoutMs, jsonOutput, verbose, failOnHttpError }
      };
    }
    if (action === "delete" || action === "rm") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise req delete <name|id> [--collection <name>]");
      const colIdx = argv.indexOf("--collection");
      const collection = colIdx >= 0 ? argv[colIdx + 1] : void 0;
      return { type: "req", sub: { action: "delete", target, collection } };
    }
    if (action === "snippet") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise req snippet <name|id> [--code curl]");
      const rest = argv.slice(3);
      let collection;
      let language = "curl";
      let envName;
      let envFile;
      const envVars = [];
      for (let i = 0; i < rest.length; i += 1) {
        const arg = rest[i];
        if (arg === "--collection" || arg === "-c") collection = requireValue(rest, ++i, arg);
        else if (arg === "--code" || arg === "--lang") language = parseCodeLang(requireValue(rest, ++i, arg));
        else if (arg === "--env") envName = requireValue(rest, ++i, "--env");
        else if (arg === "--env-file") envFile = requireValue(rest, ++i, "--env-file");
        else if (arg === "-e" || arg === "--env-var") {
          envVars.push(parseKeyValArg(requireValue(rest, ++i, arg), "=", "environment variable"));
        } else throw new Error(`Unknown option "${arg}".`);
      }
      return {
        type: "req",
        sub: { action: "snippet", target, collection, language, envName, envFile, envVars }
      };
    }
    throw new Error(`Unknown request action "${action}". Use list, save, run, delete, or snippet.`);
  }
  if (lower === "env" || lower === "environment" || lower === "environments") {
    const action = (argv[1] || "list").toLowerCase();
    if (action === "list") {
      return { type: "env", sub: { action: "list", jsonOutput: argv.includes("--json") } };
    }
    if (action === "create") {
      const name = argv[2];
      if (!name) throw new Error("Usage: forticise env create <name>");
      return { type: "env", sub: { action: "create", name } };
    }
    if (action === "delete" || action === "rm") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise env delete <name|id>");
      return { type: "env", sub: { action: "delete", target } };
    }
    if (action === "use") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise env use <name|id|none>");
      return { type: "env", sub: { action: "use", target } };
    }
    if (action === "set") {
      const target = argv[2];
      const kvRaw = argv[3];
      if (!target || !kvRaw) {
        throw new Error("Usage: forticise env set <envName> <KEY=VALUE> [--secret]");
      }
      const { key, value } = parseKeyValArg(kvRaw, "=", "environment variable");
      return {
        type: "env",
        sub: { action: "set", target, key, value, secret: argv.includes("--secret") }
      };
    }
    if (action === "unset" || action === "rmvar") {
      const target = argv[2];
      const key = argv[3];
      if (!target || !key) throw new Error("Usage: forticise env unset <envName> <KEY>");
      return { type: "env", sub: { action: "unset", target, key } };
    }
    if (action === "show") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise env show <envName> [--reveal] [--json]");
      return {
        type: "env",
        sub: {
          action: "show",
          target,
          reveal: argv.includes("--reveal"),
          jsonOutput: argv.includes("--json")
        }
      };
    }
    throw new Error(`Unknown env action "${action}". Use list, create, use, show, set, unset, or delete.`);
  }
  if (lower === "history" || lower === "hist") {
    const action = (argv[1] || "list").toLowerCase();
    if (action === "list") {
      const rest = argv.slice(2);
      let limit = 20;
      let search;
      for (let i = 0; i < rest.length; i += 1) {
        if (rest[i] === "--limit" || rest[i] === "-n") {
          limit = Math.max(1, Number(requireValue(rest, ++i, rest[i])) || 20);
        } else if (rest[i] === "--search" || rest[i] === "-s") {
          search = requireValue(rest, ++i, rest[i]);
        }
      }
      return {
        type: "history",
        sub: { action: "list", limit, search, jsonOutput: rest.includes("--json") }
      };
    }
    if (action === "rerun") {
      const target = argv[2];
      if (!target) throw new Error("Usage: forticise history rerun <index|id>");
      const rest = argv.slice(3);
      return {
        type: "history",
        sub: {
          action: "rerun",
          target,
          jsonOutput: rest.includes("--json"),
          verbose: rest.includes("-v") || rest.includes("--verbose"),
          failOnHttpError: rest.includes("--fail")
        }
      };
    }
    if (action === "clear") {
      return { type: "history", sub: { action: "clear" } };
    }
    throw new Error(`Unknown history action "${action}". Use list, rerun, or clear.`);
  }
  if (lower === "import") {
    const file = argv[1];
    if (!file) throw new Error("Usage: forticise import <collection.json>");
    return { type: "import", file };
  }
  if (lower === "export") {
    const rest = argv.slice(1);
    let collection;
    let format = "forticise";
    let outputFile;
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === "--format" || arg === "-f") {
        const f = requireValue(rest, ++i, arg).toLowerCase();
        if (f !== "forticise" && f !== "postman" && f !== "postman-v2.1") {
          throw new Error(`Invalid export format "${f}". Use "forticise" or "postman".`);
        }
        format = f === "forticise" ? "forticise" : "postman";
      } else if (arg === "-o" || arg === "--output") {
        outputFile = requireValue(rest, ++i, arg);
      } else if (!arg.startsWith("-") && !collection) {
        collection = arg;
      } else {
        throw new Error(`Unknown option "${arg}".`);
      }
    }
    return { type: "export", collection, format, outputFile };
  }
  if (lower === "config") {
    const action = (argv[1] || "list").toLowerCase();
    if (action === "list") {
      return { type: "config", sub: { action: "list", jsonOutput: argv.includes("--json") } };
    }
    if (action === "get") {
      const key = argv[2];
      if (!key) throw new Error("Usage: forticise config get <key>");
      return { type: "config", sub: { action: "get", key } };
    }
    if (action === "set") {
      const key = argv[2];
      const value = argv[3];
      if (!key || value === void 0) throw new Error("Usage: forticise config set <key> <value>");
      return { type: "config", sub: { action: "set", key, value } };
    }
    if (action === "reset") return { type: "config", sub: { action: "reset" } };
    if (action === "wipe") return { type: "config", sub: { action: "wipe" } };
    throw new Error(`Unknown config action "${action}". Use list, get, set, reset, or wipe.`);
  }
  if (HTTP_METHODS.includes(first.toUpperCase())) {
    const method = first.toUpperCase();
    const url = argv[1];
    if (!url || url.startsWith("-")) {
      throw new Error(`Missing URL. Usage: forticise ${lower} <url> [options]`);
    }
    return {
      type: "request",
      ...parseRequestOptions(method, url, argv.slice(2))
    };
  }
  throw new Error(`Unknown command "${first}". Run "forticise help" for usage.`);
}
function parseEnvFileContent(content) {
  const trimmed = content.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed.variables)) {
      return parsed.variables.filter(
        (v) => Boolean(v) && typeof v === "object" && typeof v.key === "string" && v.enabled !== false
      ).map((v) => ({ key: v.key, value: String(v.value ?? "") }));
    }
    if (Array.isArray(parsed.values)) {
      return parsed.values.filter(
        (v) => Boolean(v) && typeof v === "object" && typeof v.key === "string" && v.enabled !== false
      ).map((v) => ({ key: v.key, value: String(v.value ?? "") }));
    }
    return Object.entries(parsed).map(([key, value]) => ({
      key,
      value: value === null || value === void 0 ? "" : String(value)
    }));
  }
  const pairs = [];
  for (const line of content.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eqIdx = t.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = t.slice(0, eqIdx).trim();
    let value = t.slice(eqIdx + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') || value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }
    pairs.push({ key, value });
  }
  return pairs;
}
function buildEnvironment(baseVars, overrides) {
  const merged = /* @__PURE__ */ new Map();
  for (const v of baseVars) merged.set(v.key, v.value);
  for (const v of overrides) merged.set(v.key, v.value);
  if (merged.size === 0) return null;
  const now = Date.now();
  return {
    id: createId("env"),
    name: "CLI Environment",
    createdAt: now,
    updatedAt: now,
    variables: Array.from(merged.entries()).map(([key, value]) => ({
      id: createId("var"),
      key,
      value,
      secret: false,
      enabled: true
    }))
  };
}
function buildRequestFromCli(opts, bodyText, formFiles) {
  const req = createBlankRequest({
    name: opts.saveName || `${opts.method} ${opts.url}`,
    method: opts.method,
    url: opts.url,
    params: opts.params.map((p) => createEmptyKeyValueRow({ key: p.key, value: p.value })),
    headers: opts.headers.map((h) => createEmptyKeyValueRow({ key: h.key, value: h.value }))
  });
  if (opts.bearer) {
    req.auth = { type: "bearer", bearer: { token: opts.bearer } };
  } else if (opts.basic) {
    req.auth = { type: "basic", basic: opts.basic };
  } else if (opts.apiKey) {
    req.auth = { type: "api-key", apiKey: opts.apiKey };
  }
  if (formFiles && formFiles.length > 0) {
    req.body.mode = "form-data";
    req.body.formData = formFiles.map(
      (f) => createEmptyFormDataRow({
        key: f.key,
        value: f.value,
        type: f.type,
        file: f.file ?? null,
        fileName: f.fileName
      })
    );
  } else if (opts.urlEncodedFields.length > 0) {
    req.body.mode = "urlencoded";
    req.body.urlEncoded = opts.urlEncodedFields.map(
      (r) => createEmptyKeyValueRow({ key: r.key, value: r.value })
    );
  } else if (bodyText !== void 0) {
    const trimmed = bodyText.trim();
    const looksJson = (trimmed.startsWith("{") || trimmed.startsWith("[")) && isValidJsonString(trimmed);
    if (looksJson) {
      req.body.mode = "json";
      req.body.json = bodyText;
    } else {
      req.body.mode = "raw";
      req.body.raw = bodyText;
      req.body.rawContentType = "text/plain";
    }
  }
  return req;
}
function tokenizeLine(input) {
  const tokens = [];
  let current = "";
  let quote = null;
  let escaping = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (escaping) {
      current += ch;
      escaping = false;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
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
        current = "";
      }
      continue;
    }
    current += ch;
  }
  if (current) tokens.push(current);
  return tokens;
}
function isValidJsonString(value) {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

// src/cli/store.ts
import fs from "fs";
import os from "os";
import path from "path";

// src/utils/headers.ts
var EXACT_FORBIDDEN_HEADERS = /* @__PURE__ */ new Set([
  "accept-charset",
  "accept-encoding",
  "access-control-request-headers",
  "access-control-request-method",
  "connection",
  "content-length",
  "cookie",
  "cookie2",
  "date",
  "dnt",
  "expect",
  "host",
  "keep-alive",
  "origin",
  "referer",
  "set-cookie",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "user-agent",
  "via"
]);
var SENSITIVE_HEADER_NAMES = /* @__PURE__ */ new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "api-key",
  "x-auth-token"
]);
function isForbiddenHeader(headerName) {
  const lower = headerName.trim().toLowerCase();
  if (!lower) return false;
  if (EXACT_FORBIDDEN_HEADERS.has(lower)) return true;
  if (lower.startsWith("proxy-") || lower.startsWith("sec-")) return true;
  return false;
}
function isSensitiveHeader(headerName) {
  const lower = headerName.trim().toLowerCase();
  return SENSITIVE_HEADER_NAMES.has(lower) || lower.includes("token") || lower.includes("secret") || lower.includes("api-key");
}
function hasHeader(headers, name) {
  const lower = name.trim().toLowerCase();
  return Object.keys(headers).some((k) => k.toLowerCase() === lower);
}
function redactHeaderValue(key, value) {
  if (!isSensitiveHeader(key)) return value;
  if (!value) return "";
  const parts = value.split(" ");
  if (parts.length === 2 && /^(bearer|basic|token)$/i.test(parts[0])) {
    return `${parts[0]} \u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022`;
  }
  return "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
}

// src/cli/store.ts
var DEFAULT_CLI_CONFIG = {
  defaultMethod: "GET",
  defaultTimeoutMs: 3e4,
  maxHistoryEntries: 500,
  storeSecretsInHistory: false,
  prettyPrintJson: true,
  activeEnvironmentId: null
};
function getForticiseHome() {
  if (process.env.FORTICISE_HOME && process.env.FORTICISE_HOME.trim()) {
    return path.resolve(process.env.FORTICISE_HOME.trim());
  }
  return path.join(os.homedir(), ".forticise");
}
function ensureHomeDir() {
  const dir = getForticiseHome();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 448 });
  }
  return dir;
}
function filePath(name) {
  return path.join(ensureHomeDir(), name);
}
function readJsonFile(name, fallback) {
  const target = filePath(name);
  if (!fs.existsSync(target)) return fallback;
  try {
    const raw = fs.readFileSync(target, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function writeJsonFile(name, data) {
  const target = filePath(name);
  fs.writeFileSync(target, `${JSON.stringify(data, null, 2)}
`, {
    encoding: "utf8",
    mode: 384
  });
}
var cliStore = {
  getHome() {
    return getForticiseHome();
  },
  loadConfig() {
    const loaded = readJsonFile("config.json", {});
    return { ...DEFAULT_CLI_CONFIG, ...loaded };
  },
  saveConfig(config) {
    writeJsonFile("config.json", config);
  },
  resetConfig() {
    const fresh = { ...DEFAULT_CLI_CONFIG };
    writeJsonFile("config.json", fresh);
    return fresh;
  },
  loadCollections() {
    return readJsonFile("collections.json", []);
  },
  saveCollections(collections) {
    const sanitized = collections.map((col) => ({
      ...col,
      requests: col.requests.map((req) => ({
        ...req,
        body: {
          ...req.body,
          formData: req.body.formData.map(({ file: _file, ...rest }) => ({
            ...rest,
            file: null
          }))
        }
      }))
    }));
    writeJsonFile("collections.json", sanitized);
  },
  findCollection(nameOrId) {
    const all = this.loadCollections();
    const lower = nameOrId.toLowerCase();
    return all.find((c2) => c2.id === nameOrId) ?? all.find((c2) => c2.name.toLowerCase() === lower) ?? all.find((c2) => c2.name.toLowerCase().includes(lower));
  },
  loadEnvironments() {
    return readJsonFile("environments.json", []);
  },
  saveEnvironments(environments) {
    writeJsonFile("environments.json", environments);
  },
  findEnvironment(nameOrId) {
    const all = this.loadEnvironments();
    const lower = nameOrId.toLowerCase();
    return all.find((e) => e.id === nameOrId) ?? all.find((e) => e.name.toLowerCase() === lower) ?? all.find((e) => e.name.toLowerCase().includes(lower));
  },
  getActiveEnvironment() {
    const config = this.loadConfig();
    if (!config.activeEnvironmentId) return null;
    return this.loadEnvironments().find((e) => e.id === config.activeEnvironmentId) ?? null;
  },
  loadHistory() {
    return readJsonFile("history.json", []);
  },
  saveHistory(entries) {
    writeJsonFile("history.json", entries);
  },
  recordHistory(request, resolvedUrl, status, statusText, durationMs, sizeBytes, errorKind) {
    const config = this.loadConfig();
    const entry = {
      id: createId("hist"),
      method: request.method,
      url: resolvedUrl || request.url,
      name: request.name,
      timestamp: Date.now(),
      status: status > 0 ? status : void 0,
      statusText: statusText || void 0,
      durationMs,
      sizeBytes,
      errorKind,
      requestSnapshot: {
        method: request.method,
        url: request.url,
        params: request.params.map((p) => ({ ...p })),
        headers: request.headers.map((h) => ({
          ...h,
          value: !config.storeSecretsInHistory && isSensitiveHeader(h.key) ? redactHeaderValue(h.key, h.value) : h.value
        })),
        body: {
          mode: request.body.mode,
          json: request.body.json,
          raw: request.body.raw,
          rawContentType: request.body.rawContentType,
          urlEncoded: request.body.urlEncoded.map((r) => ({ ...r })),
          formData: request.body.formData.map(({ file: _file, ...rest }) => ({ ...rest }))
        },
        authType: request.auth.type
      }
    };
    const next = [entry, ...this.loadHistory()].slice(0, config.maxHistoryEntries);
    this.saveHistory(next);
    return entry;
  },
  clearHistory() {
    this.saveHistory([]);
  },
  wipeAll() {
    const dir = getForticiseHome();
    if (fs.existsSync(dir)) {
      for (const name of ["collections.json", "environments.json", "history.json", "config.json"]) {
        const target = path.join(dir, name);
        if (fs.existsSync(target)) {
          fs.unlinkSync(target);
        }
      }
    }
  }
};

// src/cli/repl.ts
import readline from "readline";
async function startRepl(executeArgv) {
  const buildPrompt = () => {
    const activeEnv = cliStore.getActiveEnvironment();
    return activeEnv ? `forticise [${activeEnv.name}]> ` : "forticise> ";
  };
  process.stdout.write(
    'Forticise API Tester Interactive Shell\nType any command (e.g., "get https://jsonplaceholder.typicode.com/posts/1", "col list", "help", or "exit").\n\n'
  );
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: buildPrompt()
  });
  rl.prompt();
  return new Promise((resolve) => {
    rl.on("line", async (line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        rl.setPrompt(buildPrompt());
        rl.prompt();
        return;
      }
      if (trimmed === "exit" || trimmed === "quit" || trimmed === ".exit") {
        rl.close();
        return;
      }
      rl.pause();
      try {
        const argv = tokenizeLine(trimmed);
        await executeArgv(argv);
      } catch (err) {
        process.stderr.write(`${err instanceof Error ? err.message : String(err)}
`);
      } finally {
        rl.setPrompt(buildPrompt());
        rl.resume();
        rl.prompt();
      }
    });
    rl.on("close", () => {
      process.stdout.write("\n");
      resolve(0);
    });
  });
}

// src/utils/auth.ts
function encodeBase64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
function buildAuthArtifacts(auth) {
  const headers = {};
  const queryParams = [];
  switch (auth.type) {
    case "api-key": {
      const key = auth.apiKey?.key?.trim() ?? "";
      const value = auth.apiKey?.value ?? "";
      if (key) {
        if (auth.apiKey?.in === "query") {
          queryParams.push({ key, value });
        } else {
          headers[key] = value;
        }
      }
      break;
    }
    case "bearer": {
      const token = auth.bearer?.token?.trim() ?? "";
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      break;
    }
    case "basic": {
      const username = auth.basic?.username ?? "";
      const password = auth.basic?.password ?? "";
      if (username || password) {
        headers["Authorization"] = `Basic ${encodeBase64Utf8(`${username}:${password}`)}`;
      }
      break;
    }
    case "oauth2": {
      const token = auth.oauth2?.token?.trim() ?? "";
      const prefix = auth.oauth2?.headerPrefix?.trim() || "Bearer";
      if (token) {
        headers["Authorization"] = `${prefix} ${token}`;
      }
      break;
    }
    case "none":
    default:
      break;
  }
  return { headers, queryParams };
}

// src/utils/env.ts
var VARIABLE_PATTERN = /\{\{\s*([a-zA-Z0-9_.\-$]+)\s*\}\}/g;
function buildVariableMap(environment) {
  const map = /* @__PURE__ */ new Map();
  if (!environment) return map;
  for (const variable of environment.variables) {
    if (variable.enabled && variable.key.trim() !== "") {
      map.set(variable.key.trim(), variable.value);
    }
  }
  return map;
}
function resolveVariables(input, variables) {
  if (!input || !input.includes("{{")) {
    return { resolved: input, unresolved: [], usedVariables: [] };
  }
  const unresolved = /* @__PURE__ */ new Set();
  const usedVariables = /* @__PURE__ */ new Set();
  const resolved = input.replace(VARIABLE_PATTERN, (fullMatch, varName) => {
    const trimmed = varName.trim();
    if (variables.has(trimmed)) {
      usedVariables.add(trimmed);
      return variables.get(trimmed) ?? "";
    }
    unresolved.add(trimmed);
    return fullMatch;
  });
  return {
    resolved,
    unresolved: Array.from(unresolved),
    usedVariables: Array.from(usedVariables)
  };
}

// src/utils/json.ts
function validateJson(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, parsed: void 0 };
  }
  try {
    const parsed = JSON.parse(trimmed);
    return { valid: true, parsed };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON syntax";
    const positionMatch = message.match(/position\s+(\d+)/i);
    if (positionMatch) {
      const pos = Number(positionMatch[1]);
      const { line, column } = getLineAndColumn(trimmed, pos);
      return {
        valid: false,
        error: `${message} (line ${line}, column ${column})`,
        line,
        column
      };
    }
    const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lineColMatch) {
      return {
        valid: false,
        error: message,
        line: Number(lineColMatch[1]),
        column: Number(lineColMatch[2])
      };
    }
    return { valid: false, error: message };
  }
}
function getLineAndColumn(text, position) {
  const clamped = Math.max(0, Math.min(position, text.length));
  const slice = text.slice(0, clamped);
  const lines = slice.split("\n");
  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1
  };
}

// src/utils/url.ts
function validateUrl(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: "Please enter a request URL (for example, https://api.example.com/v1/users)."
    };
  }
  if (/\{\{[^}]+\}\}/.test(trimmed)) {
    return {
      valid: false,
      error: "URL contains unresolved environment variables."
    };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    const scheme = trimmed.split(":")[0];
    return {
      valid: false,
      error: `Unsupported protocol "${scheme}:". Only http:// and https:// URLs are supported.`
    };
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      error: "URL must start with https:// or http://."
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) {
      return {
        valid: false,
        error: "URL is missing a valid hostname."
      };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return {
      valid: false,
      error: "Invalid URL format. Check hostname, port, and path syntax."
    };
  }
}
function splitUrlAndQuery(url) {
  const hashIdx = url.indexOf("#");
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : "";
  const withoutHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const qIdx = withoutHash.indexOf("?");
  if (qIdx < 0) {
    return { base: withoutHash, query: "", hash };
  }
  return {
    base: withoutHash.slice(0, qIdx),
    query: withoutHash.slice(qIdx + 1),
    hash
  };
}
function appendQueryParams(url, extraParams) {
  if (extraParams.length === 0) return url;
  const parsed = new URL(url);
  for (const param of extraParams) {
    if (param.key.trim()) {
      parsed.searchParams.append(param.key, param.value);
    }
  }
  return parsed.toString();
}
function buildUrlFromParts(baseUrl, params) {
  const { base, query, hash } = splitUrlAndQuery(baseUrl);
  const enabledParams = params.filter((p) => p.enabled && p.key.trim() !== "");
  if (enabledParams.length > 0) {
    const encoded = enabledParams.map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`).join("&");
    return `${base}?${encoded}${hash}`;
  }
  if (params.length === 0 && query) {
    return `${base}?${query}${hash}`;
  }
  return `${base}${hash}`;
}

// src/services/requestEngine.ts
function makeErrorResponse(kind, title, message, details, snapshot) {
  return {
    ok: false,
    status: 0,
    statusText: "",
    headers: [],
    bodyText: "",
    contentType: "",
    responseKind: "empty",
    sizeBytes: 0,
    durationMs: Math.max(0, snapshot.completedAt - snapshot.startedAt),
    startedAt: snapshot.startedAt,
    completedAt: snapshot.completedAt,
    cookies: [],
    cookiesNote: "No cookies available because the request did not receive an HTTP response.",
    error: { kind, title, message, details },
    requestSnapshot: snapshot
  };
}
function detectResponseKind(contentType, bodyText, sizeBytes) {
  if (sizeBytes === 0) return "empty";
  const ct = contentType.toLowerCase();
  if (ct.includes("json") || ct.includes("+json")) return "json";
  if (ct.includes("html")) return "html";
  if (ct.includes("xml") || ct.includes("+xml") || ct.includes("svg")) return "xml";
  if (ct.includes("javascript") || ct.includes("ecmascript")) return "javascript";
  if (ct.startsWith("image/") || ct.startsWith("audio/") || ct.startsWith("video/") || ct.includes("pdf") || ct.includes("octet-stream") || ct.includes("zip") || ct.includes("gzip") || ct.includes("font/") || ct.includes("wasm")) {
    return "binary";
  }
  const trimmed = bodyText.trim();
  if (!ct && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
    const check = validateJson(trimmed);
    if (check.valid) return "json";
  }
  if (ct.startsWith("text/") || ct.includes("charset=") || ct === "") {
    return "text";
  }
  return "binary";
}
function getReadableCookiesForUrl(url) {
  try {
    const target = new URL(url);
    const sameOrigin = typeof window !== "undefined" && target.origin === window.location.origin;
    if (!sameOrigin) {
      return {
        cookies: [],
        note: "Browsers do not expose cookies or Set-Cookie headers for cross-origin responses via Fetch API. Use your browser DevTools Network tab to inspect cookies for external origins."
      };
    }
    if (typeof document === "undefined" || !document.cookie) {
      return {
        cookies: [],
        note: "No non-HttpOnly cookies are accessible for this origin."
      };
    }
    const cookies = document.cookie.split(";").map((entry) => entry.trim()).filter(Boolean).map((entry) => {
      const eqIdx = entry.indexOf("=");
      return {
        name: eqIdx >= 0 ? entry.slice(0, eqIdx).trim() : entry,
        value: eqIdx >= 0 ? entry.slice(eqIdx + 1).trim() : ""
      };
    });
    return {
      cookies,
      note: "Showing JavaScript-accessible (non-HttpOnly) cookies for the current origin only."
    };
  } catch {
    return {
      cookies: [],
      note: "Cookies could not be inspected for this URL."
    };
  }
}
function prepareHttpRequest(request, environment, options) {
  const allowRestrictedHeaders = options?.allowRestrictedHeaders === true;
  const vars = buildVariableMap(environment);
  const unresolvedSet = /* @__PURE__ */ new Set();
  const resolveField = (value) => {
    const res = resolveVariables(value, vars);
    res.unresolved.forEach((name) => unresolvedSet.add(name));
    return res.resolved;
  };
  const resolvedBaseUrl = resolveField(request.url.trim());
  const resolvedParams = request.params.map((p) => ({
    ...p,
    key: p.enabled ? resolveField(p.key) : p.key,
    value: p.enabled ? resolveField(p.value) : p.value
  }));
  let finalUrl = buildUrlFromParts(resolvedBaseUrl, resolvedParams);
  const authResolved = buildAuthArtifacts({
    type: request.auth.type,
    apiKey: request.auth.apiKey ? {
      key: resolveField(request.auth.apiKey.key),
      value: resolveField(request.auth.apiKey.value),
      in: request.auth.apiKey.in
    } : void 0,
    bearer: request.auth.bearer ? { token: resolveField(request.auth.bearer.token) } : void 0,
    basic: request.auth.basic ? {
      username: resolveField(request.auth.basic.username),
      password: resolveField(request.auth.basic.password)
    } : void 0,
    oauth2: request.auth.oauth2 ? {
      ...request.auth.oauth2,
      token: resolveField(request.auth.oauth2.token),
      headerPrefix: resolveField(request.auth.oauth2.headerPrefix || "Bearer")
    } : void 0
  });
  const headers = {};
  const skippedForbiddenHeaders = [];
  for (const row of request.headers) {
    if (!row.enabled) continue;
    const key = resolveField(row.key).trim();
    if (!key) continue;
    const value = resolveField(row.value);
    if (!allowRestrictedHeaders && isForbiddenHeader(key)) {
      skippedForbiddenHeaders.push(key);
      continue;
    }
    headers[key] = value;
  }
  for (const [key, value] of Object.entries(authResolved.headers)) {
    if (!allowRestrictedHeaders && isForbiddenHeader(key)) {
      skippedForbiddenHeaders.push(key);
      continue;
    }
    if (!hasHeader(headers, key)) {
      headers[key] = value;
    }
  }
  let body;
  let bodyPreview;
  const canSendBody = !METHODS_WITHOUT_BODY.has(request.method);
  if (canSendBody) {
    switch (request.body.mode) {
      case "json": {
        const resolvedJson = resolveField(request.body.json);
        if (resolvedJson.trim()) {
          if (unresolvedSet.size === 0) {
            const jsonCheck = validateJson(resolvedJson);
            if (!jsonCheck.valid) {
              return {
                resolvedUrl: finalUrl,
                headers,
                snapshotHeaders: Object.entries(headers).map(([key, value]) => ({
                  key,
                  value: isSensitiveHeader(key) ? redactHeaderValue(key, value) : value,
                  redacted: isSensitiveHeader(key)
                })),
                skippedForbiddenHeaders,
                body: void 0,
                bodyPreview: resolvedJson,
                unresolvedVariables: [],
                validationError: {
                  kind: "invalid-json",
                  title: "Invalid JSON request body",
                  message: jsonCheck.error || "The JSON payload could not be parsed.",
                  details: [
                    "Use Format JSON or inspect the highlighted syntax before sending."
                  ]
                }
              };
            }
          }
          body = resolvedJson;
          bodyPreview = resolvedJson;
          if (!hasHeader(headers, "Content-Type")) {
            headers["Content-Type"] = "application/json";
          }
        }
        break;
      }
      case "raw": {
        const resolvedRaw = resolveField(request.body.raw);
        body = resolvedRaw;
        bodyPreview = resolvedRaw;
        if (resolvedRaw && !hasHeader(headers, "Content-Type")) {
          headers["Content-Type"] = request.body.rawContentType || "text/plain";
        }
        break;
      }
      case "urlencoded": {
        const params = new URLSearchParams();
        const previewPairs = [];
        for (const row of request.body.urlEncoded) {
          if (!row.enabled) continue;
          const k = resolveField(row.key);
          if (!k) continue;
          const v = resolveField(row.value);
          params.append(k, v);
          previewPairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
        }
        body = params;
        bodyPreview = previewPairs.join("&");
        if (!hasHeader(headers, "Content-Type")) {
          headers["Content-Type"] = "application/x-www-form-urlencoded;charset=UTF-8";
        }
        break;
      }
      case "form-data": {
        const formData = new FormData();
        const lines = [];
        for (const row of request.body.formData) {
          if (!row.enabled) continue;
          const k = resolveField(row.key);
          if (!k) continue;
          if (row.type === "file" && row.file) {
            formData.append(k, row.file, row.file.name);
            lines.push(`${k}: [File: ${row.file.name}]`);
          } else {
            const v = resolveField(row.value);
            formData.append(k, v);
            lines.push(`${k}: ${v}`);
          }
        }
        body = formData;
        bodyPreview = lines.join("\n");
        for (const existingKey of Object.keys(headers)) {
          if (existingKey.toLowerCase() === "content-type") {
            delete headers[existingKey];
          }
        }
        break;
      }
      case "none":
      default:
        break;
    }
  }
  const snapshotHeaders = Object.entries(headers).map(([key, value]) => ({
    key,
    value: isSensitiveHeader(key) ? redactHeaderValue(key, value) : value,
    redacted: isSensitiveHeader(key)
  }));
  const unresolvedVariables = Array.from(unresolvedSet);
  if (unresolvedVariables.length > 0) {
    return {
      resolvedUrl: finalUrl,
      headers,
      snapshotHeaders,
      skippedForbiddenHeaders,
      body: void 0,
      bodyPreview,
      unresolvedVariables,
      validationError: {
        kind: "unresolved-var",
        title: "Unresolved environment variables",
        message: `The following variables are not defined in the active environment: ${unresolvedVariables.map((v) => `{{${v}}}`).join(", ")}.`,
        details: [
          "Select an environment containing these variables or define them in the Environments view."
        ]
      }
    };
  }
  const urlCheck = validateUrl(finalUrl);
  if (!urlCheck.valid) {
    return {
      resolvedUrl: finalUrl,
      headers,
      snapshotHeaders,
      skippedForbiddenHeaders,
      body: void 0,
      bodyPreview,
      unresolvedVariables: [],
      validationError: {
        kind: "invalid-url",
        title: "Invalid request URL",
        message: urlCheck.error || "Enter a valid http:// or https:// URL."
      }
    };
  }
  finalUrl = appendQueryParams(urlCheck.normalizedUrl || finalUrl, authResolved.queryParams);
  return {
    resolvedUrl: finalUrl,
    headers,
    snapshotHeaders,
    skippedForbiddenHeaders,
    body,
    bodyPreview,
    unresolvedVariables: []
  };
}
async function executeHttpRequest(options) {
  const {
    request,
    environment = null,
    timeoutMs = 3e4,
    signal: externalSignal,
    transport = (url, init) => fetch(url, init),
    allowRestrictedHeaders = false
  } = options;
  const startedAt = Date.now();
  const prepared = prepareHttpRequest(request, environment, { allowRestrictedHeaders });
  if (prepared.validationError) {
    const completedAt = Date.now();
    return makeErrorResponse(
      prepared.validationError.kind,
      prepared.validationError.title,
      prepared.validationError.message,
      prepared.validationError.details,
      {
        method: request.method,
        url: prepared.resolvedUrl || request.url,
        headers: prepared.snapshotHeaders,
        bodyPreview: prepared.bodyPreview,
        bodyMode: request.body.mode,
        startedAt,
        completedAt,
        durationMs: completedAt - startedAt,
        timeoutMs
      }
    );
  }
  const controller = new AbortController();
  let timedOut = false;
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(100, timeoutMs));
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutHandle);
      const completedAt = Date.now();
      return makeErrorResponse(
        "aborted",
        "Request cancelled",
        "The request was cancelled before it started.",
        void 0,
        {
          method: request.method,
          url: prepared.resolvedUrl,
          headers: prepared.snapshotHeaders,
          bodyPreview: prepared.bodyPreview,
          bodyMode: request.body.mode,
          startedAt,
          completedAt,
          durationMs: completedAt - startedAt,
          timeoutMs
        }
      );
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  try {
    const init = {
      method: request.method,
      headers: prepared.headers,
      body: prepared.body,
      signal: controller.signal
    };
    const perfStart = typeof performance !== "undefined" ? performance.now() : startedAt;
    const response = await transport(prepared.resolvedUrl, init);
    const responseHeaders = [];
    response.headers.forEach((value, key) => {
      responseHeaders.push({ key, value });
    });
    const contentType = response.headers.get("content-type") || "";
    const arrayBuffer = request.method === "HEAD" ? new ArrayBuffer(0) : await response.arrayBuffer();
    const perfEnd = typeof performance !== "undefined" ? performance.now() : Date.now();
    const completedAt = Date.now();
    const durationMs = Math.max(0, Math.round(perfEnd - perfStart));
    const sizeBytes = arrayBuffer.byteLength;
    let bodyText = "";
    let bodyBlob;
    let bodyBlobUrl;
    const preliminaryKind = detectResponseKind(contentType, "", sizeBytes);
    if (sizeBytes > 0) {
      if (preliminaryKind === "binary") {
        bodyBlob = new Blob([arrayBuffer], { type: contentType || "application/octet-stream" });
        if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
          bodyBlobUrl = URL.createObjectURL(bodyBlob);
        }
      } else {
        bodyText = new TextDecoder("utf-8", { fatal: false }).decode(arrayBuffer);
      }
    }
    const responseKind = detectResponseKind(contentType, bodyText, sizeBytes);
    let parsedJson;
    let jsonParseError;
    if (responseKind === "json" && bodyText.trim()) {
      const jsonResult = validateJson(bodyText);
      if (jsonResult.valid) {
        parsedJson = jsonResult.parsed;
      } else {
        jsonParseError = jsonResult.error;
      }
    }
    const cookieInfo = getReadableCookiesForUrl(prepared.resolvedUrl);
    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
      bodyText,
      bodyBlob,
      bodyBlobUrl,
      contentType,
      responseKind,
      sizeBytes,
      durationMs,
      startedAt,
      completedAt,
      parsedJson,
      jsonParseError,
      cookies: cookieInfo.cookies,
      cookiesNote: cookieInfo.note,
      requestSnapshot: {
        method: request.method,
        url: prepared.resolvedUrl,
        headers: prepared.snapshotHeaders,
        bodyPreview: prepared.bodyPreview,
        bodyMode: request.body.mode,
        startedAt,
        completedAt,
        durationMs,
        timeoutMs
      }
    };
  } catch (err) {
    const completedAt = Date.now();
    const snapshot = {
      method: request.method,
      url: prepared.resolvedUrl,
      headers: prepared.snapshotHeaders,
      bodyPreview: prepared.bodyPreview,
      bodyMode: request.body.mode,
      startedAt,
      completedAt,
      durationMs: Math.max(0, completedAt - startedAt),
      timeoutMs
    };
    if (timedOut) {
      return makeErrorResponse(
        "timeout",
        "Request timed out",
        `The server did not respond within ${(timeoutMs / 1e3).toFixed(1)} seconds.`,
        [
          "Increase the default request timeout in Settings if this endpoint is expected to be slow.",
          "Confirm the endpoint URL is reachable from your network."
        ],
        snapshot
      );
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      return makeErrorResponse(
        "aborted",
        "Request cancelled",
        "The in-flight HTTP request was aborted before a response arrived.",
        void 0,
        snapshot
      );
    }
    if (err instanceof Error && err.name === "AbortError") {
      return makeErrorResponse(
        "aborted",
        "Request cancelled",
        "The in-flight HTTP request was aborted before a response arrived.",
        void 0,
        snapshot
      );
    }
    const isNetworkOrCors = err instanceof TypeError;
    if (isNetworkOrCors) {
      return makeErrorResponse(
        "cors-or-network",
        "Request blocked by browser security (CORS) or network error",
        "The browser could not complete this request or read the response. This usually happens when an API server does not allow requests from this web origin via CORS headers, or when the server is unreachable.",
        [
          "CORS (Cross-Origin Resource Sharing) is a browser security policy. The API server must return Access-Control-Allow-Origin allowing this origin.",
          "This does not necessarily mean the API server returned an HTTP error \u2014 no HTTP status code is exposed to the browser when CORS blocks the response.",
          "Check DevTools Console/Network for exact CORS details, verify TLS/HTTPS certificates, or copy the generated cURL command to test outside browser restrictions."
        ],
        snapshot
      );
    }
    return makeErrorResponse(
      "unknown",
      "Request failed",
      err instanceof Error ? err.message : "An unexpected error occurred while executing the request.",
      void 0,
      snapshot
    );
  } finally {
    clearTimeout(timeoutHandle);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

// src/features/import-export/converter.ts
function exportForticiseCollections(collections) {
  const sanitized = collections.map((col) => ({
    ...col,
    requests: col.requests.map((req) => ({
      ...req,
      body: {
        ...req.body,
        formData: req.body.formData.map(({ file: _file, ...rest }) => ({
          ...rest,
          file: null
        }))
      }
    }))
  }));
  const bundle = {
    format: "forticise-api-tester",
    version: "1.0.0",
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    collections: sanitized
  };
  return JSON.stringify(bundle, null, 2);
}
function exportPostmanV21Collection(collection) {
  const mapRequestToPostmanItem = (req) => {
    const query = req.params.filter((p) => p.key.trim() !== "").map((p) => ({
      key: p.key,
      value: p.value,
      description: p.description || "",
      disabled: !p.enabled
    }));
    const header = req.headers.filter((h) => h.key.trim() !== "").map((h) => ({
      key: h.key,
      value: h.value,
      description: h.description || "",
      disabled: !h.enabled
    }));
    let body = void 0;
    if (req.body.mode === "json") {
      body = {
        mode: "raw",
        raw: req.body.json,
        options: { raw: { language: "json" } }
      };
    } else if (req.body.mode === "raw") {
      body = {
        mode: "raw",
        raw: req.body.raw,
        options: { raw: { language: "text" } }
      };
    } else if (req.body.mode === "urlencoded") {
      body = {
        mode: "urlencoded",
        urlencoded: req.body.urlEncoded.map((r) => ({
          key: r.key,
          value: r.value,
          description: r.description || "",
          disabled: !r.enabled
        }))
      };
    } else if (req.body.mode === "form-data") {
      body = {
        mode: "formdata",
        formdata: req.body.formData.map((r) => ({
          key: r.key,
          value: r.type === "text" ? r.value : void 0,
          src: r.type === "file" ? r.fileName || "" : void 0,
          type: r.type,
          description: r.description || "",
          disabled: !r.enabled
        }))
      };
    }
    let auth;
    if (req.auth.type === "bearer" && req.auth.bearer) {
      auth = {
        type: "bearer",
        bearer: [{ key: "token", value: req.auth.bearer.token }]
      };
    } else if (req.auth.type === "basic" && req.auth.basic) {
      auth = {
        type: "basic",
        basic: [
          { key: "username", value: req.auth.basic.username },
          { key: "password", value: req.auth.basic.password }
        ]
      };
    } else if (req.auth.type === "api-key" && req.auth.apiKey) {
      auth = {
        type: "apikey",
        apikey: [
          { key: "key", value: req.auth.apiKey.key },
          { key: "value", value: req.auth.apiKey.value },
          { key: "in", value: req.auth.apiKey.in }
        ]
      };
    } else if (req.auth.type === "oauth2" && req.auth.oauth2) {
      auth = {
        type: "oauth2",
        oauth2: [
          { key: "accessToken", value: req.auth.oauth2.token },
          { key: "headerPrefix", value: req.auth.oauth2.headerPrefix }
        ]
      };
    }
    return {
      name: req.name,
      request: {
        method: req.method,
        header,
        auth,
        description: req.description || "",
        url: {
          raw: req.url,
          query
        },
        body
      }
    };
  };
  const buildFolderItems = (parentFolderId) => {
    const folders = collection.folders.filter((f) => (f.parentFolderId ?? null) === parentFolderId).map((folder) => ({
      name: folder.name,
      description: folder.description || "",
      item: buildFolderItems(folder.id)
    }));
    const folderRequests = collection.requests.filter((r) => (r.folderId ?? null) === parentFolderId).map(mapRequestToPostmanItem);
    return [...folders, ...folderRequests];
  };
  const output = {
    info: {
      name: collection.name,
      description: collection.description || "",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
    },
    item: buildFolderItems(null)
  };
  return JSON.stringify(output, null, 2);
}
function importCollectionsFromJson(jsonText) {
  if (!jsonText.trim()) {
    throw new Error("The imported file is empty.");
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON";
    throw new Error(`Invalid JSON file: ${message}`);
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Imported JSON must be an object.");
  }
  const record = parsed;
  if (record.format === "forticise-api-tester" && Array.isArray(record.collections)) {
    return parseForticiseBundle(record);
  }
  if (record.info && typeof record.info === "object" && Array.isArray(record.item)) {
    return parsePostmanCollection(record);
  }
  throw new Error(
    "Unrecognized collection format. Supported formats are Forticise native JSON and Postman Collection v2.1."
  );
}
function parseForticiseBundle(bundle) {
  const warnings = [];
  const now = Date.now();
  const collections = [];
  for (const rawCol of bundle.collections) {
    if (!rawCol || typeof rawCol !== "object" || typeof rawCol.name !== "string") {
      warnings.push("Skipped an invalid collection entry without a name.");
      continue;
    }
    const newColId = createId("col");
    const folderIdMap = /* @__PURE__ */ new Map();
    const folders = [];
    if (Array.isArray(rawCol.folders)) {
      for (const f of rawCol.folders) {
        if (!f || typeof f.name !== "string") continue;
        const newId = createId("fld");
        folderIdMap.set(f.id, newId);
        folders.push({
          id: newId,
          name: f.name,
          description: typeof f.description === "string" ? f.description : "",
          parentFolderId: null,
          createdAt: now,
          updatedAt: now
        });
      }
      rawCol.folders.forEach((f, idx) => {
        if (f?.parentFolderId && folderIdMap.has(f.parentFolderId) && folders[idx]) {
          folders[idx].parentFolderId = folderIdMap.get(f.parentFolderId) ?? null;
        }
      });
    }
    const requests = [];
    if (Array.isArray(rawCol.requests)) {
      for (const r of rawCol.requests) {
        if (!r || typeof r !== "object") continue;
        const method = normalizeMethod(r.method, warnings);
        requests.push(
          createBlankRequest({
            name: typeof r.name === "string" && r.name.trim() ? r.name : "Imported Request",
            method,
            url: typeof r.url === "string" ? r.url : "",
            description: typeof r.description === "string" ? r.description : "",
            params: Array.isArray(r.params) ? r.params.map(
              (p) => createEmptyKeyValueRow({
                key: String(p.key ?? ""),
                value: String(p.value ?? ""),
                description: String(p.description ?? ""),
                enabled: p.enabled !== false
              })
            ) : [],
            headers: Array.isArray(r.headers) ? r.headers.map(
              (h) => createEmptyKeyValueRow({
                key: String(h.key ?? ""),
                value: String(h.value ?? ""),
                description: String(h.description ?? ""),
                enabled: h.enabled !== false
              })
            ) : [],
            auth: r.auth ?? createDefaultAuth(),
            body: r.body ? {
              ...r.body,
              formData: Array.isArray(r.body.formData) ? r.body.formData.map(
                (row) => createEmptyFormDataRow({
                  key: String(row.key ?? ""),
                  value: String(row.value ?? ""),
                  type: row.type === "file" ? "file" : "text",
                  description: String(row.description ?? ""),
                  enabled: row.enabled !== false,
                  fileName: row.fileName
                })
              ) : [],
              urlEncoded: Array.isArray(r.body.urlEncoded) ? r.body.urlEncoded.map(
                (row) => createEmptyKeyValueRow({
                  key: String(row.key ?? ""),
                  value: String(row.value ?? ""),
                  description: String(row.description ?? ""),
                  enabled: row.enabled !== false
                })
              ) : []
            } : createBlankRequest().body,
            collectionId: newColId,
            folderId: r.folderId ? folderIdMap.get(r.folderId) ?? null : null,
            createdAt: now,
            updatedAt: now
          })
        );
      }
    }
    collections.push({
      id: newColId,
      name: rawCol.name,
      description: typeof rawCol.description === "string" ? rawCol.description : "",
      folders,
      requests,
      createdAt: now,
      updatedAt: now
    });
  }
  return { collections, warnings, format: "forticise-v1" };
}
function parsePostmanAuth(auth, warnings) {
  const base = createDefaultAuth();
  if (!auth || !auth.type || auth.type === "noauth") return base;
  const findVal = (arr, key) => {
    const match = arr?.find((item) => item.key === key);
    return match ? String(match.value ?? "") : "";
  };
  if (auth.type === "bearer") {
    base.type = "bearer";
    base.bearer = { token: findVal(auth.bearer, "token") };
  } else if (auth.type === "basic") {
    base.type = "basic";
    base.basic = {
      username: findVal(auth.basic, "username"),
      password: findVal(auth.basic, "password")
    };
  } else if (auth.type === "apikey") {
    const location = findVal(auth.apikey, "in") === "query" ? "query" : "header";
    base.type = "api-key";
    base.apiKey = {
      key: findVal(auth.apikey, "key") || "X-API-Key",
      value: findVal(auth.apikey, "value"),
      in: location
    };
  } else if (auth.type === "oauth2") {
    base.type = "oauth2";
    base.oauth2 = {
      ...base.oauth2,
      token: findVal(auth.oauth2, "accessToken"),
      headerPrefix: findVal(auth.oauth2, "headerPrefix") || "Bearer"
    };
    warnings.push("OAuth 2.0 configuration was imported in manual token mode. Automated OAuth grant flows are not executed.");
  } else {
    warnings.push(`Authentication type "${auth.type}" is not supported and defaulted to No Auth.`);
  }
  return base;
}
function parsePostmanCollection(col) {
  const warnings = [];
  const schema = col.info?.schema || "";
  if (schema && !schema.includes("v2.1") && !schema.includes("v2.0")) {
    warnings.push(`Postman schema "${schema}" may have partial compatibility with v2.1 import.`);
  }
  if (Array.isArray(col.event) && col.event.length > 0) {
    warnings.push("Collection-level pre-request/test scripts are not executed and were skipped.");
  }
  const now = Date.now();
  const collectionId = createId("col");
  const folders = [];
  const requests = [];
  const collectionAuth = parsePostmanAuth(col.auth, warnings);
  const walkItems = (items, parentFolderId) => {
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      if (Array.isArray(item.event) && item.event.length > 0) {
        warnings.push(`Scripts in "${item.name || "item"}" were skipped because script execution is disabled.`);
      }
      if (Array.isArray(item.item)) {
        const folderId = createId("fld");
        folders.push({
          id: folderId,
          name: item.name || "Untitled Folder",
          description: typeof item.description === "string" ? item.description : "",
          parentFolderId,
          createdAt: now,
          updatedAt: now
        });
        walkItems(item.item, folderId);
        continue;
      }
      if (item.request) {
        const pmReq = item.request;
        const method = normalizeMethod(pmReq.method, warnings);
        const url = typeof pmReq.url === "string" ? pmReq.url : typeof pmReq.url?.raw === "string" ? pmReq.url.raw : "";
        const params = typeof pmReq.url === "object" && Array.isArray(pmReq.url?.query) ? pmReq.url.query.map(
          (q) => createEmptyKeyValueRow({
            key: String(q.key ?? ""),
            value: String(q.value ?? ""),
            description: String(q.description ?? ""),
            enabled: !q.disabled
          })
        ) : [];
        const headers = Array.isArray(pmReq.header) ? pmReq.header.map(
          (h) => createEmptyKeyValueRow({
            key: String(h.key ?? ""),
            value: String(h.value ?? ""),
            description: String(h.description ?? ""),
            enabled: !h.disabled
          })
        ) : [];
        const body = createBlankRequest().body;
        if (pmReq.body) {
          const mode = pmReq.body.mode;
          if (mode === "raw") {
            const lang = pmReq.body.options?.raw?.language;
            if (lang === "json" || !lang && isProbablyJson(pmReq.body.raw || "")) {
              body.mode = "json";
              body.json = pmReq.body.raw || "";
            } else {
              body.mode = "raw";
              body.raw = pmReq.body.raw || "";
              body.rawContentType = lang === "xml" ? "application/xml" : lang === "html" ? "text/html" : lang === "javascript" ? "application/javascript" : "text/plain";
            }
          } else if (mode === "urlencoded" && Array.isArray(pmReq.body.urlencoded)) {
            body.mode = "urlencoded";
            body.urlEncoded = pmReq.body.urlencoded.map(
              (u) => createEmptyKeyValueRow({
                key: String(u.key ?? ""),
                value: String(u.value ?? ""),
                description: String(u.description ?? ""),
                enabled: !u.disabled
              })
            );
          } else if (mode === "formdata" && Array.isArray(pmReq.body.formdata)) {
            body.mode = "form-data";
            body.formData = pmReq.body.formdata.map((f) => {
              const isFile = f.type === "file";
              if (isFile) {
                warnings.push(
                  `File attachment field "${f.key || "file"}" in "${item.name || "request"}" must be re-selected locally.`
                );
              }
              return createEmptyFormDataRow({
                key: String(f.key ?? ""),
                value: isFile ? "" : String(f.value ?? ""),
                type: isFile ? "file" : "text",
                description: String(f.description ?? ""),
                enabled: !f.disabled,
                fileName: isFile ? Array.isArray(f.src) ? f.src[0] : f.src : void 0
              });
            });
          } else if (mode && mode !== "none") {
            warnings.push(
              `Body mode "${mode}" in "${item.name || "request"}" is not supported and defaulted to None.`
            );
          }
        }
        const auth = pmReq.auth ? parsePostmanAuth(pmReq.auth, warnings) : { ...collectionAuth };
        requests.push(
          createBlankRequest({
            name: item.name || "Imported Request",
            method,
            url,
            description: typeof pmReq.description === "string" ? pmReq.description : typeof item.description === "string" ? item.description : "",
            params,
            headers,
            auth,
            body,
            collectionId,
            folderId: parentFolderId,
            createdAt: now,
            updatedAt: now
          })
        );
      }
    }
  };
  walkItems(col.item || [], null);
  return {
    collections: [
      {
        id: collectionId,
        name: col.info?.name || "Imported Postman Collection",
        description: typeof col.info?.description === "string" ? col.info.description : "",
        folders,
        requests,
        createdAt: now,
        updatedAt: now
      }
    ],
    warnings: Array.from(new Set(warnings)),
    format: "postman-v2.1"
  };
}
function normalizeMethod(raw, warnings) {
  const upper = (raw || "GET").toUpperCase();
  if (HTTP_METHODS.includes(upper)) {
    return upper;
  }
  warnings.push(`Unsupported HTTP method "${raw}" defaulted to GET.`);
  return "GET";
}
function isProbablyJson(str) {
  const t = str.trim();
  if (!t) return false;
  if (!(t.startsWith("{") || t.startsWith("["))) return false;
  try {
    JSON.parse(t);
    return true;
  } catch {
    return false;
  }
}

// src/features/code-generator/generator.ts
function buildSnippetContext(request, environment, resolveEnv2 = true) {
  const vars = buildVariableMap(environment);
  const sub = (val) => resolveEnv2 ? resolveVariables(val, vars).resolved : val;
  const rawUrl = sub(request.url.trim());
  const params = request.params.filter((p) => p.enabled && p.key.trim() !== "").map((p) => ({
    ...p,
    key: sub(p.key),
    value: sub(p.value)
  }));
  let url = buildUrlFromParts(rawUrl, params);
  const authArtifacts = buildAuthArtifacts({
    type: request.auth.type,
    apiKey: request.auth.apiKey ? {
      key: sub(request.auth.apiKey.key),
      value: sub(request.auth.apiKey.value),
      in: request.auth.apiKey.in
    } : void 0,
    bearer: request.auth.bearer ? { token: sub(request.auth.bearer.token) } : void 0,
    basic: request.auth.basic ? {
      username: sub(request.auth.basic.username),
      password: sub(request.auth.basic.password)
    } : void 0,
    oauth2: request.auth.oauth2 ? {
      ...request.auth.oauth2,
      token: sub(request.auth.oauth2.token),
      headerPrefix: sub(request.auth.oauth2.headerPrefix || "Bearer")
    } : void 0
  });
  if (authArtifacts.queryParams.length > 0) {
    try {
      url = appendQueryParams(url, authArtifacts.queryParams);
    } catch {
      const qs = authArtifacts.queryParams.map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`).join("&");
      url = url.includes("?") ? `${url}&${qs}` : `${url}?${qs}`;
    }
  }
  const headers = {};
  for (const h of request.headers) {
    if (!h.enabled || !h.key.trim()) continue;
    headers[sub(h.key).trim()] = sub(h.value);
  }
  for (const [key, value] of Object.entries(authArtifacts.headers)) {
    if (!hasHeader(headers, key)) {
      headers[key] = value;
    }
  }
  const canSendBody = !METHODS_WITHOUT_BODY.has(request.method);
  const bodyMode = canSendBody ? request.body.mode : "none";
  if (bodyMode === "json" && request.body.json.trim() && !hasHeader(headers, "Content-Type")) {
    headers["Content-Type"] = "application/json";
  }
  if (bodyMode === "raw" && request.body.raw && !hasHeader(headers, "Content-Type")) {
    headers["Content-Type"] = request.body.rawContentType || "text/plain";
  }
  if (bodyMode === "urlencoded" && !hasHeader(headers, "Content-Type")) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
  }
  return {
    method: request.method,
    url: url || "https://api.example.com",
    headers,
    bodyMode,
    jsonBody: sub(request.body.json),
    rawBody: sub(request.body.raw),
    urlEncoded: request.body.urlEncoded.filter((r) => r.enabled && r.key.trim() !== "").map((r) => ({ key: sub(r.key), value: sub(r.value) })),
    formData: request.body.formData.filter((r) => r.enabled && r.key.trim() !== "").map((r) => ({
      key: sub(r.key),
      value: sub(r.value),
      type: r.type,
      fileName: r.fileName || r.file?.name
    }))
  };
}
function escapeShellSingle(str) {
  return `'${str.replace(/'/g, `'\\''`)}'`;
}
function escapePythonString(str) {
  return JSON.stringify(str);
}
function generateCodeSnippet(request, language, environment, resolveEnv2 = true) {
  const ctx = buildSnippetContext(request, environment, resolveEnv2);
  switch (language) {
    case "curl":
      return generateCurl(ctx);
    case "javascript-fetch":
      return generateJsFetch(ctx, false);
    case "nodejs-fetch":
      return generateJsFetch(ctx, true);
    case "python-requests":
      return generatePythonRequests(ctx);
    default:
      return generateCurl(ctx);
  }
}
function generateCurl(ctx) {
  const lines = [`curl -X ${ctx.method} ${escapeShellSingle(ctx.url)}`];
  for (const [k, v] of Object.entries(ctx.headers)) {
    lines.push(`  -H ${escapeShellSingle(`${k}: ${v}`)}`);
  }
  if (ctx.bodyMode === "json" && ctx.jsonBody.trim()) {
    lines.push(`  --data-raw ${escapeShellSingle(ctx.jsonBody)}`);
  } else if (ctx.bodyMode === "raw" && ctx.rawBody) {
    lines.push(`  --data-raw ${escapeShellSingle(ctx.rawBody)}`);
  } else if (ctx.bodyMode === "urlencoded" && ctx.urlEncoded.length > 0) {
    for (const pair of ctx.urlEncoded) {
      lines.push(`  --data-urlencode ${escapeShellSingle(`${pair.key}=${pair.value}`)}`);
    }
  } else if (ctx.bodyMode === "form-data" && ctx.formData.length > 0) {
    for (const pair of ctx.formData) {
      if (pair.type === "file") {
        lines.push(`  -F ${escapeShellSingle(`${pair.key}=@${pair.fileName || "path/to/file"}`)}`);
      } else {
        lines.push(`  -F ${escapeShellSingle(`${pair.key}=${pair.value}`)}`);
      }
    }
  }
  return lines.join(" \\\n");
}
function generateJsFetch(ctx, isNode) {
  const lines = [];
  if (isNode) {
    lines.push("// Requires Node.js 18+ (built-in global fetch)");
    lines.push("");
  }
  if (ctx.bodyMode === "form-data" && ctx.formData.length > 0) {
    lines.push("const formData = new FormData();");
    for (const pair of ctx.formData) {
      if (pair.type === "file") {
        lines.push(
          `// Attach file for ${JSON.stringify(pair.key)}: ${pair.fileName || "path/to/file"}`
        );
        lines.push(`formData.append(${JSON.stringify(pair.key)}, fileInput);`);
      } else {
        lines.push(`formData.append(${JSON.stringify(pair.key)}, ${JSON.stringify(pair.value)});`);
      }
    }
    lines.push("");
  }
  if (ctx.bodyMode === "urlencoded" && ctx.urlEncoded.length > 0) {
    lines.push("const params = new URLSearchParams();");
    for (const pair of ctx.urlEncoded) {
      lines.push(`params.append(${JSON.stringify(pair.key)}, ${JSON.stringify(pair.value)});`);
    }
    lines.push("");
  }
  const headerEntries = Object.entries(ctx.headers);
  const optionsLines = [`  method: ${JSON.stringify(ctx.method)},`];
  if (headerEntries.length > 0) {
    optionsLines.push("  headers: {");
    for (const [k, v] of headerEntries) {
      optionsLines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    }
    optionsLines.push("  },");
  }
  if (ctx.bodyMode === "json" && ctx.jsonBody.trim()) {
    try {
      const parsed = JSON.parse(ctx.jsonBody);
      const formatted = JSON.stringify(parsed, null, 2).split("\n").map((line, i) => i === 0 ? line : `  ${line}`).join("\n");
      optionsLines.push(`  body: JSON.stringify(${formatted}),`);
    } catch {
      optionsLines.push(`  body: ${JSON.stringify(ctx.jsonBody)},`);
    }
  } else if (ctx.bodyMode === "raw" && ctx.rawBody) {
    optionsLines.push(`  body: ${JSON.stringify(ctx.rawBody)},`);
  } else if (ctx.bodyMode === "urlencoded" && ctx.urlEncoded.length > 0) {
    optionsLines.push("  body: params,");
  } else if (ctx.bodyMode === "form-data" && ctx.formData.length > 0) {
    optionsLines.push("  body: formData,");
  }
  lines.push(`const response = await fetch(${JSON.stringify(ctx.url)}, {`);
  lines.push(...optionsLines);
  lines.push("});");
  lines.push("");
  lines.push("const data = await response.text();");
  lines.push("console.log(response.status, data);");
  return lines.join("\n");
}
function generatePythonRequests(ctx) {
  const lines = ["import requests", ""];
  lines.push(`url = ${escapePythonString(ctx.url)}`);
  const headerEntries = Object.entries(ctx.headers);
  if (headerEntries.length > 0) {
    lines.push("headers = {");
    for (const [k, v] of headerEntries) {
      lines.push(`    ${escapePythonString(k)}: ${escapePythonString(v)},`);
    }
    lines.push("}");
  }
  const args = [`${escapePythonString(ctx.method)}`, "url"];
  if (headerEntries.length > 0) args.push("headers=headers");
  if (ctx.bodyMode === "json" && ctx.jsonBody.trim()) {
    try {
      const parsed = JSON.parse(ctx.jsonBody);
      lines.push(`payload = ${JSON.stringify(parsed, null, 4).replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False").replace(/\bnull\b/g, "None")}`);
      args.push("json=payload");
    } catch {
      lines.push(`payload = ${escapePythonString(ctx.jsonBody)}`);
      args.push("data=payload");
    }
  } else if (ctx.bodyMode === "raw" && ctx.rawBody) {
    lines.push(`payload = ${escapePythonString(ctx.rawBody)}`);
    args.push("data=payload");
  } else if (ctx.bodyMode === "urlencoded" && ctx.urlEncoded.length > 0) {
    lines.push("payload = {");
    for (const pair of ctx.urlEncoded) {
      lines.push(`    ${escapePythonString(pair.key)}: ${escapePythonString(pair.value)},`);
    }
    lines.push("}");
    args.push("data=payload");
  } else if (ctx.bodyMode === "form-data" && ctx.formData.length > 0) {
    const textFields = ctx.formData.filter((f) => f.type !== "file");
    const fileFields = ctx.formData.filter((f) => f.type === "file");
    if (textFields.length > 0) {
      lines.push("data = {");
      for (const f of textFields) {
        lines.push(`    ${escapePythonString(f.key)}: ${escapePythonString(f.value)},`);
      }
      lines.push("}");
      args.push("data=data");
    }
    if (fileFields.length > 0) {
      lines.push("files = {");
      for (const f of fileFields) {
        lines.push(
          `    ${escapePythonString(f.key)}: open(${escapePythonString(f.fileName || "path/to/file")}, "rb"),`
        );
      }
      lines.push("}");
      args.push("files=files");
    }
  }
  lines.push("");
  lines.push(`response = requests.request(${args.join(", ")})`);
  lines.push("print(response.status_code)");
  lines.push("print(response.text)");
  return lines.join("\n");
}

// src/cli/index.ts
var useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR && process.env.TERM !== "dumb";
var c = {
  green: (s) => useColor ? `\x1B[32m${s}\x1B[0m` : s,
  red: (s) => useColor ? `\x1B[31m${s}\x1B[0m` : s,
  yellow: (s) => useColor ? `\x1B[33m${s}\x1B[0m` : s,
  cyan: (s) => useColor ? `\x1B[36m${s}\x1B[0m` : s,
  dim: (s) => useColor ? `\x1B[2m${s}\x1B[0m` : s,
  bold: (s) => useColor ? `\x1B[1m${s}\x1B[0m` : s
};
function readTextFile(filePath2) {
  const resolved = path2.resolve(process.cwd(), filePath2);
  if (!fs2.existsSync(resolved)) {
    throw new Error(`File not found: ${filePath2}`);
  }
  return fs2.readFileSync(resolved, "utf8");
}
function resolveEnv(envName, envFile, envVars) {
  let baseVars = [];
  if (envName) {
    const found = cliStore.findEnvironment(envName);
    if (!found) throw new Error(`Environment not found: "${envName}". Run "forticise env list".`);
    baseVars = found.variables.filter((v) => v.enabled).map((v) => ({ key: v.key, value: v.value }));
  } else {
    const active = cliStore.getActiveEnvironment();
    if (active) {
      baseVars = active.variables.filter((v) => v.enabled).map((v) => ({ key: v.key, value: v.value }));
    }
  }
  if (envFile) {
    const fileVars = parseEnvFileContent(readTextFile(envFile));
    baseVars = [...baseVars, ...fileVars];
  }
  return buildEnvironment(baseVars, envVars);
}
function loadTargetCollections(target) {
  const resolvedPath = path2.resolve(process.cwd(), target);
  if (fs2.existsSync(resolvedPath) && fs2.statSync(resolvedPath).isFile()) {
    const res = importCollectionsFromJson(fs2.readFileSync(resolvedPath, "utf8"));
    return { collections: res.collections, warnings: res.warnings };
  }
  const saved = cliStore.findCollection(target);
  if (saved) {
    return { collections: [saved], warnings: [] };
  }
  throw new Error(
    `Could not find collection file or saved collection "${target}".`
  );
}
function buildFormEntries(formFields) {
  return formFields.map((field) => {
    if (field.value.startsWith("@")) {
      const filePath2 = path2.resolve(process.cwd(), field.value.slice(1));
      if (!fs2.existsSync(filePath2)) {
        throw new Error(`Form file not found: ${field.value.slice(1)}`);
      }
      const buffer = fs2.readFileSync(filePath2);
      const name = path2.basename(filePath2);
      const file = new File([buffer], name);
      return { key: field.key, value: "", type: "file", file, fileName: name };
    }
    return { key: field.key, value: field.value, type: "text" };
  });
}
function saveRequestIntoStore(collectionNameOrId, folderName, request) {
  const all = cliStore.loadCollections();
  const now = Date.now();
  const lower = collectionNameOrId.toLowerCase();
  let col = all.find((x) => x.id === collectionNameOrId) ?? all.find((x) => x.name.toLowerCase() === lower);
  if (!col) {
    col = {
      id: createId("col"),
      name: collectionNameOrId.trim(),
      description: "",
      folders: [],
      requests: [],
      createdAt: now,
      updatedAt: now
    };
    all.push(col);
  }
  let folderId = null;
  if (folderName && folderName.trim()) {
    const fLower = folderName.trim().toLowerCase();
    let folder = col.folders.find((f) => f.name.toLowerCase() === fLower);
    if (!folder) {
      folder = {
        id: createId("fld"),
        name: folderName.trim(),
        parentFolderId: null,
        createdAt: now,
        updatedAt: now
      };
      col.folders.push(folder);
    }
    folderId = folder.id;
  }
  const savedReq = {
    ...request,
    collectionId: col.id,
    folderId,
    updatedAt: now
  };
  const existingIdx = col.requests.findIndex(
    (r) => r.name.toLowerCase() === savedReq.name.toLowerCase() && r.folderId === folderId
  );
  if (existingIdx >= 0) {
    savedReq.id = col.requests[existingIdx].id;
    col.requests[existingIdx] = savedReq;
  } else {
    col.requests.push(savedReq);
  }
  col.updatedAt = now;
  cliStore.saveCollections(all);
  return col;
}
function findSavedRequest(target, collectionFilter) {
  const all = collectionFilter ? (() => {
    const col = cliStore.findCollection(collectionFilter);
    if (!col) throw new Error(`Collection not found: "${collectionFilter}".`);
    return [col];
  })() : cliStore.loadCollections();
  const lower = target.toLowerCase();
  for (const col of all) {
    const exact = col.requests.find((r) => r.id === target) ?? col.requests.find((r) => r.name.toLowerCase() === lower);
    if (exact) return { collection: col, request: exact };
  }
  for (const col of all) {
    const partial = col.requests.find((r) => r.name.toLowerCase().includes(lower));
    if (partial) return { collection: col, request: partial };
  }
  throw new Error(`Saved request not found: "${target}".`);
}
function colorStatus(status) {
  const text = String(status);
  if (status >= 200 && status < 300) return c.green(text);
  if (status >= 300 && status < 400) return c.cyan(text);
  if (status >= 400 && status < 500) return c.yellow(text);
  return c.red(text);
}
async function runSingleRequest(request, env, opts) {
  const config = cliStore.loadConfig();
  const timeoutMs = opts.timeoutMs ?? config.defaultTimeoutMs;
  const res = await executeHttpRequest({
    request,
    environment: env,
    timeoutMs,
    allowRestrictedHeaders: true
  });
  if (opts.recordHistory !== false) {
    cliStore.recordHistory(
      request,
      res.requestSnapshot.url || request.url,
      res.status,
      res.statusText,
      res.durationMs,
      res.sizeBytes,
      res.error?.kind
    );
  }
  if (opts.outputFile && !res.error) {
    const targetPath = path2.resolve(process.cwd(), opts.outputFile);
    if (res.responseKind === "binary" && res.bodyBlob) {
      const buf = Buffer.from(await res.bodyBlob.arrayBuffer());
      fs2.writeFileSync(targetPath, buf);
    } else {
      fs2.writeFileSync(targetPath, res.bodyText, "utf8");
    }
    if (!opts.jsonOutput) {
      process.stderr.write(`Saved response (${formatBytes(res.sizeBytes)}) to ${opts.outputFile}
`);
    }
  }
  if (opts.jsonOutput) {
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: res.ok,
          status: res.status,
          statusText: res.statusText,
          durationMs: res.durationMs,
          sizeBytes: res.sizeBytes,
          contentType: res.contentType,
          headers: res.headers,
          body: res.parsedJson !== void 0 ? res.parsedJson : res.bodyText,
          error: res.error
        },
        null,
        2
      )}
`
    );
  } else if (res.error) {
    process.stderr.write(`${c.red(`Error: ${res.error.title}`)}
${res.error.message}
`);
    if (res.error.details?.length) {
      for (const d of res.error.details) {
        process.stderr.write(`  - ${d}
`);
      }
    }
    return 1;
  } else {
    if (opts.verbose) {
      process.stderr.write(c.dim(`> ${res.requestSnapshot.method} ${res.requestSnapshot.url}
`));
      for (const h of res.requestSnapshot.headers) {
        process.stderr.write(c.dim(`> ${h.key}: ${h.value}
`));
      }
      process.stderr.write(
        `< ${colorStatus(res.status)} ${res.statusText} (${formatDuration(res.durationMs)}, ${formatBytes(res.sizeBytes)})
`
      );
      for (const h of res.headers) {
        process.stderr.write(c.dim(`< ${h.key}: ${h.value}
`));
      }
      process.stderr.write("\n");
    } else {
      process.stderr.write(
        `${colorStatus(res.status)} ${res.statusText} \xB7 ${formatDuration(res.durationMs)} \xB7 ${formatBytes(res.sizeBytes)}
`
      );
    }
    if (!opts.outputFile) {
      if (res.responseKind === "json" && res.parsedJson !== void 0) {
        const out = config.prettyPrintJson ? JSON.stringify(res.parsedJson, null, 2) : JSON.stringify(res.parsedJson);
        process.stdout.write(`${out}
`);
      } else if (res.bodyText) {
        process.stdout.write(`${res.bodyText}
`);
      }
    }
  }
  if (res.error) return 1;
  if (opts.failOnHttpError && !res.ok) return 1;
  return 0;
}
async function runCollection(target, opts) {
  const config = cliStore.loadConfig();
  const timeoutMs = opts.timeoutMs ?? config.defaultTimeoutMs;
  const { collections } = loadTargetCollections(target);
  const env = resolveEnv(opts.envName, opts.envFile, opts.envVars);
  const reqNeedle = opts.requestFilter?.toLowerCase();
  const folderNeedle = opts.folderFilter?.toLowerCase();
  const targets = collections.flatMap(
    (col) => col.requests.filter((r) => {
      if (reqNeedle && !r.name.toLowerCase().includes(reqNeedle)) return false;
      if (folderNeedle) {
        const folderName = col.folders.find((f) => f.id === r.folderId)?.name ?? "";
        if (!folderName.toLowerCase().includes(folderNeedle)) return false;
      }
      return true;
    }).map((req) => ({
      collectionName: col.name,
      folderName: col.folders.find((f) => f.id === req.folderId)?.name ?? null,
      request: req
    }))
  );
  if (targets.length === 0) {
    process.stderr.write("No matching requests found.\n");
    return 1;
  }
  const results = [];
  let passed = 0;
  let failed = 0;
  for (const item of targets) {
    const res = await executeHttpRequest({
      request: item.request,
      environment: env,
      timeoutMs,
      allowRestrictedHeaders: true
    });
    cliStore.recordHistory(
      item.request,
      res.requestSnapshot.url || item.request.url,
      res.status,
      res.statusText,
      res.durationMs,
      res.sizeBytes,
      res.error?.kind
    );
    const ok = !res.error && (!opts.failOnHttpError || res.ok);
    if (ok) passed += 1;
    else failed += 1;
    results.push({
      collection: item.collectionName,
      folder: item.folderName,
      name: item.request.name,
      method: item.request.method,
      url: res.requestSnapshot.url,
      status: res.status,
      statusText: res.statusText,
      ok,
      durationMs: res.durationMs,
      sizeBytes: res.sizeBytes,
      error: res.error?.message
    });
    if (!opts.jsonOutput) {
      const badge = ok ? c.green("[PASS]") : c.red("[FAIL]");
      const st = res.error ? c.red("ERR ") : colorStatus(res.status).padEnd(useColor ? 13 : 4);
      process.stdout.write(
        `${badge} ${item.request.method.padEnd(7)} ${st} ${item.request.name} ${c.dim(
          `(${formatDuration(res.durationMs)})`
        )}
`
      );
      if (res.error) {
        process.stderr.write(`       ${res.error.title}: ${res.error.message}
`);
      } else if (opts.verbose && res.bodyText) {
        const preview = res.bodyText.slice(0, 240).replace(/\s+/g, " ");
        process.stdout.write(c.dim(`       ${preview}${res.bodyText.length > 240 ? "..." : ""}
`));
      }
    }
    if (!ok && opts.bail) break;
  }
  if (opts.jsonOutput) {
    process.stdout.write(`${JSON.stringify({ total: results.length, passed, failed, results }, null, 2)}
`);
  } else {
    process.stdout.write(
      `
Summary: ${c.green(`${passed} passed`)}, ${failed > 0 ? c.red(`${failed} failed`) : `${failed} failed`} (${results.length} total)
`
    );
  }
  return failed > 0 ? 1 : 0;
}
function makeRequestFromOpts(opts) {
  let bodyText;
  if (opts.data !== void 0) {
    bodyText = opts.data.startsWith("@") ? readTextFile(opts.data.slice(1)) : opts.data;
  }
  const formFiles = opts.formFields.length > 0 ? buildFormEntries(opts.formFields) : void 0;
  return buildRequestFromCli(opts, bodyText, formFiles);
}
async function executeCliArgv(argv) {
  const cmd = parseCliArgs(argv);
  if (cmd.type === "help") {
    process.stdout.write(CLI_HELP_TEXT);
    return 0;
  }
  if (cmd.type === "version") {
    process.stdout.write(`forticise-api-tester ${CLI_VERSION}
`);
    return 0;
  }
  if (cmd.type === "shell") {
    return startRepl(executeCliArgv);
  }
  if (cmd.type === "request") {
    const request = makeRequestFromOpts(cmd);
    if (cmd.saveToCollection) {
      const col = saveRequestIntoStore(cmd.saveToCollection, cmd.saveFolder, request);
      if (!cmd.jsonOutput) {
        process.stderr.write(`Saved "${request.name}" to collection "${col.name}"
`);
      }
    }
    const env = resolveEnv(cmd.envName, cmd.envFile, cmd.envVars);
    if (cmd.printCode) {
      process.stdout.write(`${generateCodeSnippet(request, cmd.printCode, env, true)}
`);
      return 0;
    }
    return runSingleRequest(request, env, cmd);
  }
  if (cmd.type === "list") {
    const { collections, warnings } = loadTargetCollections(cmd.target);
    if (cmd.jsonOutput) {
      process.stdout.write(
        `${JSON.stringify(
          collections.map((col) => ({
            id: col.id,
            name: col.name,
            folders: col.folders.map((f) => f.name),
            requests: col.requests.map((r) => ({
              id: r.id,
              name: r.name,
              method: r.method,
              url: r.url,
              folder: col.folders.find((f) => f.id === r.folderId)?.name ?? null
            }))
          })),
          null,
          2
        )}
`
      );
      return 0;
    }
    for (const col of collections) {
      process.stdout.write(`${c.bold(col.name)} (${col.requests.length} requests)
`);
      for (const req of col.requests) {
        const folderName = col.folders.find((f) => f.id === req.folderId)?.name;
        const prefix = folderName ? `[${folderName}] ` : "";
        process.stdout.write(`  ${c.cyan(req.method.padEnd(7))} ${prefix}${req.name}  ${c.dim(req.url)}
`);
      }
    }
    for (const w of warnings) process.stderr.write(c.yellow(`Warning: ${w}
`));
    return 0;
  }
  if (cmd.type === "snippet") {
    const { collections } = loadTargetCollections(cmd.target);
    const env = resolveEnv(cmd.envName, cmd.envFile, cmd.envVars);
    const needle = cmd.requestFilter?.toLowerCase();
    const matches = collections.flatMap(
      (col) => col.requests.filter((r) => !needle || r.name.toLowerCase().includes(needle))
    );
    if (matches.length === 0) {
      process.stderr.write("No matching requests found.\n");
      return 1;
    }
    matches.forEach((req, idx) => {
      if (matches.length > 1) process.stdout.write(`# ${req.name}
`);
      process.stdout.write(`${generateCodeSnippet(req, cmd.language, env, true)}
`);
      if (idx < matches.length - 1) process.stdout.write("\n");
    });
    return 0;
  }
  if (cmd.type === "run") {
    return runCollection(cmd.target, cmd);
  }
  if (cmd.type === "col") {
    const { sub } = cmd;
    if (sub.action === "list") {
      const cols = cliStore.loadCollections();
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify(cols, null, 2)}
`);
      } else if (cols.length === 0) {
        process.stdout.write(`No saved collections in ${cliStore.getHome()}.
`);
      } else {
        for (const col of cols) {
          process.stdout.write(
            `${c.bold(col.name)}  ${c.dim(`${col.folders.length} folders \xB7 ${col.requests.length} requests \xB7 ${col.id}`)}
`
          );
        }
      }
      return 0;
    }
    if (sub.action === "create") {
      const all = cliStore.loadCollections();
      const now = Date.now();
      const col = {
        id: createId("col"),
        name: sub.name,
        description: sub.description ?? "",
        folders: [],
        requests: [],
        createdAt: now,
        updatedAt: now
      };
      all.push(col);
      cliStore.saveCollections(all);
      process.stdout.write(`Created collection "${col.name}" (${col.id})
`);
      return 0;
    }
    if (sub.action === "delete") {
      const found = cliStore.findCollection(sub.target);
      if (!found) throw new Error(`Collection not found: "${sub.target}".`);
      cliStore.saveCollections(cliStore.loadCollections().filter((x) => x.id !== found.id));
      process.stdout.write(`Deleted collection "${found.name}"
`);
      return 0;
    }
    if (sub.action === "show") {
      const col = cliStore.findCollection(sub.target);
      if (!col) throw new Error(`Collection not found: "${sub.target}".`);
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify(col, null, 2)}
`);
      } else {
        process.stdout.write(`${c.bold(col.name)} (${col.requests.length} requests)
`);
        for (const r of col.requests) {
          const fname = col.folders.find((f) => f.id === r.folderId)?.name;
          process.stdout.write(
            `  ${c.cyan(r.method.padEnd(7))} ${fname ? `[${fname}] ` : ""}${r.name}  ${c.dim(r.url)}
`
          );
        }
      }
      return 0;
    }
    if (sub.action === "folder") {
      const all = cliStore.loadCollections();
      const found = cliStore.findCollection(sub.collection);
      if (!found) throw new Error(`Collection not found: "${sub.collection}".`);
      const target = all.find((x) => x.id === found.id);
      const now = Date.now();
      target.folders.push({
        id: createId("fld"),
        name: sub.folderName,
        parentFolderId: null,
        createdAt: now,
        updatedAt: now
      });
      target.updatedAt = now;
      cliStore.saveCollections(all);
      process.stdout.write(`Added folder "${sub.folderName}" to "${target.name}"
`);
      return 0;
    }
    if (sub.action === "run") {
      return runCollection(sub.target, sub);
    }
  }
  if (cmd.type === "req") {
    const { sub } = cmd;
    if (sub.action === "list") {
      const cols = sub.collection ? (() => {
        const f = cliStore.findCollection(sub.collection);
        if (!f) throw new Error(`Collection not found: "${sub.collection}".`);
        return [f];
      })() : cliStore.loadCollections();
      if (sub.jsonOutput) {
        const list = cols.flatMap(
          (col) => col.requests.map((r) => ({ collection: col.name, ...r }))
        );
        process.stdout.write(`${JSON.stringify(list, null, 2)}
`);
        return 0;
      }
      let total = 0;
      for (const col of cols) {
        for (const r of col.requests) {
          total += 1;
          process.stdout.write(
            `${c.cyan(r.method.padEnd(7))} [${col.name}] ${r.name}  ${c.dim(r.url)}
`
          );
        }
      }
      if (total === 0) process.stdout.write("No saved requests.\n");
      return 0;
    }
    if (sub.action === "save") {
      const req = makeRequestFromOpts(sub);
      req.name = sub.name;
      const col = saveRequestIntoStore(sub.collection, sub.folder, req);
      process.stdout.write(`Saved request "${req.name}" in "${col.name}"
`);
      return 0;
    }
    if (sub.action === "run") {
      const { request } = findSavedRequest(sub.target, sub.collection);
      const env = resolveEnv(sub.envName, sub.envFile, sub.envVars);
      return runSingleRequest(request, env, sub);
    }
    if (sub.action === "delete") {
      const { collection, request } = findSavedRequest(sub.target, sub.collection);
      const all = cliStore.loadCollections();
      const targetCol = all.find((x) => x.id === collection.id);
      targetCol.requests = targetCol.requests.filter((r) => r.id !== request.id);
      targetCol.updatedAt = Date.now();
      cliStore.saveCollections(all);
      process.stdout.write(`Deleted request "${request.name}" from "${collection.name}"
`);
      return 0;
    }
    if (sub.action === "snippet") {
      const { request } = findSavedRequest(sub.target, sub.collection);
      const env = resolveEnv(sub.envName, sub.envFile, sub.envVars);
      process.stdout.write(`${generateCodeSnippet(request, sub.language, env, true)}
`);
      return 0;
    }
  }
  if (cmd.type === "env") {
    const { sub } = cmd;
    const config = cliStore.loadConfig();
    if (sub.action === "list") {
      const envs = cliStore.loadEnvironments();
      if (sub.jsonOutput) {
        process.stdout.write(
          `${JSON.stringify({ activeEnvironmentId: config.activeEnvironmentId, environments: envs }, null, 2)}
`
        );
      } else if (envs.length === 0) {
        process.stdout.write('No saved environments. Create one with "forticise env create Dev".\n');
      } else {
        for (const e of envs) {
          const activeMark = e.id === config.activeEnvironmentId ? c.green("* ") : "  ";
          process.stdout.write(
            `${activeMark}${c.bold(e.name)}  ${c.dim(`${e.variables.length} vars \xB7 ${e.id}`)}
`
          );
        }
      }
      return 0;
    }
    if (sub.action === "create") {
      const envs = cliStore.loadEnvironments();
      const now = Date.now();
      const env = {
        id: createId("env"),
        name: sub.name,
        variables: [],
        createdAt: now,
        updatedAt: now
      };
      envs.push(env);
      cliStore.saveEnvironments(envs);
      if (!config.activeEnvironmentId) {
        cliStore.saveConfig({ ...config, activeEnvironmentId: env.id });
      }
      process.stdout.write(`Created environment "${env.name}" (${env.id})
`);
      return 0;
    }
    if (sub.action === "delete") {
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      cliStore.saveEnvironments(cliStore.loadEnvironments().filter((e) => e.id !== found.id));
      if (config.activeEnvironmentId === found.id) {
        cliStore.saveConfig({ ...config, activeEnvironmentId: null });
      }
      process.stdout.write(`Deleted environment "${found.name}"
`);
      return 0;
    }
    if (sub.action === "use") {
      if (sub.target.toLowerCase() === "none") {
        cliStore.saveConfig({ ...config, activeEnvironmentId: null });
        process.stdout.write("Cleared active environment.\n");
        return 0;
      }
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      cliStore.saveConfig({ ...config, activeEnvironmentId: found.id });
      process.stdout.write(`Active environment set to "${found.name}"
`);
      return 0;
    }
    if (sub.action === "set") {
      const envs = cliStore.loadEnvironments();
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      const target = envs.find((e) => e.id === found.id);
      const existing = target.variables.find((v) => v.key === sub.key);
      if (existing) {
        existing.value = sub.value;
        existing.enabled = true;
        if (sub.secret) existing.secret = true;
      } else {
        target.variables.push({
          id: createId("var"),
          key: sub.key,
          value: sub.value,
          secret: sub.secret,
          enabled: true
        });
      }
      target.updatedAt = Date.now();
      cliStore.saveEnvironments(envs);
      process.stdout.write(`Set ${sub.key} in "${target.name}"${sub.secret ? " (secret)" : ""}
`);
      return 0;
    }
    if (sub.action === "unset") {
      const envs = cliStore.loadEnvironments();
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      const target = envs.find((e) => e.id === found.id);
      target.variables = target.variables.filter((v) => v.key !== sub.key);
      target.updatedAt = Date.now();
      cliStore.saveEnvironments(envs);
      process.stdout.write(`Removed ${sub.key} from "${target.name}"
`);
      return 0;
    }
    if (sub.action === "show") {
      const found = cliStore.findEnvironment(sub.target);
      if (!found) throw new Error(`Environment not found: "${sub.target}".`);
      const vars = found.variables.map((v) => ({
        key: v.key,
        value: v.secret && !sub.reveal ? "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" : v.value,
        secret: v.secret,
        enabled: v.enabled
      }));
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify({ ...found, variables: vars }, null, 2)}
`);
      } else {
        process.stdout.write(`${c.bold(found.name)}
`);
        for (const v of vars) {
          process.stdout.write(`  ${v.key}=${v.value}${v.secret ? c.dim(" (secret)") : ""}
`);
        }
      }
      return 0;
    }
  }
  if (cmd.type === "history") {
    const { sub } = cmd;
    if (sub.action === "list") {
      let entries = cliStore.loadHistory();
      if (sub.search) {
        const q = sub.search.toLowerCase();
        entries = entries.filter(
          (h) => h.url.toLowerCase().includes(q) || h.method.toLowerCase().includes(q) || (h.name || "").toLowerCase().includes(q)
        );
      }
      const slice = entries.slice(0, sub.limit);
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify(slice, null, 2)}
`);
      } else if (slice.length === 0) {
        process.stdout.write("No history entries.\n");
      } else {
        slice.forEach((h, i) => {
          const st = h.status ? colorStatus(h.status) : c.red("ERR");
          process.stdout.write(
            `${String(i + 1).padStart(3)}. ${c.cyan(h.method.padEnd(7))} ${st} ${h.url} ${c.dim(
              `(${h.durationMs !== void 0 ? formatDuration(h.durationMs) : "\u2014"})`
            )}
`
          );
        });
      }
      return 0;
    }
    if (sub.action === "rerun") {
      const entries = cliStore.loadHistory();
      const idx = /^\d+$/.test(sub.target) ? Number(sub.target) - 1 : -1;
      const entry = idx >= 0 ? entries[idx] : entries.find((h) => h.id === sub.target);
      if (!entry) throw new Error(`History entry not found: "${sub.target}".`);
      const req = {
        id: createId("req"),
        name: entry.name || `${entry.method} ${entry.url}`,
        method: entry.requestSnapshot.method,
        url: entry.requestSnapshot.url,
        params: entry.requestSnapshot.params,
        headers: entry.requestSnapshot.headers,
        auth: { type: "none" },
        body: {
          ...entry.requestSnapshot.body,
          formData: entry.requestSnapshot.body.formData.map((r) => ({ ...r, file: null }))
        },
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      return runSingleRequest(req, cliStore.getActiveEnvironment(), sub);
    }
    if (sub.action === "clear") {
      cliStore.clearHistory();
      process.stdout.write("History cleared.\n");
      return 0;
    }
  }
  if (cmd.type === "import") {
    const raw = readTextFile(cmd.file);
    const res = importCollectionsFromJson(raw);
    const existing = cliStore.loadCollections();
    cliStore.saveCollections([...res.collections, ...existing]);
    const totalReqs = res.collections.reduce((s, col) => s + col.requests.length, 0);
    process.stdout.write(
      `Imported ${res.collections.length} collection(s) (${totalReqs} requests) as ${res.format}.
`
    );
    for (const w of res.warnings) process.stderr.write(c.yellow(`Warning: ${w}
`));
    return 0;
  }
  if (cmd.type === "export") {
    const cols = cliStore.loadCollections();
    if (cols.length === 0) throw new Error("No saved collections to export.");
    let output;
    if (cmd.format === "postman") {
      const target = cmd.collection ? cliStore.findCollection(cmd.collection) : cols[0];
      if (!target) throw new Error(`Collection not found: "${cmd.collection}".`);
      output = exportPostmanV21Collection(target);
    } else {
      const targets = cmd.collection ? (() => {
        const found = cliStore.findCollection(cmd.collection);
        if (!found) throw new Error(`Collection not found: "${cmd.collection}".`);
        return [found];
      })() : cols;
      output = exportForticiseCollections(targets);
    }
    if (cmd.outputFile) {
      fs2.writeFileSync(path2.resolve(process.cwd(), cmd.outputFile), output, "utf8");
      process.stderr.write(`Exported to ${cmd.outputFile}
`);
    } else {
      process.stdout.write(`${output}
`);
    }
    return 0;
  }
  if (cmd.type === "config") {
    const { sub } = cmd;
    const cfg = cliStore.loadConfig();
    if (sub.action === "list") {
      if (sub.jsonOutput) {
        process.stdout.write(`${JSON.stringify({ home: cliStore.getHome(), ...cfg }, null, 2)}
`);
      } else {
        process.stdout.write(`home=${cliStore.getHome()}
`);
        for (const [k, v] of Object.entries(cfg)) {
          process.stdout.write(`${k}=${String(v)}
`);
        }
      }
      return 0;
    }
    if (sub.action === "get") {
      if (!(sub.key in cfg)) throw new Error(`Unknown config key "${sub.key}".`);
      process.stdout.write(`${String(cfg[sub.key])}
`);
      return 0;
    }
    if (sub.action === "set") {
      const key = sub.key;
      if (!(key in DEFAULT_CLI_CONFIG)) throw new Error(`Unknown config key "${sub.key}".`);
      const next = { ...cfg };
      if (key === "defaultMethod") {
        const m = sub.value.toUpperCase();
        if (!HTTP_METHODS.includes(m)) throw new Error(`Invalid method "${sub.value}".`);
        next.defaultMethod = m;
      } else if (key === "defaultTimeoutMs" || key === "maxHistoryEntries") {
        const n = Number(sub.value);
        if (!Number.isFinite(n) || n <= 0) throw new Error(`Invalid numeric value "${sub.value}".`);
        next[key] = Math.round(n);
      } else if (key === "storeSecretsInHistory" || key === "prettyPrintJson") {
        next[key] = sub.value === "true" || sub.value === "1";
      } else if (key === "activeEnvironmentId") {
        next.activeEnvironmentId = sub.value === "null" || sub.value === "none" ? null : sub.value;
      }
      cliStore.saveConfig(next);
      process.stdout.write(`Updated ${key}=${String(next[key])}
`);
      return 0;
    }
    if (sub.action === "reset") {
      cliStore.resetConfig();
      process.stdout.write("CLI config reset to defaults.\n");
      return 0;
    }
    if (sub.action === "wipe") {
      cliStore.wipeAll();
      process.stdout.write(`Cleared all local Forticise CLI data in ${cliStore.getHome()}
`);
      return 0;
    }
  }
  return 0;
}
executeCliArgv(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
}).catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}
`);
  process.exitCode = 1;
});
export {
  executeCliArgv
};
