// Small inline illustrations keep the display usable without WebGL or a CDN.
export default function ProductArt({ name }: { name: string }) {
  const ink = "#183f40",
    cream = "#fff4d9",
    gold = "#efb651",
    coral = "#d66343";
  const palette = [coral, gold, "#379585", "#526491", ink];
  const inks: Record<string, string> = {
    black: "#282c36",
    white: "#fffefa",
    gold,
    silver: "#9fadb1",
    green: "#278467",
    red: "#c34643",
    yellow: "#ffd35d",
    orange: "#ee8236",
    blue: "#376bb1",
    purple: "#8253ab",
    mint: "#66c3ab",
    burgundy: "#82364e",
    pink: "#ec86a1",
  };
  const shade = name
    .toLowerCase()
    .split(/\s+/)
    .find((word) => Object.hasOwn(inks, word));
  const color = shade ? inks[shade] : palette[name.length % palette.length];
  let art;
  if (/calculator/i.test(name)) {
    const science = /scientific/i.test(name);
    art = (
      <g transform="rotate(-10 80 60)">
        <rect x="43" y="10" width="74" height="102" rx="10" fill={ink} />
        <rect x="43" y="6" width="74" height="102" rx="10" fill={color} stroke={ink} />
        <rect x="50" y="14" width="60" height="21" rx="4" fill="#d2e2bf" stroke={ink} />
        <path d="M95 19h5v10h-5z" stroke={ink} fill="none" />
        {Array.from({ length: science ? 30 : 20 }, (_, i) => (
          <rect
            key={i}
            x={51 + (i % (science ? 5 : 4)) * (science ? 12 : 15)}
            y={42 + Math.floor(i / (science ? 5 : 4)) * (science ? 10 : 12)}
            width={science ? 9 : 12}
            height={science ? 7 : 9}
            rx="2"
            fill={i % 5 === 4 ? gold : cream}
          />
        ))}
      </g>
    );
  } else if (/scissors/i.test(name))
    art = (
      <g transform="rotate(26 80 60)">
        {[-1, 1].map((d) => (
          <g key={d} transform={"translate(80 60) scale(" + d + " 1)"}>
            <path d="M-6 10L15 -54Q23 -34 2 12Z" fill="#bbc8c5" stroke={ink} />
            <ellipse cx="-12" cy="28" rx="10" ry="18" fill="none" strokeWidth="7" stroke={color} />
          </g>
        ))}
        <circle cx="80" cy="60" r="4" fill={gold} />
      </g>
    );
  else if (/glue|paint$/i.test(name) || /acrylic/i.test(name))
    art = (
      <g transform="rotate(13 80 60)">
        <path
          d={/acrylic/i.test(name) ? "M55 13H105L96 94H64Z" : "M60 29H100V103H60Z"}
          fill={cream}
          stroke={ink}
        />
        <path d="M60 44H100V82H60Z" fill={color} />
        <path d="M70 50h20m-20 5h20" stroke={ink} />
        <rect
          x="61"
          y={/acrylic/i.test(name) ? 92 : 12}
          width="38"
          height="19"
          rx="4"
          fill={/glue/i.test(name) ? coral : ink}
        />
      </g>
    );
  else if (/tape/i.test(name))
    art = (
      <g transform="rotate(-15 80 60)">
        <path d="M70 78h72v21H70" fill={color} />
        <circle cx="69" cy="60" r="40" fill={color} stroke={ink} />
        <circle cx="69" cy="60" r="23" fill={cream} stroke={ink} />
        <circle cx="66" cy="58" r="19" fill="#b08a68" />
      </g>
    );
  else if (/case/i.test(name))
    art = (
      <g transform="rotate(-11 80 60)">
        <rect x="15" y="33" width="130" height="66" rx="17" fill={color} stroke={ink} />
        <path d="M19 49H141" stroke={ink} strokeWidth="5" />
        <path d="M20 49H141" stroke={cream} strokeDasharray="2 3" />
        <rect x="33" y="47" width="7" height="19" rx="2" fill={gold} />
        <rect x="88" y="64" width="43" height="21" rx="5" fill={cream} />
        <path d="M96 74h27" stroke={ink} />
      </g>
    );
  else if (/stapler|hole punch/i.test(name))
    art = (
      <g transform="rotate(-6 80 60)">
        <rect x="22" y="84" width="116" height="15" rx="6" fill={ink} />
        <path d="M30 85V50H50V85M85 84V44H94V84" fill="#9daab3" />
        <g transform={/punch/i.test(name) ? "" : "rotate(-15 30 58)"}>
          <rect x="23" y="53" width="109" height="12" fill="#c1cbd3" />
          <rect x="20" y="34" width="120" height="24" rx="9" stroke={ink} fill={color} />
          <path d="M33 40h91" stroke="white" opacity=".5" strokeWidth="3" />
        </g>
      </g>
    );
  else if (/geometry|book stand/i.test(name) && !/ruler/i.test(name))
    art = /compass/i.test(name) ? (
      <g>
        <path d="M49 106L80 28L111 106" fill="none" stroke={ink} strokeWidth="7" />
        <rect x="75" y="7" width="10" height="27" rx="5" fill={coral} />
        <circle cx="80" cy="32" r="10" fill={gold} />
        <path d="M56 75h47" stroke={coral} strokeWidth="4" />
      </g>
    ) : (
      <g transform="rotate(-10 80 60)">
        <path
          fillRule="evenodd"
          fill={gold}
          stroke={ink}
          d={
            /protractor/i.test(name)
              ? "M14 92a66 66 0 0 1 132 0ZM34 80a47 47 0 0 1 92 0Z"
              : "M23 12V99H136ZM40 47V83H88Z"
          }
        />
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} d={"M" + (30 + 7 * i) + " 92v-6"} stroke={ink} />
        ))}
      </g>
    );
  else if (/reading light/i.test(name))
    art = (
      <g>
        <path d="M70 93Q20 10 92 24" fill="none" stroke={ink} strokeWidth="6" />
        <path d="M75 44Q108 -5 124 44Z" fill={color} stroke={ink} />
        <rect x="39" y="90" width="73" height="14" rx="6" fill={color} stroke={ink} />
        <path d="M97 50v14m12-15 10 11m-32-11-10 11" stroke={gold} strokeWidth="4" />
      </g>
    );
  else if (/clips|staples/i.test(name))
    art = (
      <g transform="rotate(20 80 60)">
        {[0, 1].map((i) => (
          <g key={i} transform={"translate(" + (i * 55 + 25) + " 16)"}>
            <rect x="5" y="3" width="35" height="65" rx="15" fill="none" stroke="#879391" strokeWidth="5" />
            <path d="M0 47H48L43 77H5Z" fill={color} stroke={ink} />
          </g>
        ))}
      </g>
    );
  else if (/folder|binder|organizer|tray/i.test(name))
    art = (
      <g transform="rotate(-9 80 60)">
        <path d="M17 21H65L76 30H142V96H17Z" fill={ink} />
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={26 - i * 2}
            y={24 + i * 6}
            width="111"
            height="63"
            fill={cream}
            stroke="#c4aa83"
          />
        ))}
        <path d="M13 45H145L140 103H18Z" fill={color} stroke={ink} />
        <rect x="52" y="59" width="54" height="22" rx="2" fill={cream} />
        <path d="M60 68h38m-38 6h26" stroke={ink} />
        {/binder/i.test(name) && <path d="M29 30v68M36 30v68" stroke="#888" strokeWidth="4" />}
      </g>
    );
  else if (/brushes|pen cup/i.test(name))
    art = (
      <g>
        {palette.map((c, i) => (
          <g transform={"rotate(" + (i * 11 - 22) + " 80 90)"} key={i}>
            <rect x="76" y="26" width="8" height="73" rx="4" fill={c} />
            <path d="M75 25Q70 17 80 7Q90 17 85 25Z" fill={ink} />
            <rect x="75" y="25" width="10" height="10" fill={gold} />
          </g>
        ))}
        {/cup/i.test(name) && <path d="M44 49H116L108 105H52Z" fill={color} stroke={ink} />}
      </g>
    );
  else if (/sharpener/i.test(name))
    art = (
      <g transform="rotate(-21 80 60)">
        <rect x="41" y="34" width="78" height="63" rx="9" fill={ink} />
        <rect x="41" y="24" width="78" height="59" rx="9" fill={shade ? color : gold} />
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
        {(shade
          ? [color]
          : /marker/i.test(name)
            ? [ink, coral, "#416899"]
            : ["#fcc55b", "#f99a97", "#6fc2af", "#aa92cd"]
        ).map((c, i) => (
          <g key={i} transform={`translate(${shade ? 70 : 36 + 23 * i},10)`}>
            <rect width="20" height="93" rx="5" fill={c} />
            <rect y="26" width="20" height="61" rx="2" fill={cream} />
            <path d="M4 69V38M8 77V38" stroke={c} strokeWidth="2" />
            <path d="M4 5v15" stroke="white" opacity=".55" strokeWidth="3" />
          </g>
        ))}
      </g>
    );
  else if (/pen|charcoal|crayon|lead refill/i.test(name)) {
    const single = / pen$|mechanical| pen ·/i.test(name);
    art = (
      <g transform="rotate(22 80 60)">
        {(single ? [color] : palette.slice(0, /48|24/.test(name) ? 5 : 4)).map((c, i) => (
          <g key={i} transform={`translate(${single ? 73 : 49 + i * 17},10)`}>
            <rect width="13" height="87" rx="4" fill={c} />
            <path d="M2 86h9l-4.5 15z" fill={gold} />
            <path d="M5 96h3l-1.5 6Z" fill={ink} />
            {/mechanical|ballpoint|fountain/i.test(name) && (
              <path d="M6 0v-6m8 15v24" stroke={ink} strokeWidth="4" />
            )}
            <rect width="13" y="18" height="4" fill={cream} />
            <rect width="3" height="65" x="2" y="5" rx="1" fill="white" opacity=".35" />
          </g>
        ))}
      </g>
    );
  } else if (/ruler/i.test(name))
    art = (
      <g transform="rotate(-30 80 60)">
        <rect x="9" y="43" width="142" height="34" rx="3" fill={shade ? color : gold} />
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
        <path d="M60 10h40v100L80 91l-20 19Z" fill={shade ? color : gold} />
        <circle cx="80" cy="38" r="13" fill={cream} />
        <circle cx="85" cy="34" r="11" fill={gold} />
      </g>
    );
  else if (/eraser/i.test(name))
    art = (
      <g transform="rotate(-20 80 60)">
        <rect x="30" y="38" width="100" height="52" rx="9" fill={gold} />
        <rect x="30" y="31" width="100" height="52" rx="9" fill={cream} />
        <rect x="49" y="31" height="53" width="54" fill={color} />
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
            fill={shade ? color : /sticky/i.test(name) ? "#ffce77" : "#fffdf6"}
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
        {/spiral|sketchbook/i.test(name) &&
          Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={"M36 " + (15 + 10 * i) + "h13"} stroke={ink} strokeWidth="3" />
          ))}
        {/grid/i.test(name) &&
          Array.from({ length: 7 }, (_, i) => (
            <path key={i} d={"M55 " + (14 + 13 * i) + "h62"} stroke={cream} opacity=".6" />
          ))}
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
