export function ForticiseLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" className="fill-blue-600 dark:fill-blue-500" />
      <path
        d="M9 10H23L21 14H13V16.5H19.5L17.8 20H13V24H9V10Z"
        className="fill-white"
      />
      <circle cx="22.5" cy="21.5" r="2.2" className="fill-cyan-300" />
    </svg>
  );
}
