import type { ButtonHTMLAttributes } from "react";

const variants = {
  primary: "bg-ink text-white hover:bg-[#22345c]",
  accent: "bg-lanyard text-ink hover:bg-lanyard-deep",
  secondary: "border border-ink/25 bg-white text-ink hover:border-ink",
  quiet: "text-ink hover:bg-ink/5",
  like: "bg-like text-white hover:bg-[#0b6540]",
  pass: "border border-pass/40 bg-white text-pass hover:border-pass",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: "md" | "lg";
};

export default function Button({
  variant = "primary",
  size = "md",
  type = "button",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[
        "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-control font-semibold",
        "transition-[background-color,border-color,scale] duration-150 active:scale-[0.97]",
        "disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100",
        size === "lg" ? "px-6 py-3.5 text-base" : "px-4 py-2.5 text-sm",
        variants[variant],
        className,
      ].join(" ")}
      {...props}
    />
  );
}
