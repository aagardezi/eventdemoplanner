import { NextResponse } from 'next/server';
import { getEventByCode, getCategories, getParticipantVote } from '@/lib/db';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const event = await getEventByCode(code);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const categories = await getCategories(event.id);
    
    const url = new URL(request.url);
    const sessionId = url.searchParams.get('sessionId');
    let userVote = null;
    if (sessionId) {
      userVote = await getParticipantVote(event.id, sessionId);
    }

    return NextResponse.json({
      ...event,
      categories: categories.length > 0 ? categories : undefined,
      userVote: userVote || undefined
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

