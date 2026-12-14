interface StarIconProps {
    size?: number;
    fill?: string;
    className?: string;
    ariaHidden?: boolean;
}

export default function StarIcon({
    size = 24,
    fill = 'currentColor',
    className = '',
    ariaHidden = true,
}: StarIconProps) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill={fill}
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            aria-hidden={ariaHidden}
        >
            <path
                d="M12 3.2c.3 0 .57.17.7.44l2.02 4.42 4.53.67c.29.04.52.26.58.54.06.29-.07.58-.3.75l-3.43 2.86.86 4.52c.05.28-.08.57-.34.72-.26.15-.58.12-.81-.06L12 15.34l-4.01 2.7c-.23.18-.55.21-.81.06-.26-.15-.39-.44-.34-.72l.86-4.52-3.43-2.86c-.23-.17-.36-.46-.3-.75.06-.28.29-.5.58-.54l4.53-.67L11.3 3.64c.13-.27.4-.44.7-.44z"
                strokeLinejoin="round"
                strokeWidth="0.6"
                stroke="currentColor"
            />
        </svg>
    );
}
