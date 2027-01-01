export function BrandLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" className="fill-blue-700 dark:fill-blue-600" />
      <path
        d="M9.5 8.5H18L22.5 13V23.5H9.5V8.5Z"
        stroke="white"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path d="M17.5 8.5V13.5H22.5" stroke="white" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M13 17.5H19M13 20.5H17" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
