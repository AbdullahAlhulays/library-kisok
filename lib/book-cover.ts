const colors = ["#344f48", "#81503d", "#384861", "#72564f", "#60633e", "#54415a", "#35616a", "#855b30"];
export function coverColor(title: string) {
  return colors[[...title].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % colors.length];
}
const escape = (value: string) => value.replace(/[&<>"']/g, letter => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[letter]!);
export function bookCoverUrl(id: number) { return `/api/books/${id}/cover?v=2`; }

// The catalog has no uploaded artwork. One title-based cover is shared by the
// public cover endpoint, the 3D shelves, checkout, and historical receipts.
export function bookCoverSvg(title: string) {
  const lines: string[] = [];
  for (const word of title.split(/\s+/)) {
    if (!lines.length || lines.at(-1)!.length + word.length > 13) lines.push(word);
    else lines[lines.length - 1] += ` ${word}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="1360" viewBox="0 0 480 680">
  <rect width="480" height="680" fill="${coverColor(title)}"/>
  <path d="M20 0v680" stroke="#000" stroke-opacity=".14" stroke-width="16"/>
  <rect x="51" y="45" width="378" height="590" rx="2" fill="none" stroke="#e6d1a3" stroke-opacity=".55"/>
  <text x="75" y="90" fill="#e6d1a3" font-family="Arial,sans-serif" font-size="14" letter-spacing="2">UNIVERSITY LIBRARY</text>
  <path d="M75 126h330" stroke="#e6d1a3" stroke-opacity=".7"/>
  <circle cx="336" cy="492" r="114" fill="none" stroke="#e6d1a3" stroke-opacity=".16" stroke-width="35"/>
  <circle cx="336" cy="492" r="67" fill="none" stroke="#e6d1a3" stroke-opacity=".23"/>
  <text fill="#ffffff" font-family="Arial,sans-serif" font-size="50" font-weight="bold">${lines.slice(0, 7).map((line, index) => `<tspan x="60" y="${185 + index * 57}"${line.length > 13 ? ' textLength="360" lengthAdjust="spacingAndGlyphs"' : ""}>${escape(line)}</tspan>`).join("")}</text>
  <path d="M75 576h330" stroke="#e6d1a3" stroke-opacity=".5"/>
  <text x="75" y="610" fill="#e6d1a3" font-family="Arial,sans-serif" font-size="12" letter-spacing="2">THE LIBRARY COLLECTION</text>
  </svg>`;
}
