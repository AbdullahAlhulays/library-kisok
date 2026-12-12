// Small inline illustrations keep the display usable without WebGL or a CDN.
export default function ProductArt({ name }: { name: string }) {
  const ink = "#183f40",
    cream = "#fff4d9",
    gold = "#efb651",
    coral = "#d66343";
  const palette = [coral, gold, "#379585", "#526491", ink];
  const color = palette[name.length % palette.length];
  let art;
  if (/sharpener/i.test(name))
    art = (
      <g transform="rotate(-21 80 60)">
        <rect x="41" y="34" width="78" height="63" rx="9" fill="#aa7021" />
        <rect x="41" y="24" width="78" height="59" rx="9" fill={gold} />
        <path d="M52 33h56v39H52Z" fill="#d38b2e" />
        <path d="M52 33h57L97 52H52Z" fill={cream} />
        <circle cx="78" cy="42" r="6" fill={ink} />
        <path d="M74 42h8" stroke="white" />
        <ellipse cx="41" cy="60" rx="6" ry="14" fill={ink} />
      </g>
    );
  else if (/marker|highlighter/i.test(name))
    art = (
      <g transform="rotate(16 80 60)">
        {(/marker/i.test(name)
          ? [ink, coral, "#416899"]
          : ["#fcc55b", "#f99a97", "#6fc2af", "#aa92cd"]
        ).map((c, i) => (
          <g key={i} transform={`translate(${36 + 23 * i},10)`}>
            <rect width="20" height="93" rx="5" fill={c} />
            <rect y="26" width="20" height="61" rx="2" fill={cream} />
            <path d="M4 69V38M8 77V38" stroke={c} strokeWidth="2" />
            <path d="M4 5v15" stroke="white" opacity=".55" strokeWidth="3" />
          </g>
        ))}
      </g>
    );
  else if (/pen|charcoal/i.test(name)) {
    const single = / pen$/i.test(name);
    art = (
      <g transform="rotate(22 80 60)">
        {(single ? [/blue/i.test(name) ? "#355d91" : ink] : palette.slice(0, 4)).map((c, i) => (
          <g key={i} transform={`translate(${single ? 73 : 49 + i * 17},10)`}>
            <rect width="13" height="87" rx="4" fill={c} />
            <path d="M2 86h9l-4.5 15z" fill={gold} />
            <path d="M5 96h3l-1.5 6Z" fill={ink} />
            <rect width="13" y="18" height="4" fill={cream} />
            <rect width="3" height="65" x="2" y="5" rx="1" fill="white" opacity=".35" />
          </g>
        ))}
      </g>
    );
  } else if (/ruler/i.test(name))
    art = (
      <g transform="rotate(-30 80 60)">
        <rect x="9" y="43" width="142" height="34" rx="3" fill={gold} />
        {Array.from({ length: 26 }, (_, i) => (
          <path key={i} d={`M${17 + i * 5} 43v${i % 5 ? 8 : 16}`} stroke={ink} />
        ))}
      </g>
    );
  else if (/watercolour/i.test(name))
    art = (
      <g transform="rotate(-9 80 60)">
        <rect x="15" y="23" width="130" height="74" rx="10" fill={ink} />
        {[...palette, cream, ...palette.slice().reverse(), cream].map((c, i) => (
          <circle
            key={i}
            cx={30 + (i % 6) * 20}
            cy={47 + Math.floor(i / 6) * 25}
            r="9"
            fill={c}
            stroke="#ddd"
          />
        ))}
      </g>
    );
  else if (/bookmark/i.test(name))
    art = (
      <g transform="rotate(18 80 60)">
        <path d="M60 10h40v100L80 91l-20 19Z" fill={gold} />
        <circle cx="80" cy="38" r="13" fill={cream} />
        <circle cx="85" cy="34" r="11" fill={gold} />
      </g>
    );
  else if (/eraser/i.test(name))
    art = (
      <g transform="rotate(-20 80 60)">
        <rect x="30" y="38" width="100" height="52" rx="9" fill={gold} />
        <rect x="30" y="31" width="100" height="52" rx="9" fill={cream} />
        <rect x="49" y="31" height="53" width="54" fill={coral} />
        <circle cx="76" cy="56" r="10" fill={ink} />
      </g>
    );
  else if (/paper|sticky/i.test(name))
    art = (
      <g transform="rotate(-10 80 60)">
        {[3, 2, 1, 0].map((i) => (
          <rect
            key={i}
            x={40 + i * 2}
            y={12 + i * 3}
            width="80"
            height={/sticky/i.test(name) ? 80 : 93}
            fill={/sticky/i.test(name) ? "#ffce77" : "#fffdf6"}
            stroke="#b79573"
          />
        ))}
        {/printer/i.test(name) ? (
          <path d="M40 35h80v32H40Z" fill="#277476" />
        ) : (
          Array.from({ length: 6 }, (_, i) => <path key={i} d={`M51 ${30 + i * 10}h57`} stroke="#bca788" />)
        )}
      </g>
    );
  else
    art = (
      <g transform="rotate(-12 80 60)">
        <rect x="43" y="16" width="78" height="96" rx="5" fill={ink} />
        <rect x="44" y="11" width="76" height="97" rx="5" fill={cream} />
        <rect x="41" y="7" width="80" height="96" rx="5" fill={/sticky/i.test(name) ? gold : color} />
        <path d="M51 8v94" stroke="#000" strokeWidth="3" opacity=".22" />
        <path d="M55 8v94" stroke="white" strokeWidth="2" opacity=".28" />
        <rect x="63" y="28" width="46" height="30" rx="2" fill={cream} />
        <path d="M72 40h28m-25 6h22" stroke={ink} strokeWidth="2" />
      </g>
    );
  return (
    <svg aria-hidden="true" viewBox="0 0 160 122" className="product-art">
      <ellipse cx="80" cy="110" rx="51" ry="5" fill="#492b1e" opacity=".11" />
      {art}
    </svg>
  );
}
