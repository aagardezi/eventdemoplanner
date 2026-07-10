import { NextResponse } from 'next/server';
import { getEventById } from '@/lib/db';

import { listIdeas } from '@/lib/db';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId } = await params;
    const event = await getEventById(eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    
    const ideas = await listIdeas(eventId);
    const totalIdeas = ideas.length;
    const participantSessions = new Set(ideas.map(i => i.participantSessionId));
    const totalParticipants = participantSessions.size;

    return NextResponse.json({
      event,
      stats: {
        totalIdeas,
        totalParticipants,
      }
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
