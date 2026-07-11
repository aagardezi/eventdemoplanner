import { db } from './firebase-admin';
import { FieldValue, DocumentSnapshot, Query, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { Event, Idea, Category, Vote } from './types';


// Helper to convert Firestore doc to typed object
const toDoc = <T>(doc: DocumentSnapshot | QueryDocumentSnapshot): T => {
  return { id: doc.id, ...doc.data() } as T;
};

// Events
export const getEventByCode = async (code: string): Promise<Event | null> => {
  const snapshot = await db.collection('events').where('code', '==', code.toUpperCase().trim()).limit(1).get();
  if (snapshot.empty) return null;
  return toDoc<Event>(snapshot.docs[0]);
};

export const getEventById = async (id: string): Promise<Event | null> => {
  const doc = await db.collection('events').doc(id).get();
  if (!doc.exists) return null;
  return toDoc<Event>(doc);
};

export const generateUniqueEventCode = async (): Promise<string> => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  let isUnique = false;
  let attempts = 0;
  
  while (!isUnique && attempts < 10) {
    code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    const existing = await getEventByCode(code);
    if (!existing) {
      isUnique = true;
    }
    attempts++;
  }
  
  if (!isUnique) {
    throw new Error('Failed to generate unique event code');
  }
  
  return code;
};

export const createEvent = async (name: string, code?: string): Promise<Event> => {
  let eventCode = code ? code.toUpperCase().trim() : await generateUniqueEventCode();
  
  if (code) {
    if (!/^[A-Z0-9]{3,10}$/.test(eventCode)) {
      throw new Error('Invalid code format. Must be 3-10 alphanumeric characters.');
    }
    const existing = await getEventByCode(eventCode);
    if (existing) {
      throw new Error('Event code already exists');
    }
  }

  const docRef = db.collection('events').doc();
  const event: Omit<Event, 'id'> = {
    code: eventCode,
    name,
    status: 'active',
    createdAt: FieldValue.serverTimestamp(),
  };
  await docRef.set(event);
  return { id: docRef.id, ...event } as Event;
};

export const listEvents = async (): Promise<Event[]> => {
  const snapshot = await db.collection('events').orderBy('createdAt', 'desc').get();
  return snapshot.docs.map((doc: QueryDocumentSnapshot) => toDoc<Event>(doc));
};

export const archiveEvent = async (eventId: string): Promise<void> => {
  await db.collection('events').doc(eventId).update({
    status: 'archived',
  });
};

// Ideas (Subcollection under Event)
export const addIdea = async (
  eventId: string,
  participantName: string,
  participantSessionId: string,
  ideaText: string
): Promise<Idea> => {
  const docRef = db.collection('events').doc(eventId).collection('ideas').doc();
  const idea: Omit<Idea, 'id'> = {
    eventId,
    participantName,
    participantSessionId,
    ideaText,
    categoryId: null,
    createdAt: FieldValue.serverTimestamp(),
  };
  await docRef.set(idea);
  return { id: docRef.id, ...idea } as Idea;
};

export const listIdeas = async (eventId: string, sessionId?: string): Promise<Idea[]> => {
  let query: Query = db.collection('events').doc(eventId).collection('ideas');
  if (sessionId) {
    query = query.where('participantSessionId', '==', sessionId);
  }
  const snapshot = await query.orderBy('createdAt', 'desc').get();
  return snapshot.docs.map((doc: QueryDocumentSnapshot) => toDoc<Idea>(doc));
};

export const deleteIdea = async (eventId: string, ideaId: string, sessionId: string): Promise<void> => {
  const docRef = db.collection('events').doc(eventId).collection('ideas').doc(ideaId);
  const doc = await docRef.get();
  if (!doc.exists) throw new Error('Idea not found');
  const idea = doc.data() as Idea;
  if (idea.participantSessionId !== sessionId) {
    throw new Error('Unauthorized to delete this idea');
  }
  await docRef.delete();
};

export const updateIdeaText = async (
  eventId: string,
  ideaId: string,
  sessionId: string,
  ideaText: string
): Promise<void> => {
  const docRef = db.collection('events').doc(eventId).collection('ideas').doc(ideaId);
  const doc = await docRef.get();
  if (!doc.exists) throw new Error('Idea not found');
  const idea = doc.data() as Idea;
  if (idea.participantSessionId !== sessionId) {
    throw new Error('Unauthorized to update this idea');
  }
  await docRef.update({ ideaText });
};

// Categories (Subcollection under Event)
export const saveCategories = async (eventId: string, categories: Omit<Category, 'id' | 'eventId'>[]): Promise<Category[]> => {
  const eventRef = db.collection('events').doc(eventId);
  const categoriesRef = eventRef.collection('categories');

  const existingSnapshot = await categoriesRef.get();
  const batch = db.batch();
  existingSnapshot.docs.forEach((doc: QueryDocumentSnapshot) => {
    batch.delete(doc.ref);
  });
  await batch.commit();

  // Delete existing votes as well
  const votesSnapshot = await eventRef.collection('votes').get();
  const votesBatch = db.batch();
  votesSnapshot.docs.forEach((doc) => {
    votesBatch.delete(doc.ref);
  });
  await votesBatch.commit();

  const ideasSnapshot = await eventRef.collection('ideas').get();
  const ideasBatch = db.batch();
  ideasSnapshot.docs.forEach((doc: QueryDocumentSnapshot) => {
    ideasBatch.update(doc.ref, { categoryId: null });
  });
  await ideasBatch.commit();

  const savedCategories: Category[] = [];
  const saveBatch = db.batch();
  categories.forEach(cat => {
    const docRef = categoriesRef.doc();
    const newCat: Category = {
      id: docRef.id,
      eventId,
      name: cat.name,
      description: cat.description,
      consolidatedDemo: cat.consolidatedDemo || null,
      voteCount: 0,
    };
    saveBatch.set(docRef, newCat);
    savedCategories.push(newCat);
  });
  await saveBatch.commit();
  return savedCategories;
};


