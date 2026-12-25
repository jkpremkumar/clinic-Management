import { LogoShapes } from '../../components/Logo.jsx';
// Line illustration for the sign-in panel: a patient case record with its visit timeline,
// a prescription slip pinned on top, and a stethoscope resting across both. Drawn for the indigo panel.
export default function ClinicIllustration({ className = '' }) {
  const ink = '#e6eef9';          // light lines on indigo
  const soft = '#b3c8e6';         // secondary lines
  const paper = '#f7f9fc';        // tinted paper, never pure white
  const fill = '#24508a';         // card fill one step lighter than the panel
  return (
    <svg viewBox="0 0 460 380" className={className} role="img" aria-label="A patient case record with visit history, a prescription slip and a stethoscope">
      {/* back sheet */}
      <rect x="58" y="44" width="250" height="300" rx="16" fill={fill} opacity=".55" transform="rotate(-6 183 194)" />
      {/* case record */}
      <g transform="rotate(-2 200 190)">
        <rect x="80" y="36" width="250" height="306" rx="16" fill={paper} />
        {/* Clinq logo mark (same as components/Logo.jsx) */}
        <svg x="98" y="58" width="36" height="36" viewBox="0 0 64 64"><LogoShapes /></svg>
        <text x="145" y="83" fontFamily="inherit" fontSize="21" fontWeight="700" letterSpacing="-0.4" fill="#163a66">Clinq</text>
        <rect x="282" y="66" width="30" height="18" rx="9" fill="#d1fae5" />
        <circle cx="291" cy="75" r="3.5" fill="#059669" />
        <line x1="100" y1="114" x2="310" y2="114" stroke="#e1e8f2" strokeWidth="2" />
        {/* visit timeline */}
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(0 ${i * 62})`}>
            <circle cx="110" cy="146" r="6" fill={i === 0 ? '#059669' : '#ffffff'} stroke={i === 0 ? '#059669' : '#8fa9cc'} strokeWidth="2.5" />
            {i < 2 && <line x1="110" y1="154" x2="110" y2="200" stroke="#d2deee" strokeWidth="2.5" strokeDasharray="1 6" strokeLinecap="round" />}
            <rect x="128" y="138" width={i === 0 ? 92 : 76} height="8" rx="4" fill="#3d3b4d" opacity={i === 0 ? .8 : .45} />
            <rect x="128" y="154" width={i === 1 ? 150 : 170} height="6" rx="3" fill="#c6d4e8" />
            <rect x="128" y="166" width={i === 2 ? 90 : 120} height="6" rx="3" fill="#c6d4e8" />
          </g>
        ))}
      </g>
      {/* prescription slip */}
      <g transform="rotate(7 352 250)">
        <rect x="282" y="176" width="140" height="150" rx="12" fill={paper} />
        <rect x="282" y="176" width="140" height="34" rx="12" fill="#dbe7f6" />
        <rect x="282" y="196" width="140" height="14" fill="#dbe7f6" />
        <text x="298" y="199" fontFamily="inherit" fontSize="16" fontWeight="700" letterSpacing="-0.3" fill="#163a66">Clinq</text>
        <svg x="390" y="182" width="22" height="22" viewBox="0 0 64 64"><LogoShapes /></svg>
        <rect x="298" y="226" width="96" height="7" rx="3.5" fill="#3d3b4d" opacity=".7" />
        <rect x="298" y="242" width="108" height="6" rx="3" fill="#c6d4e8" />
        <rect x="298" y="256" width="80" height="6" rx="3" fill="#c6d4e8" />
        <path d="M300 298c10-10 18 8 28-2s16-6 22 2" stroke="#163a66" strokeWidth="2.2" strokeLinecap="round" fill="none" opacity=".7" />
      </g>
      {/* pin */}
      <circle cx="373" cy="185" r="7" fill="#059669" />
      <circle cx="371" cy="183" r="2.2" fill="#d1fae5" />
      {/* stethoscope */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M30 40c0 46 40 70 72 70" stroke={ink} strokeWidth="5" />
        <path d="M74 22c0 40-8 70 28 88" stroke={ink} strokeWidth="5" />
        <path d="M102 110c58 4 70 60 40 150-14 42 26 76 70 70 40-6 52-44 46-66" stroke={ink} strokeWidth="6" />
        <circle cx="30" cy="34" r="6" fill={ink} stroke="none" />
        <circle cx="74" cy="16" r="6" fill={ink} stroke="none" />
      </g>
      <circle cx="258" cy="262" r="19" fill={fill} stroke={ink} strokeWidth="5" />
      <circle cx="258" cy="262" r="7" fill={soft} />
    </svg>
  );
}
