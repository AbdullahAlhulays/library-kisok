const colors = ["#344f48", "#81503d", "#384861", "#72564f", "#60633e", "#54415a", "#35616a", "#855b30"];
export function coverColor(title: string) {
  return colors[[...title].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % colors.length];
}
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (letter) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[letter]!,
  );

// The catalog has no uploaded artwork. One title-based cover is shared by the
// public cover endpoint, the 3D shelves, checkout, and historical receipts.
export function bookCoverSvg(title: string) {
  const lines: string[] = [];
  for (const word of title.split(/\s+/)) {
    if (!lines.length || lines.at(-1)!.length + word.length > 13) lines.push(word);
    else lines[lines.length - 1] += ` ${word}`;
  }
  const motif = [
    '<circle cx="281" cy="467" r="95" fill="#fac36e"/><path d="M60 505q100-120 220 0t140-20v80H60" fill="#153f41"/>',
    '<path d="M64 553 200 342l120 211zm147 0L338 398l81 155z" fill="#f4d495"/><circle cx="350" cy="368" r="25" fill="#ee8a54"/>',
    '<path d="M130 561V452a110 110 0 1 1 220 0v109" stroke="#efad70" stroke-width="34" fill="none"/><circle cx="240" cy="471" r="56" fill="#f1d99c"/>',
    '<path d="M70 355h150v90H70zm180 0h155v90H250zM70 468h150v90H70zm180 0h155v90H250z" fill="#f8d28e"/><circle cx="240" cy="450" r="86" fill="#d46648"/>',
  ][title.length % 4];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="680" viewBox="0 0 480 680">
  <rect width="480" height="680" fill="${coverColor(title)}"/>
  <path d="M20 0v680" stroke="#000" stroke-opacity=".14" stroke-width="16"/>
  <rect x="51" y="45" width="378" height="590" rx="2" fill="none" stroke="#e6d1a3" stroke-opacity=".55"/>
  <text x="75" y="90" fill="#e6d1a3" font-family="Arial,sans-serif" font-size="14" letter-spacing="2">FOLIO DUNE</text>
  <path d="M75 126h330" stroke="#e6d1a3" stroke-opacity=".7"/>
  ${lines.length <= 3 ? motif : ""}
  <text fill="#ffffff" font-family="Arial,sans-serif" font-size="50" font-weight="bold">${lines
    .slice(0, 7)
    .map(
      (line, index) =>
        `<tspan x="60" y="${185 + index * 57}"${line.length > 13 ? ' textLength="360" lengthAdjust="spacingAndGlyphs"' : ""}>${escape(line)}</tspan>`,
    )
    .join("")}</text>
  <path d="M75 576h330" stroke="#e6d1a3" stroke-opacity=".5"/>
  <text x="75" y="610" fill="#e6d1a3" font-family="Arial,sans-serif" font-size="12" letter-spacing="2">THE LIBRARY COLLECTION</text>
  </svg>`;
}
