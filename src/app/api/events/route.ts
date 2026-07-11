import { NextResponse } from 'next/server';
import { createEvent, listEvents } from '@/lib/db';

const isAdmin = () => process.env.APP_MODE === 'admin';

export async function GET() {
  if (!isAdmin()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const events = await listEvents();
    return NextResponse.json(events);
  } catch (error: any) {
    console.error('Error listing events:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isAdmin()) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { name, code } = await request.json();
    if (!name) {
      return NextResponse.json({ error: 'Missing name' }, { status: 400 });
    }
    const event = await createEvent(name, code || undefined);
    return NextResponse.json(event, { status: 201 });
  } catch (error: any) {
    console.error('Error creating event:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
