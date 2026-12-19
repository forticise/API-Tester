export interface JsonValidationResult {
  valid: boolean;
  error?: string;
  line?: number;
  column?: number;
  parsed?: unknown;
}

export function validateJson(raw: string): JsonValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, parsed: undefined };
  }

  try {
    const parsed = JSON.parse(trimmed);
    return { valid: true, parsed };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    const positionMatch = message.match(/position\s+(\d+)/i);
    if (positionMatch) {
      const pos = Number(positionMatch[1]);
      const { line, column } = getLineAndColumn(trimmed, pos);
      return {
        valid: false,
        error: `${message} (line ${line}, column ${column})`,
        line,
        column,
      };
    }
    const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lineColMatch) {
      return {
        valid: false,
        error: message,
        line: Number(lineColMatch[1]),
        column: Number(lineColMatch[2]),
      };
    }
    return { valid: false, error: message };
  }
}

export function formatJson(raw: string, indent = 2): { ok: boolean; value: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  const result = validateJson(trimmed);
  if (!result.valid) {
    return { ok: false, value: raw, error: result.error };
  }
  return { ok: true, value: JSON.stringify(result.parsed, null, indent) };
}

export function minifyJson(raw: string): { ok: boolean; value: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  const result = validateJson(trimmed);
  if (!result.valid) {
    return { ok: false, value: raw, error: result.error };
  }
  return { ok: true, value: JSON.stringify(result.parsed) };
}

function getLineAndColumn(text: string, position: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(position, text.length));
  const slice = text.slice(0, clamped);
  const lines = slice.split('\n');
  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
  };
}
