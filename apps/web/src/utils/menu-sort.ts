export function sortMenuProducts<T extends { sort?: number; id: string }>(products: T[]): T[] {
  return [...products].sort((a, b) => {
    const sortA = a.sort ?? Number.MAX_SAFE_INTEGER;
    const sortB = b.sort ?? Number.MAX_SAFE_INTEGER;
    if (sortA !== sortB) return sortA - sortB;
    return a.id.localeCompare(b.id);
  });
}
