import { NextResponse } from 'next/server';
import { getEventByCode, listIdeas, addIdea } from '@/lib/db';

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

    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');
    const myIdeasOnly = searchParams.get('myIdeasOnly') === 'true';

    if (myIdeasOnly && !sessionId) {
      return NextResponse.json({ error: 'Missing session ID for myIdeasOnly query' }, { status: 400 });
    }

    const ideas = await listIdeas(event.id, myIdeasOnly && sessionId ? sessionId : undefined);

    const isAdmin = process.env.APP_MODE === 'admin';

    if (isAdmin) {
      return NextResponse.json(ideas);
    } else {
      const sanitizedIdeas = ideas.map(idea => ({
        id: idea.id,
        participantName: idea.participantName,
        ideaText: idea.ideaText,
        createdAt: idea.createdAt,
        categoryId: idea.categoryId,
        isMine: sessionId ? idea.participantSessionId === sessionId : false,
      }));
      return NextResponse.json(sanitizedIdeas);
    }
  } catch (error: any) {
    console.error('Error fetching ideas:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const event = await getEventByCode(code);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    if (event.status !== 'active') {
      return NextResponse.json({ error: 'Event is closed for submissions' }, { status: 400 });
    }

    const { participantName, participantSessionId, ideaText } = await request.json();
    if (!participantName || !participantSessionId || !ideaText) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (ideaText.length > 200) {
      return NextResponse.json({ error: 'Idea text too long (max 200 chars)' }, { status: 400 });
    }

    const idea = await addIdea(event.id, participantName, participantSessionId, ideaText);
    return NextResponse.json(idea, { status: 201 });
  } catch (error: any) {
    console.error('Error adding idea:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
