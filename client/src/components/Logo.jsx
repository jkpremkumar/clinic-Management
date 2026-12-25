// The Clinq mark: a white "Q" whose tail is a heartbeat line, on the indigo tile.
// The browser tab icon (public/favicon.svg) is a bolder copy of the same mark.

// Inner shapes of the mark, drawn in a 64x64 box. Reused by the sign-in illustration.
export function LogoShapes() {
  return (
    <>
      <rect width="64" height="64" rx="14" fill="#2F22C9" />
      <g fill="none" stroke="#ffffff" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="25" cy="28" r="13" strokeWidth="6" />
        <path d="M34 37.5h4l4.5-10 5.5 19 4-9h5" strokeWidth="4.5" />
      </g>
    </>
  );
}

export default function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <LogoShapes />
    </svg>
  );
}
