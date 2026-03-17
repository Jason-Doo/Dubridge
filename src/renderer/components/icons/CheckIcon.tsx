interface CheckIconProps {
  className?: string
  size?: number
}

export default function CheckIcon({ className = 'text-[#7FBC69]', size = 13 }: CheckIconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 13 10" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path
        d="M1.25 5.45L4.13462 8.25L11.25 1.25"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
