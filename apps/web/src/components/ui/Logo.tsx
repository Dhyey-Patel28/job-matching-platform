import { APP_NAME } from "@/lib/brand";

/** Two lit windows, one a little higher: a home and a workplace with the lights on. */
export default function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg viewBox="0 0 32 32" aria-hidden="true" className="h-8 w-8 shrink-0">
        <rect width="32" height="32" rx="8" fill="#14213d" />
        <path d="M7 6.5h7.5v14H7zM17.5 11.5H25v14h-7.5z" fill="#ffc42e" />
        <path d="M7 12.8h7.5M17.5 17.8H25" stroke="#14213d" strokeWidth="1.6" />
      </svg>
      <span className="text-[1.3rem] font-bold tracking-[-0.03em]">{APP_NAME}</span>
    </span>
  );
}
