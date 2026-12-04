const BASE =
  "rounded-dashfoo inline-flex items-center gap-2 py-2.5 font-mono text-base font-medium transition duration-150 ease-out active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm";

const ICON_PADDING = {
  leading: "pr-5 pl-2.5",
  none: "px-5",
  trailing: "pr-2.5 pl-5",
} as const;

const VARIANTS = {
  primary: "bg-primary text-primary-foreground hover:opacity-90 active:opacity-80",
  secondary: "border border-border text-foreground hover:bg-muted active:bg-muted",
} as const;

type ButtonStyleProps = {
  icon?: keyof typeof ICON_PADDING;
  variant?: keyof typeof VARIANTS;
};

const buttonClassName = ({ icon = "none", variant = "secondary" }: ButtonStyleProps): string =>
  `${BASE} ${ICON_PADDING[icon]} ${VARIANTS[variant]}`;

export { buttonClassName };

export type { ButtonStyleProps };
