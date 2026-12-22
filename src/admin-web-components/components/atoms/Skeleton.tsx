import { cn } from '../../../ui-shared-utils'

// One grey darker than the design draws it: its own can hardly be told from the white page.
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('animate-pulse rounded-md bg-secondary', className)} {...props} />
}

export { Skeleton }
