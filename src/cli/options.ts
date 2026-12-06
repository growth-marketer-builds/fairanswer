// Checks the flags given on the command line before anything runs, so a typo stops the run
// instead of quietly turning a safety setting off.

export const SEVERITIES = ['low', 'medium', 'high'] as const;

const ALLOWED: Record<string, string[]> = {
  ask: ['facts', 'questions', 'out'],
  check: ['facts', 'answers', 'out', 'fail-on'],
};

/** Returns a short error message, or null when every flag and value is fine. */
export function optionError(cmd: string, opts: Record<string, string>): string | null {
  const allowed = ALLOWED[cmd];
  if (!allowed) return null;
  for (const [key, value] of Object.entries(opts)) {
    if (!allowed.includes(key))
      return `Unknown option --${key}. Options for ${cmd}: ${allowed.map((k) => `--${k}`).join(', ')}.`;
    if (value === 'true') return `--${key} needs a value.`;
  }
  const fail = opts['fail-on'];
  if (fail !== undefined && !(SEVERITIES as readonly string[]).includes(fail))
    return `--fail-on must be one of: high, medium, low (lower case). You gave "${fail}".`;
  return null;
}
