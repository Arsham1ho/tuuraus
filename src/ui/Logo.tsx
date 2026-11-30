/** The Tuuraus mark: an open slot handed over to a covering visit on another row. Same drawing as public/favicon.svg. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x=".5" y=".5" width="63" height="63" rx="15" fill="#0b0b0f" stroke="#fff" strokeOpacity=".12" />
      <rect x="10.5" y="13.5" width="31" height="13" rx="6.5" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="2.8" strokeDasharray="5 3.6" />
      <path d="M17 29.5v4.5a6 6 0 0 0 6 6h0.5" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <rect x="23" y="34" width="31" height="13" rx="6.5" fill="#ffffff" />
    </svg>
  );
}
