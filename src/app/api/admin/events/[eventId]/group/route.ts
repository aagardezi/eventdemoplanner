import { NextResponse } from 'next/server';
import { getEventById, listIdeas, saveGroupedCategories } from '@/lib/db';
import { groupIdeas } from '@/lib/gemini';

export async function POST(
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
    if (ideas.length === 0) {
      return NextResponse.json({ error: 'No ideas to group' }, { status: 400 });
    }

    const formattedIdeas = ideas.map(idea => ({
      id: idea.id,
      text: idea.ideaText,
    }));

    const groups = await groupIdeas(formattedIdeas);

    const savedCategories = await saveGroupedCategories(eventId, groups);

    return NextResponse.json(savedCategories);
  } catch (error: any) {
    console.error('Error grouping ideas:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
