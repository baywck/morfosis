import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// Public routes that don't require authentication
const publicPaths = ["/login", "/register", "/join", "/verify-email"]

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Check for session cookie (NextAuth v5 uses authjs.session-token)
  const sessionCookie = request.cookies.get("authjs.session-token")?.value
    || request.cookies.get("__Secure-authjs.session-token")?.value

  const isLoggedIn = !!sessionCookie
  const isPublicRoute = publicPaths.some(path => pathname.startsWith(path))

  // If logged in and on auth pages, redirect to dashboard
  if (isLoggedIn && (pathname.startsWith("/login") || pathname.startsWith("/register"))) {
    return NextResponse.redirect(new URL("/", request.url))
  }

  // If on a public route, allow access
  if (isPublicRoute) {
    return NextResponse.next()
  }

  // Protected routes - redirect to login if not authenticated
  if (!isLoggedIn) {
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("callbackUrl", pathname)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|.*\\.png$|.*\\.webp$|.*\\.svg$|.*\\.ico$|.*\\.jpg$|.*\\.jpeg$|.*\\.gif$).*)'],
}
