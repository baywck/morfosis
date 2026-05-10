"use client"

import * as React from "react"
import { usePathname, useSearchParams } from "next/navigation"

export function PageTransitionLoader() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isLoading, setIsLoading] = React.useState(false)

  React.useEffect(() => {
    setIsLoading(true)
    const timeout = setTimeout(() => setIsLoading(false), 500) // Minimum display time for smoothness
    return () => clearTimeout(timeout)
  }, [pathname, searchParams])

  if (!isLoading) return null

  return (
    <div className="fixed top-0 left-0 w-full h-[3px] z-[100] bg-blue-100 overflow-hidden">
        <div className="h-full bg-blue-600 animate-progress-indeterminate origin-left shadow-[0_0_10px_#2563EB,0_0_5px_#2563EB]"></div>
    </div>
  )
}
