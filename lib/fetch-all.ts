// The database returns at most 1,000 rows per request. The dashboard lists page and search in memory, so read every page (up to a ceiling).
const PAGE = 1000;
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, max = 20000): Promise<{ data: T[]; error: unknown }> {
  const data: T[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const r = await page(from, from + PAGE - 1);
    if (r.error) return { data, error: r.error };
    data.push(...(r.data ?? []));
    if ((r.data?.length ?? 0) < PAGE) break;
  }
  return { data, error: null };
}
