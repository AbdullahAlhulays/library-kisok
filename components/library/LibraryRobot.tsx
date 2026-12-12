export default function LibraryRobot({ standing = false }: { standing?: boolean }) {
  return <svg className={`library-robot${standing ? " standing" : " peeking"}`} viewBox={standing ? "0 0 150 245" : "0 0 150 150"} aria-hidden="true">
    <defs><linearGradient id={standing ? "robot-body-standing" : "robot-body-head"} x2="0" y2="1"><stop stopColor="#fffdf5" /><stop offset="1" stopColor="#d9dfd4" /></linearGradient></defs>
    {standing && <g>
      <path d="M44 135 28 211M106 135l16 76" fill="none" stroke="#849182" strokeWidth="18" strokeLinecap="round" />
      <path d="M44 133 31 207M106 133l13 74" fill="none" stroke="#edf0e6" strokeWidth="14" strokeLinecap="round" />
      <path d="m50 215-7 21h25l7-21m9 0 6 21h25l-10-21" fill="#4d594a" />
      <rect x="39" y="114" width="73" height="109" rx="26" fill="url(#robot-body-standing)" stroke="#849182" strokeWidth="3" />
      <path d="m64 118 11 61 12-61-12 12Z" fill="#4d594a" />
      <rect x="88" y="156" width="15" height="24" rx="3" fill="#b9a371" /><path d="M92 163h7m-7 6h5" stroke="#fffdf5" strokeWidth="2" />
      <circle cx="28" cy="213" r="11" fill="#f7f8ef" stroke="#849182" strokeWidth="3" /><circle cx="123" cy="213" r="10" fill="#f7f8ef" stroke="#849182" strokeWidth="3" />
    </g>}
    {!standing && <g>
      <path d="M-65 155 8 115Q29 101 48 117L67 150Z" fill="url(#robot-body-head)" stroke="#849182" strokeWidth="3" />
      <path d="m39 111 22 6-22 30-20-6Z" fill="#4d594a" />
      <path d="m-43 151 57-29q12-6 19 2l-17 25" fill="url(#robot-body-head)" stroke="#849182" strokeWidth="3" />
      <path d="m-24 147 37-18" stroke="#b7c0b0" strokeWidth="2" />
    </g>}
    <g transform={standing ? undefined : "rotate(10 75 75)"}>
    <path d="M75 31V14" stroke="#849182" strokeWidth="4" /><circle cx="75" cy="11" r="6" fill="#a65e39" />
    <rect x="9" y="56" width="15" height="32" rx="4" fill="#4d594a" /><rect x="126" y="56" width="15" height="32" rx="4" fill="#4d594a" />
    <rect x="20" y="29" width="110" height="87" rx="15" fill={standing ? "url(#robot-body-standing)" : "url(#robot-body-head)"} stroke="#849182" strokeWidth="3" />
    <rect x="31" y="42" width="88" height="43" rx="11" fill="#303f36" />
    <circle cx="53" cy="63" r="10" fill="#fffdf5" /><circle cx="97" cy="63" r="10" fill="#fffdf5" />
    <circle cx="55" cy="64" r="5" fill="#303f36" /><circle cx="95" cy="64" r="5" fill="#303f36" />
    <path d="M48 97h54m-54 7h54" stroke="#9ba596" strokeWidth="3" strokeLinecap="round" />
    {[ [28,37],[122,37],[28,107],[122,107] ].map(([cx,cy]) => <circle key={`${cx},${cy}`} cx={cx} cy={cy} r="2.5" fill="#849182" />)}
    </g>
  </svg>;
}
