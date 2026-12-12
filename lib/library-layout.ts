export const shelfLevels = [0.42, 1.15, 1.88, 2.61];
export const defaultFieldOfView = 48;
export const booksPerShelf = 8;
export function libraryLayout(books: readonly { genre: string | null }[]) {
  const groups = new Map<string, number[]>();
  books.forEach((book, index) => {
    const department = book.genre || "General Reading";
    if (!groups.has(department)) groups.set(department, []);
    groups.get(department)!.push(index);
  });
  const sections = [...groups].flatMap(([name, indices]) =>
    Array.from({ length: Math.ceil(indices.length / 32) }, (_, i) => ({
      name,
      indices: indices.slice(i * 32, i * 32 + 32),
    })),
  );
  const bays = Math.max(8, sections.length);
  const radius = Math.max(5, bays * 0.62);
  const width = 2 * radius * Math.tan(Math.PI / bays) - 0.08;
  const usableWidth = width - 0.4;
  const positions = new Array<{ bay: number; angle: number; x: number; y: number }>(books.length);
  sections.forEach((section, bay) => {
    // Start in the centre of each row so small screens always have books in reach.
    const rowOrder = [2, 1, 3, 0];
    const columnOrder = [3, 4, 1, 6, 2, 5, 0, 7];
    section.indices.forEach((index, i) => {
      const level = rowOrder[i % 4],
        column = columnOrder[Math.floor(i / 4)];
      const spacing = section.indices.length <= 16 ? 1.35 : 1;
      positions[index] = {
        bay,
        angle: (bay * Math.PI * 2) / bays,
        x: ((column - 3.5) * spacing * usableWidth) / booksPerShelf,
        y: shelfLevels[level] + 0.31,
      };
    });
  });
  return { bays, radius, width, positions, departments: sections.map((section) => section.name) };
}
