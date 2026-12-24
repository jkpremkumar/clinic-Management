// The Clinq mark: a white "q" on an indigo tile (same as the browser tab icon).
export default function Logo({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect width="64" height="64" rx="14" fill="#2F22C9" />
      <text x="32" y="44" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontSize="46" fontWeight="700" fill="#ffffff">q</text>
    </svg>
  );
}
