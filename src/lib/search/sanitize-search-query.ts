export function sanitizeSearchQuery(input: string): string {
  return input
    .replace(/[\u0000-\u001f\u007f,()%_*\\"]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}
