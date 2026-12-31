const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();

/** Every word in the query must appear. Case and diacritics are ignored. */
export function matches(query: string, ...fields: string[]) {
  const text = fold(fields.join('\n'));
  return fold(query).split(/\s+/).every((word) => text.includes(word));
}
