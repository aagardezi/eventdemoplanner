import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    appMode: process.env.APP_MODE || 'public'
  });
}
