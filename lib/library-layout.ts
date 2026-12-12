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
    Array.from({ length: Math.ceil(indices.length / 32) }, (_, i) => ({ name, indices: indices.slice(i * 32, i * 32 + 32) })));
  const bays = Math.max(8, sections.length);
  const radius = Math.max(5, bays * 0.62);
  const width = 2 * radius * Math.tan(Math.PI / bays) - 0.08;
  const usableWidth = width - 0.4;
  const positions = new Array<{ bay: number; angle: number; x: number; y: number }>(books.length);
  sections.forEach((section, bay) => {
    let seed = [...section.name].reduce((value, letter) => (Math.imul(value, 31) + letter.charCodeAt(0)) >>> 0, bay);
    const slots = Array.from({ length: booksPerShelf * shelfLevels.length }, (_, i) => i);
    // Seeded shuffling varies both row occupancy and spacing without changing on reload.
    for (let i = slots.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const other = Math.floor(seed / 4294967296 * (i + 1));
      [slots[i], slots[other]] = [slots[other], slots[i]];
    }
    section.indices.forEach((index, i) => {
      const level = Math.floor(slots[i] / booksPerShelf), column = slots[i] % booksPerShelf;
      positions[index] = { bay, angle: bay * Math.PI * 2 / bays, x: (column - 3.5) * usableWidth / booksPerShelf, y: shelfLevels[level] + 0.31 };
    });
  });
  return { bays, radius, width, positions, departments: sections.map(section => section.name) };
}
