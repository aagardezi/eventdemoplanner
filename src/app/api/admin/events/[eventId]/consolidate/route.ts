import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase-admin';
import { listIdeas, updateCategory } from '@/lib/db';
import { consolidateCategory } from '@/lib/gemini';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const { eventId } = await params;
    const { categoryId } = await request.json();

    if (!categoryId) {
      return NextResponse.json({ error: 'Missing categoryId' }, { status: 400 });
    }

    // Fetch category inline
    const catDoc = await db
      .collection('events')
      .doc(eventId)
      .collection('categories')
      .doc(categoryId)
      .get();

    if (!catDoc.exists) {
      return NextResponse.json({ error: 'Category not found' }, { status: 404 });
    }

    const category = catDoc.data();
    if (!category) {
      return NextResponse.json({ error: 'Category data is empty' }, { status: 404 });
    }

    // Get ideas in this category
    const ideas = await listIdeas(eventId);
    const catIdeas = ideas.filter(idea => idea.categoryId === categoryId);

    if (catIdeas.length === 0) {
      return NextResponse.json({ error: 'No ideas in this category to consolidate' }, { status: 400 });
    }

    // Set status to generating (optional, but good practice if we want to show it in DB)
    await updateCategory(eventId, categoryId, {
      consolidatedDemo: {
        title: category.consolidatedDemo?.title || '',
        description: category.consolidatedDemo?.description || '',
        antigravityPrompt: category.consolidatedDemo?.antigravityPrompt || '',
        status: 'generating',
      },
    });

    const proposal = await consolidateCategory(
      category.name,
      category.description,
      catIdeas.map(idea => idea.ideaText)
    );

    const consolidatedDemo = {
      title: proposal.title,
      description: proposal.description,
      antigravityPrompt: proposal.antigravityPrompt,
      status: 'completed' as const,
    };

    await updateCategory(eventId, categoryId, {
      consolidatedDemo,
    });

    return NextResponse.json(consolidatedDemo);
  } catch (error: any) {
    console.error('Error consolidating category:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