export const saveGroupedCategories = async (
  eventId: string,
  groups: { name: string; description: string; ideaIds: string[] }[]
): Promise<Category[]> => {
  const eventRef = db.collection('events').doc(eventId);
  const categoriesRef = eventRef.collection('categories');
  const ideasRef = eventRef.collection('ideas');

  const batch = db.batch();

  // 1. Delete existing categories
  const existingCats = await categoriesRef.get();
  existingCats.docs.forEach(doc => {
    batch.delete(doc.ref);
  });

  // Delete existing votes
  const existingVotes = await eventRef.collection('votes').get();
  existingVotes.docs.forEach(doc => {
    batch.delete(doc.ref);
  });

  // 2. Set all ideas categoryId to null
  const ideasSnapshot = await ideasRef.get();
  ideasSnapshot.docs.forEach(doc => {
    batch.update(doc.ref, { categoryId: null });
  });

  const savedCategories: Category[] = [];

  // 3. Save new categories and update assigned ideas
  groups.forEach(group => {
    const docRef = categoriesRef.doc();
    const newCat: Category = {
      id: docRef.id,
      eventId,
      name: group.name,
      description: group.description,
      consolidatedDemo: null,
      voteCount: 0,
    };
    batch.set(docRef, newCat);
    savedCategories.push(newCat);


    if (group.ideaIds && Array.isArray(group.ideaIds)) {
      group.ideaIds.forEach(ideaId => {
        const ideaRef = ideasRef.doc(ideaId);
        batch.update(ideaRef, { categoryId: docRef.id });
      });
    }
  });

  await batch.commit();
  return savedCategories;
};

export const saveCategoryTweaks = async (
  eventId: string,
  categories: { id: string; name?: string; description?: string }[],
  assignments: { ideaId: string; categoryId: string | null }[]
): Promise<void> => {
  const eventRef = db.collection('events').doc(eventId);
  const categoriesRef = eventRef.collection('categories');
  const ideasRef = eventRef.collection('ideas');

  const batch = db.batch();

  if (categories && Array.isArray(categories)) {
    categories.forEach(cat => {
      if (cat.id) {
        const catRef = categoriesRef.doc(cat.id);
        const updates: any = {};
        if (cat.name !== undefined) updates.name = cat.name;
        if (cat.description !== undefined) updates.description = cat.description;
        if (Object.keys(updates).length > 0) {
          batch.update(catRef, updates);
        }
      }
    });
  }

  if (assignments && Array.isArray(assignments)) {
    assignments.forEach(assign => {
      if (assign.ideaId) {
        const ideaRef = ideasRef.doc(assign.ideaId);
        batch.update(ideaRef, { categoryId: assign.categoryId });
      }
    });
  }

  await batch.commit();
};

export const getCategories = async (eventId: string): Promise<Category[]> => {
  const snapshot = await db.collection('events').doc(eventId).collection('categories').get();
  return snapshot.docs.map((doc: QueryDocumentSnapshot) => toDoc<Category>(doc));
};

export const updateCategory = async (eventId: string, categoryId: string, updates: Partial<Category>): Promise<void> => {
  await db.collection('events').doc(eventId).collection('categories').doc(categoryId).update(updates);
};

export const assignIdeaToCategory = async (eventId: string, ideaId: string, categoryId: string | null): Promise<void> => {
  await db.collection('events').doc(eventId).collection('ideas').doc(ideaId).update({
    categoryId,
  });
};

// Voting
export const castVote = async (
  eventId: string,
  sessionId: string,
  categoryId: string | null
): Promise<void> => {
  const eventRef = db.collection('events').doc(eventId);
  const voteRef = eventRef.collection('votes').doc(sessionId);
  
  await db.runTransaction(async (transaction) => {
    const voteDoc = await transaction.get(voteRef);
    const oldVote = voteDoc.exists ? (voteDoc.data() as Vote) : null;
    const oldCategoryId = oldVote ? oldVote.categoryId : null;

    // If vote is not changing, do nothing
    if (oldCategoryId === categoryId) {
      return;
    }

    // Retract old vote if it existed
    if (oldCategoryId) {
      const oldCatRef = eventRef.collection('categories').doc(oldCategoryId);
      const oldCatDoc = await transaction.get(oldCatRef);
      if (oldCatDoc.exists) {
        const currentCount = oldCatDoc.data()?.voteCount || 0;
        transaction.update(oldCatRef, { voteCount: Math.max(0, currentCount - 1) });
      }
    }

    // Cast new vote if categoryId is not null
    if (categoryId) {
      const newCatRef = eventRef.collection('categories').doc(categoryId);
      const newCatDoc = await transaction.get(newCatRef);
      if (!newCatDoc.exists) {
        throw new Error('Category not found');
      }
      const currentCount = newCatDoc.data()?.voteCount || 0;
      transaction.update(newCatRef, { voteCount: currentCount + 1 });

      // Save/Update vote document
      const voteData: Vote = {
        sessionId,
        eventId,
        categoryId,
        votedAt: FieldValue.serverTimestamp(),
      };
      transaction.set(voteRef, voteData);
    } else {
      // Retracting vote, delete vote document
      transaction.delete(voteRef);
    }
  });
};

export const getParticipantVote = async (eventId: string, sessionId: string): Promise<Vote | null> => {
  const doc = await db.collection('events').doc(eventId).collection('votes').doc(sessionId).get();
  if (!doc.exists) return null;
  return toDoc<Vote>(doc);
};

