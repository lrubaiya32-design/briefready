/** BriefReady mark: a brief with a check. Decorative; the name is always written next to it. */
export function Logo({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={className}>
      <rect width="64" height="64" rx="14" fill="#4338ca" />
      <path d="M20 12h17l9 9v29a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3V15a3 3 0 0 1 3-3z" fill="#fff" />
      <path d="M37 12v9h9" fill="#c7d2fe" />
      <path
        d="M24 36l6 6 11-13"
        fill="none"
        stroke="#047857"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
