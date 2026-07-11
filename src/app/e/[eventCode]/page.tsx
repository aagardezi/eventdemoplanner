'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { v4 as uuidv4 } from 'uuid';

interface Category {
  id: string;
  name: string;
  description: string;
  voteCount?: number;
}

interface Vote {
  categoryId: string | null;
}

interface Event {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'archived';
  categories?: Category[];
  userVote?: Vote;
}

interface Idea {
  id: string;
  participantName: string;
  ideaText: string;
  createdAt: any;
  isMine: boolean;
}


export default function ParticipantPage() {
  const params = useParams();
  const eventCode = params.eventCode as string;

  const [mounted, setMounted] = useState(false);
  const [userName, setUserName] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [nameInput, setNameInput] = useState('');
  
  const [event, setEvent] = useState<Event | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [newIdeaText, setNewIdeaText] = useState('');
  const [editingIdeaId, setEditingIdeaId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [votedCategoryId, setVotedCategoryId] = useState<string | null>(null);


  useEffect(() => {
    setMounted(true);
    const storedName = localStorage.getItem('demo_planner_name');
    const storedSession = localStorage.getItem('demo_planner_session');
    
    if (storedName && storedSession) {
      setUserName(storedName);
      setSessionId(storedSession);
    } else {
      const newSession = uuidv4();
      localStorage.setItem('demo_planner_session', newSession);
      setSessionId(newSession);
    }
  }, []);

  useEffect(() => {
    if (!mounted || !eventCode || !sessionId) return;

    fetchEventAndIdeas();

    const interval = setInterval(() => {
      fetchEventAndIdeas(true);
    }, 5000);

    return () => clearInterval(interval);
  }, [mounted, eventCode, sessionId]);

  useEffect(() => {
    if (event?.userVote) {
      setVotedCategoryId(event.userVote.categoryId);
    } else {
      setVotedCategoryId(null);
    }
  }, [event]);

  const fetchEventAndIdeas = async (isPoll = false) => {
    if (!isPoll) setLoading(true);
    try {
      const eventRes = await fetch(`/api/events/${eventCode}?sessionId=${sessionId}`);
      if (!eventRes.ok) {
        throw new Error('Event not found');
      }
      const eventData = await eventRes.json();
      setEvent(eventData);

      if (eventData.categories && eventData.categories.length > 0) {
        setEditingIdeaId(null);
      } else {
        const ideasRes = await fetch(`/api/events/${eventCode}/ideas?sessionId=${sessionId}&myIdeasOnly=true`);
        if (ideasRes.ok) {
          const ideasData = await ideasRes.json();
          setIdeas(ideasData);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load event');
    } finally {
      if (!isPoll) setLoading(false);
    }
  };


  const handleVote = async (categoryId: string | null) => {
    if (!event || !sessionId) return;

    setVotedCategoryId(categoryId);

    try {
      const res = await fetch(`/api/events/${eventCode}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          categoryId,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to cast vote');
      }
      
      fetchEventAndIdeas(true);
    } catch (err: any) {
      alert(err.message);
      setVotedCategoryId(event.userVote?.categoryId || null);
    }
  };

  const handleSaveName = (e: React.FormEvent) => {

    e.preventDefault();
    if (!nameInput.trim()) return;
    localStorage.setItem('demo_planner_name', nameInput.trim());
    setUserName(nameInput.trim());
  };

  const handleSubmitIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIdeaText.trim() || !event) return;

    try {
      const res = await fetch(`/api/events/${eventCode}/ideas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantName: userName,
          participantSessionId: sessionId,
          ideaText: newIdeaText.trim(),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to submit idea');
      }

      setNewIdeaText('');
      fetchEventAndIdeas();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleDeleteIdea = async (ideaId: string) => {
    if (!confirm('Are you sure you want to delete this idea?')) return;

    try {
      const res = await fetch(`/api/events/${eventCode}/ideas/${ideaId}`, {
        method: 'DELETE',
        headers: { 'x-session-id': sessionId },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete idea');
      }

      fetchEventAndIdeas();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleStartEdit = (idea: Idea) => {
    setEditingIdeaId(idea.id);
    setEditingText(idea.ideaText);
  };

  const handleSaveEdit = async (ideaId: string) => {
    if (!editingText.trim()) return;

    try {
      const res = await fetch(`/api/events/${eventCode}/ideas/${ideaId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify({ ideaText: editingText.trim() }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update idea');
      }

      setEditingIdeaId(null);
      fetchEventAndIdeas();
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (!mounted) return null;

  if (loading && !event) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-500 font-medium">Loading event...</div>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-red-500 font-semibold">{error || 'Event not found'}</div>
      </div>
    );
  }

  if (!userName) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full space-y-6 p-6 bg-white rounded-xl shadow-md">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-gray-900">Join Ideation Session</h2>
            <p className="mt-2 text-sm text-gray-600">Please enter your name to participate.</p>
          </div>
          <form onSubmit={handleSaveName} className="space-y-4">
            <input
              type="text"
              required
              placeholder="Your Display Name"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="appearance-none rounded-md relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
            />
            <button
              type="submit"
              className="w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
            >
              Join
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isClosed = event.status === 'archived';

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md mx-auto space-y-6">
        <div className="bg-white p-6 rounded-xl shadow-sm text-center">
          <span className="px-2 py-1 text-xs font-semibold rounded-full bg-indigo-100 text-indigo-800">
            Code: {event.code}
          </span>
          <h1 className="mt-2 text-2xl font-bold text-gray-900">{event.name}</h1>
          <p className="text-xs text-gray-500 mt-1">Logged in as: {userName}</p>
        </div>

        {isClosed && (
          <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-md">
            <div className="flex">
              <div className="ml-3">
                <p className="text-sm text-amber-700 font-medium">
                  This event is closed. Submissions and edits are disabled.
                </p>
              </div>
            </div>
          </div>
        )}

        {!isClosed && (
          event.categories && event.categories.length > 0 ? (
            <div className="bg-white p-6 rounded-xl shadow-sm space-y-4">
              <h2 className="text-xl font-bold text-gray-900">Vote for a Category</h2>
              <p className="text-sm text-gray-500">Select exactly one category that you want to see demoed.</p>
              <div className="space-y-3">
                {event.categories.map((cat) => {
                  const isVoted = votedCategoryId === cat.id;
                  return (
                    <div
                      key={cat.id}
                      onClick={() => handleVote(isVoted ? null : cat.id)}
                      className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                        isVoted
                          ? 'border-indigo-600 bg-indigo-50/50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-semibold text-gray-900">{cat.name}</h3>
                          <p className="text-sm text-gray-600 mt-1">{cat.description}</p>
                        </div>
                        {isVoted && (
                          <span className="bg-indigo-600 text-white text-xs px-2.5 py-1 rounded-full font-medium">
                            Voted
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitIdea} className="bg-white p-6 rounded-xl shadow-sm space-y-4">
              <div>
                <label htmlFor="idea" className="block text-sm font-medium text-gray-700">
                  Submit your Demo Idea
                </label>
                <textarea
                  id="idea"
                  rows={3}
                  maxLength={200}
                  required
                  placeholder="Describe your demo idea (max 200 characters)..."
                  value={newIdeaText}
                  onChange={(e) => setNewIdeaText(e.target.value)}
                  className="mt-1 block w-full p-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm text-gray-900"
                />
                <div className="mt-1 text-right text-xs text-gray-400">
                  {newIdeaText.length}/200
                </div>
              </div>
              <button
                type="submit"
                className="w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                Submit Idea
              </button>
            </form>
          )
        )}


        <div className="space-y-4">
          <h2 className="text-lg font-bold text-gray-900">Your Submitted Ideas</h2>
          {ideas.length === 0 ? (
            <div className="text-center py-8 bg-white rounded-xl shadow-sm text-gray-400 text-sm">
              You haven't submitted any ideas yet.
            </div>
          ) : (
            ideas.map((idea) => (
                <div key={idea.id} className="bg-white p-4 rounded-xl shadow-sm space-y-3">
                  {editingIdeaId === idea.id ? (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        maxLength={200}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="w-full p-2 border border-gray-300 rounded-md sm:text-sm text-gray-900"
                      />
                      <div className="flex justify-end space-x-2">
                        <button
                          onClick={() => setEditingIdeaId(null)}
                          className="px-3 py-1 text-xs border border-gray-300 rounded-md text-gray-600 hover:bg-gray-50"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleSaveEdit(idea.id)}
                          className="px-3 py-1 text-xs bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-gray-800 text-sm">{idea.ideaText}</p>
                      {!isClosed && !event.categories && (
                        <div className="flex justify-end space-x-2 text-xs">
                          <button
                            onClick={() => handleStartEdit(idea)}
                            className="text-indigo-600 hover:text-indigo-900 font-medium"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeleteIdea(idea.id)}
                            className="text-red-600 hover:text-red-900 font-medium"
                          >
                            Delete
                          </button>
                        </div>
                      )}

                    </>
                  )}
                </div>
              ))
          )}
        </div>
      </div>
    </div>
  );
}
