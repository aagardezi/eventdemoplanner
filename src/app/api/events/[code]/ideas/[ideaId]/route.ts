import { NextResponse } from 'next/server';
import { getEventByCode, deleteIdea, updateIdeaText } from '@/lib/db';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ code: string; ideaId: string }> }
) {
  try {
    const { code, ideaId } = await params;
    const event = await getEventByCode(code);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    if (event.status !== 'active') {
      return NextResponse.json({ error: 'Event is closed' }, { status: 400 });
    }

    const sessionId = request.headers.get('x-session-id');
    if (!sessionId) {
      return NextResponse.json({ error: 'Missing session ID' }, { status: 400 });
    }

    const { ideaText } = await request.json();
    if (!ideaText) {
      return NextResponse.json({ error: 'Missing idea text' }, { status: 400 });
    }

    if (ideaText.length > 200) {
      return NextResponse.json({ error: 'Idea text too long' }, { status: 400 });
    }

    await updateIdeaText(event.id, ideaId, sessionId, ideaText);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ code: string; ideaId: string }> }
) {
  try {
    const { code, ideaId } = await params;
    const event = await getEventByCode(code);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    if (event.status !== 'active') {
      return NextResponse.json({ error: 'Event is closed' }, { status: 400 });
    }

    const sessionId = request.headers.get('x-session-id');
    if (!sessionId) {
      return NextResponse.json({ error: 'Missing session ID' }, { status: 400 });
    }

    await deleteIdea(event.id, ideaId, sessionId);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
