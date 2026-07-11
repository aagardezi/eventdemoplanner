export interface Event {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'archived';
  createdAt: any; // Firestore Timestamp
}

export interface Idea {
  id: string;
  eventId: string;
  participantName: string;
  participantSessionId: string;
  ideaText: string;
  categoryId: string | null;
  createdAt: any; // Firestore Timestamp
}

export interface ConsolidatedDemo {
  title: string;
  description: string;
  antigravityPrompt: string;
  status: 'pending' | 'generating' | 'completed';
}

export interface Category {
  id: string;
  eventId: string;
  name: string;
  description: string;
  consolidatedDemo: ConsolidatedDemo | null;
  voteCount?: number;
}

export interface Vote {
  sessionId: string;
  eventId: string;
  categoryId: string | null;
  votedAt: any; // Firestore Timestamp
}

