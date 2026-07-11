import { NextResponse } from 'next/server';
import { getEventById, saveCategoryTweaks, getCategories } from '@/lib/db';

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

    const categories = await getCategories(eventId);
    return NextResponse.json(categories);
  } catch (error: any) {
    console.error('Error fetching categories:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId } = await params;
    const event = await getEventById(eventId);
    if (!event) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    const { categories, assignments, reassignments } = await request.json();

    // Support both parameter formats to be safe
    const finalAssignments = assignments || reassignments || [];

    await saveCategoryTweaks(eventId, categories || [], finalAssignments);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error saving category tweaks:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
