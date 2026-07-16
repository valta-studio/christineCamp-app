import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';

// Optimistic gate only (edge runtime, no DB): redirects anonymous visitors to
// /login. The authoritative membership check runs in the [tenant] layouts and
// inside every Server Action via mutate() — middleware does not run for
// Server Actions invoked from cached pages.
export function middleware(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    // everything except: login, auth API, guest self-check-in (/c/*),
    // Next internals/static assets, and the root landing page
    '/((?!login|api/auth|c/|_next/|favicon\\.ico|$).*)',
  ],
};
