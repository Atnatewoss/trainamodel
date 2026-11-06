export function TamMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 60"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M4 4C12 4 16 40 30 47C38 51 46 52 56 52"
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="56" cy="52" r="6" fill="#FF5A1F" />
    </svg>
  );
}
