const PLACEHOLDER_REGEX = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/**
 * Extracts unique {{variable}} placeholder names from a template string.
 */
export function extractTemplateVariables(template: string): string[] {
  const found = new Set<string>();
  let match: RegExpExecArray | null = PLACEHOLDER_REGEX.exec(template);
  while (match !== null) {
    if (match[1]) {
      found.add(match[1]);
    }
    match = PLACEHOLDER_REGEX.exec(template);
  }
  PLACEHOLDER_REGEX.lastIndex = 0;
  return Array.from(found);
}

/**
 * Performs safe plain-text variable interpolation for {{placeholder}} tokens.
 * Strips angle brackets from interpolated values so rendered previews stay plain text.
 */
export function interpolateTemplate(
  template: string,
  values: Record<string, string>,
): string {
  return template.replace(PLACEHOLDER_REGEX, (_full, key: string) => {
    const raw = values[key];
    if (raw === undefined || raw === "") {
      return `{{${key}}}`;
    }
    return raw.replace(/[<>]/g, "");
  });
}
