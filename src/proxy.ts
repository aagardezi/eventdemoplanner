import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const appMode = process.env.APP_MODE || 'public';
  const { pathname } = request.nextUrl;

  if (appMode !== 'admin') {
    if (pathname.startsWith('/api/admin')) {
      return new NextResponse(
        JSON.stringify({ error: 'Unauthorized: Admin mode disabled' }),
        { status: 403, headers: { 'content-type': 'application/json' } }
      );
    }
    if (pathname.startsWith('/admin')) {
      return NextResponse.rewrite(new URL('/404', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
};
