import type { Environment } from '@/src/types';

export interface VariableResolutionResult {
  resolved: string;
  unresolved: string[];
  usedVariables: string[];
}

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z0-9_.\-$]+)\s*\}\}/g;

export function buildVariableMap(environment: Environment | null | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!environment) return map;
  for (const variable of environment.variables) {
    if (variable.enabled && variable.key.trim() !== '') {
      map.set(variable.key.trim(), variable.value);
    }
  }
  return map;
}

export function extractTemplateVariables(input: string): string[] {
  const found = new Set<string>();
  let match: RegExpExecArray | null;
  VARIABLE_PATTERN.lastIndex = 0;
  while ((match = VARIABLE_PATTERN.exec(input)) !== null) {
    found.add(match[1]);
  }
  return Array.from(found);
}

export function resolveVariables(
  input: string,
  variables: Map<string, string>
): VariableResolutionResult {
  if (!input || !input.includes('{{')) {
    return { resolved: input, unresolved: [], usedVariables: [] };
  }

  const unresolved = new Set<string>();
  const usedVariables = new Set<string>();

  const resolved = input.replace(VARIABLE_PATTERN, (fullMatch, varName: string) => {
    const trimmed = varName.trim();
    if (variables.has(trimmed)) {
      usedVariables.add(trimmed);
      return variables.get(trimmed) ?? '';
    }
    unresolved.add(trimmed);
    return fullMatch;
  });

  return {
    resolved,
    unresolved: Array.from(unresolved),
    usedVariables: Array.from(usedVariables),
  };
}
