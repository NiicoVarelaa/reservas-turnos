import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export default function Brand({ to = '/', ariaLabel = 'Smile Book', className }) {
  return (
    <Link
      to={to}
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary shadow-sm">
        <img src="/logo.png" alt="" className="h-6 w-6 object-contain" />
      </span>
      <span className="text-base font-bold tracking-tight">
        Smile <span className="text-teal">Book</span>
      </span>
    </Link>
  )
}
