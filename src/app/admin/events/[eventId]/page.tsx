'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

interface Event {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'archived';
}

interface Stats {
  totalIdeas: number;
  totalParticipants: number;
}

interface Idea {
  id: string;
  ideaText: string;
  participantName: string;
  participantSessionId: string;
  categoryId: string | null;
}

interface ConsolidatedDemo {
  title: string;
  description: string;
  antigravityPrompt: string;
  status: 'pending' | 'generating' | 'completed';
}

interface Category {
  id: string;
  name: string;
  description: string;
  consolidatedDemo: ConsolidatedDemo | null;
  voteCount?: number;
}


export default function AdminEventPage() {
  const params = useParams();
  const router = useRouter();
  const eventId = params.eventId as string;

  const [event, setEvent] = useState<Event | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [groupingLoading, setGroupingLoading] = useState(false);
  const [archivingLoading, setArchivingLoading] = useState(false);

  // Consolidation loading state per category
  const [consolidatingIds, setConsolidatingIds] = useState<string[]>([]);

  // Pending tweaks
  const [localAssignments, setLocalAssignments] = useState<{ [ideaId: string]: string | null }>({});
  const [localCategories, setLocalCategories] = useState<{ [catId: string]: { name: string; description: string } }>({});
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');

  const [hasChanges, setHasChanges] = useState(false);
  const [savingChanges, setSavingChanges] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  const pollingInterval = useRef<any>(null);
  const ideasPollingInterval = useRef<any>(null);

  useEffect(() => {
    if (eventId) {
      initData();
    }
    return () => {
      if (pollingInterval.current) clearInterval(pollingInterval.current);
      if (ideasPollingInterval.current) clearInterval(ideasPollingInterval.current);
    };
  }, [eventId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
  }, []);

  const publicJoinUrl = isMounted && event?.code
    ? `${window.location.origin.replace('demo-planner-admin', 'demo-planner-public')}/e/${event.code}`
    : '';

  // Track if there are unsaved changes
  useEffect(() => {
    const hasAssignChanges = Object.keys(localAssignments).length > 0;
    const hasCatChanges = Object.keys(localCategories).length > 0;
    setHasChanges(hasAssignChanges || hasCatChanges);
  }, [localAssignments, localCategories]);

  async function initData() {
    setLoading(true);
    try {
      const eventData = await fetchEventAndStats();
      if (eventData && eventData.code) {
        await Promise.all([fetchIdeas(eventData.code, true), fetchCategories()]);
        if (eventData.status === 'active') {
          startLivePolling(eventData.code);
        } else {
          stopLivePolling();
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load event data');
    } finally {
      setLoading(false);
    }
  }

  async function fetchEventAndStats() {
    const res = await fetch(`/api/admin/events/${eventId}`);
    if (!res.ok) throw new Error('Failed to fetch event details');
    const data = await res.json();
    setEvent(data.event);
    setStats(data.stats);
    return data.event;
  }

  async function fetchIdeas(code: string, clearOverrides = false) {
    const res = await fetch(`/api/events/${code}/ideas`);
    if (!res.ok) throw new Error('Failed to fetch ideas');
    const data = await res.json();
    setIdeas(data);
    
    if (clearOverrides) {
      setLocalAssignments({}); // Clear local overrides
    }
  }

  async function fetchCategories() {
    const res = await fetch(`/api/admin/events/${eventId}/categories`);
    if (!res.ok) throw new Error('Failed to fetch categories');
    const data = await res.json();
    const sorted = (data as Category[]).sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0));
    setCategories(sorted);
    setLocalCategories({}); // Clear local overrides
    
    // Check if any category is 'generating' to start polling
    const isAnyGenerating = data.some((c: Category) => c.consolidatedDemo?.status === 'generating');
    if (isAnyGenerating) {
      startPolling();
    } else {
      stopPolling();
    }
  }

  const startPolling = () => {
    if (pollingInterval.current) return;
    pollingInterval.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/admin/events/${eventId}/categories`);
        if (res.ok) {
          const data = await res.json();
          const sorted = (data as Category[]).sort((a, b) => (b.voteCount || 0) - (a.voteCount || 0));
          setCategories(sorted);
          const stillGenerating = data.some((c: Category) => c.consolidatedDemo?.status === 'generating');
          if (!stillGenerating) {
            stopPolling();
          }
        }
      } catch (err) {
        console.error('Polling error:', err);
      }
    }, 3000); // Poll every 3 seconds
  };

  const stopPolling = () => {
    if (pollingInterval.current) {
      clearInterval(pollingInterval.current);
      pollingInterval.current = null;
    }
  };

  const startLivePolling = (code: string) => {
    if (ideasPollingInterval.current) return;
    ideasPollingInterval.current = setInterval(async () => {
      try {
        await Promise.all([fetchIdeas(code, false), fetchCategories()]);
      } catch (err) {
        console.error('Live polling error:', err);
      }
    }, 5000); // Poll every 5 seconds
  };

  const stopLivePolling = () => {
    if (ideasPollingInterval.current) {
      clearInterval(ideasPollingInterval.current);
      ideasPollingInterval.current = null;
    }
  };


  const handleArchive = async () => {
    if (!confirm('Are you sure you want to archive this event? Submissions will be closed.')) return;
    setArchivingLoading(true);
    try {
      const res = await fetch(`/api/admin/events/${eventId}/archive`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to archive event');
      if (event) setEvent({ ...event, status: 'archived' });
      stopLivePolling();

    } catch (err: any) {
      alert(err.message);
    } finally {
      setArchivingLoading(false);
    }
  };

  const handleGroupIdeas = async () => {
    setGroupingLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/events/${eventId}/group`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to group ideas');
      await initData(); // Reload all
    } catch (err: any) {
      setError(err.message || 'Error grouping ideas');
    } finally {
      setGroupingLoading(false);
    }
  };

  const handleMoveIdea = (ideaId: string, targetCategoryId: string) => {
    const originalCategoryId = ideas.find((i) => i.id === ideaId)?.categoryId || null;
    const resolvedTarget = targetCategoryId === 'unassigned' ? null : targetCategoryId;

    if (resolvedTarget === originalCategoryId) {
      const updated = { ...localAssignments };
      delete updated[ideaId];
      setLocalAssignments(updated);
    } else {
      setLocalAssignments({ ...localAssignments, [ideaId]: resolvedTarget });
    }
  };

  const startEditCategory = (cat: Category) => {
    setEditingCategoryId(cat.id);
    const local = localCategories[cat.id] || { name: cat.name, description: cat.description };
    setEditCatName(local.name);
    setEditCatDesc(local.description);
  };

  const handleSaveLocalCategory = (catId: string) => {
    const original = categories.find((c) => c.id === catId);
    if (!original) return;

    if (editCatName.trim() === original.name && editCatDesc.trim() === original.description) {
      const updated = { ...localCategories };
      delete updated[catId];
      setLocalCategories(updated);
    } else {
      setLocalCategories({
        ...localCategories,
        [catId]: { name: editCatName.trim(), description: editCatDesc.trim() },
      });
    }
    setEditingCategoryId(null);
  };

  const handleSaveChanges = async () => {
    setSavingChanges(true);
    try {
      const categoriesPayload = Object.entries(localCategories).map(([id, val]) => ({
        id,
        name: val.name,
        description: val.description,
      }));

      const assignmentsPayload = Object.entries(localAssignments).map(([ideaId, categoryId]) => ({
        ideaId,
        categoryId,
      }));

      const res = await fetch(`/api/admin/events/${eventId}/categories`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categories: categoriesPayload,
          assignments: assignmentsPayload,
        }),
      });

      if (!res.ok) throw new Error('Failed to save changes');

      // Refresh
      if (event) {
        await Promise.all([fetchIdeas(event.code), fetchCategories()]);
      }
      setLocalAssignments({});
      setLocalCategories({});
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSavingChanges(false);
    }
  };

  const handleConsolidate = async (categoryId: string) => {
    setConsolidatingIds([...consolidatingIds, categoryId]);
    try {
      const res = await fetch(`/api/admin/events/${eventId}/consolidate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to consolidate');
      }

      // Start polling to check status
      startPolling();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setConsolidatingIds(consolidatingIds.filter((id) => id !== categoryId));
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    alert('Copied to clipboard!');
  };

  // Helper to get ideas for a category, taking into account local overrides
  const getCategoryIdeas = (catId: string | null) => {
    return ideas.filter((idea) => {
      const currentCatId = idea.id in localAssignments ? localAssignments[idea.id] : idea.categoryId;
      return currentCatId === catId;
    });
  };

  const getCategoryName = (catId: string | null) => {
    if (!catId) return 'Unassigned';
    const local = localCategories[catId];
    if (local) return local.name;
    return categories.find((c) => c.id === catId)?.name || 'Unknown';
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center p-6 bg-white rounded-xl shadow-md">
          <h1 className="text-xl font-bold text-red-600">Event Not Found</h1>
          <Link href="/admin" className="text-blue-600 hover:underline mt-4 block">Back to Dashboard</Link>
        </div>
      </div>
    );
  }

  const totalIdeas = ideas.length;
  const totalParticipants = new Set(ideas.map((i) => i.participantSessionId)).size;

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Navigation */}
      <nav className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div className="flex items-center space-x-4">
            <Link href="/admin" className="text-gray-500 hover:text-gray-700 text-sm font-medium">
              &larr; Dashboard
            </Link>
            <span className="text-gray-300">|</span>
            <h1 className="text-lg font-bold text-gray-900">{event.name}</h1>
          </div>
          <div className="flex items-center space-x-3">
            {event.status === 'active' && (
              <button
                onClick={handleArchive}
                disabled={archivingLoading}
                className="bg-red-50 hover:bg-red-100 text-red-700 px-4 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50"
              >
                {archivingLoading ? 'Archiving...' : 'Archive Event'}
              </button>
            )}
            <span className={`px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
              event.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
            }`}>
              {event.status}
            </span>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-8">
        {error && (
          <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded-md">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {/* Info & Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between">
            <div>
              <span className="text-xs text-gray-400 uppercase font-semibold">Participant Access Code</span>
              <div className="text-3xl font-extrabold text-blue-600 font-mono mt-1 tracking-wider">{event.code}</div>
            </div>
            <div className="flex flex-col space-y-2 mt-4">
              <a
                href={publicJoinUrl || `/e/${event.code}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-blue-500 hover:underline block"
              >
                Open Participant Join Link &rarr;
              </a>
              <button
                onClick={() => setShowQrModal(true)}
                className="text-sm text-blue-500 hover:underline text-left block cursor-pointer"
              >
                Show QR Code &rarr;
              </button>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <span className="text-xs text-gray-400 uppercase font-semibold">Total Ideas Submitted</span>
            <div className="text-3xl font-extrabold text-gray-900 mt-1">{totalIdeas}</div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
            <span className="text-xs text-gray-400 uppercase font-semibold">Active Participants</span>
            <div className="text-3xl font-extrabold text-gray-900 mt-1">{totalParticipants}</div>
          </div>
        </div>

        {/* Grouping Actions */}
        {event.status === 'active' && (
          <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
            <div>
              <h2 className="font-bold text-gray-900">Grouping Phase</h2>
              <p className="text-xs text-gray-500 mt-0.5">Use Gemini to categorize ideas, then review and tweak assignments.</p>
            </div>
            <div className="flex space-x-3">
              <button
                onClick={handleGroupIdeas}
                disabled={groupingLoading || ideas.length === 0}
                className="bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 px-4 rounded-lg text-sm transition disabled:opacity-50"
              >
                {groupingLoading ? 'Grouping with Gemini...' : 'Group Ideas with Gemini'}
              </button>
              {hasChanges && (
                <button
                  onClick={handleSaveChanges}
                  disabled={savingChanges}
                  className="bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg text-sm transition disabled:opacity-50"
                >
                  {savingChanges ? 'Saving...' : 'Save Category Tweaks'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Workspace: Categories and Ideas */}
        <div className="space-y-6">
          <h2 className="text-2xl font-bold text-gray-900">Categories & Idea Board</h2>
          
          {categories.length === 0 ? (
            <div className="space-y-6">
              <div className="bg-white p-12 text-center border rounded-2xl border-dashed border-gray-300">
                <p className="text-gray-500 mb-2">No categories generated yet.</p>
                {event.status === 'active' && ideas.length > 0 && (
                  <button
                    onClick={handleGroupIdeas}
                    disabled={groupingLoading}
                    className="text-purple-600 hover:underline font-medium text-sm"
                  >
                    Click "Group Ideas with Gemini" above to start.
                  </button>
                )}
              </div>

              {ideas.length > 0 && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 space-y-4">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">Submitted Ideas ({ideas.length})</h3>
                    <p className="text-xs text-gray-500">Raw ideas submitted by participants for this event.</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {ideas.map((idea) => (
                      <div key={idea.id} className="p-4 bg-gray-50 rounded-xl border border-gray-100 space-y-1">
                        <p className="text-sm text-gray-800 leading-snug">{idea.ideaText}</p>
                        <div className="text-xs text-gray-400">By {idea.participantName}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Category Cards */}
              <div className="space-y-6">
                {categories.map((cat) => {
                  const catIdeas = getCategoryIdeas(cat.id);
                  const isEditing = editingCategoryId === cat.id;
                  const localCat = localCategories[cat.id] || { name: cat.name, description: cat.description };
                  const isConsolidating = consolidatingIds.includes(cat.id) || cat.consolidatedDemo?.status === 'generating';

                  return (
                    <div key={cat.id} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                      {/* Category Header */}
                      <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-start">
                        {isEditing ? (
                          <div className="w-full space-y-2">
                            <input
                              type="text"
                              value={editCatName}
                              onChange={(e) => setEditCatName(e.target.value)}
                              className="w-full px-2 py-1 border rounded text-lg font-bold text-gray-900 outline-none focus:ring-1 focus:ring-blue-500"
                            />
                            <textarea
                              value={editCatDesc}
                              onChange={(e) => setEditCatDesc(e.target.value)}
                              className="w-full px-2 py-1 border rounded text-sm text-gray-600 outline-none focus:ring-1 focus:ring-blue-500"
                              rows={2}
                            />
                            <div className="flex justify-end space-x-2">
                              <button
                                onClick={() => setEditingCategoryId(null)}
                                className="px-2.5 py-1 text-xs border rounded text-gray-600 hover:bg-gray-100"
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => handleSaveLocalCategory(cat.id)}
                                className="px-2.5 py-1 text-xs bg-blue-600 text-white rounded hover:bg-blue-700"
                              >
                                Done
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="space-y-1 pr-4">
                              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                {localCat.name}
                                <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded-full font-semibold">
                                  {cat.voteCount || 0} {cat.voteCount === 1 ? 'vote' : 'votes'}
                                </span>
                                {localCategories[cat.id] && (
                                  <span className="ml-2 text-xs font-normal text-amber-600 italic">(Unsaved changes)</span>
                                )}
                              </h3>
                              <p className="text-sm text-gray-500 leading-snug">{localCat.description}</p>
                            </div>

                            {event.status === 'active' && (
                              <button
                                onClick={() => startEditCategory(cat)}
                                className="text-xs text-blue-600 hover:underline font-medium mt-1 flex-shrink-0"
                              >
                                Edit Details
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {/* Category Content: Ideas inside */}
                      <div className="p-6 space-y-4">
                        <div className="space-y-3">
                          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Assigned Ideas ({catIdeas.length})</h4>
                          {catIdeas.length === 0 ? (
                            <p className="text-sm text-gray-400 italic">No ideas in this category.</p>
                          ) : (
                            <div className="space-y-2">
                              {catIdeas.map((idea) => (
                                <div key={idea.id} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex justify-between items-start space-x-3">
                                  <div className="space-y-1">
                                    <p className="text-sm text-gray-800 leading-snug">{idea.ideaText}</p>
                                    <span className="text-xs text-gray-400">By {idea.participantName}</span>
                                  </div>
                                  
                                  {event.status === 'active' && (
                                    <select
                                      value={idea.id in localAssignments ? (localAssignments[idea.id] || 'unassigned') : (idea.categoryId || 'unassigned')}
                                      onChange={(e) => handleMoveIdea(idea.id, e.target.value)}
                                      className="text-xs border rounded px-1.5 py-1 bg-white text-gray-600 outline-none"
                                    >
                                      <option value={cat.id}>Keep here</option>
                                      <option value="unassigned">Move to Unassigned</option>
                                      {categories.filter(c => c.id !== cat.id).map(otherCat => (
                                        <option key={otherCat.id} value={otherCat.id}>
                                          Move to {otherCat.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Consolidation Section */}
                        <div className="border-t pt-4 mt-6 border-gray-100 space-y-4">
                          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Demo Proposal</h4>
                          
                          {isConsolidating ? (
                            <div className="flex items-center space-x-2 py-4 text-sm text-purple-600">
                              <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-purple-500"></div>
                              <span>Gemini is generating proposal...</span>
                            </div>
                          ) : cat.consolidatedDemo?.status === 'completed' ? (
                            <div className="space-y-3 bg-purple-50/50 p-4 rounded-xl border border-purple-100">
                              <div>
                                <span className="text-xs text-purple-400 font-semibold uppercase">Title</span>
                                <h5 className="font-bold text-gray-900 text-sm mt-0.5">{cat.consolidatedDemo.title}</h5>
                              </div>
                              <div>
                                <span className="text-xs text-purple-400 font-semibold uppercase">Description</span>
                                <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">{cat.consolidatedDemo.description}</p>
                              </div>
                              <div className="space-y-1">
                                <div className="flex justify-between items-center">
                                  <span className="text-xs text-purple-400 font-semibold uppercase">Antigravity Prompt</span>
                                  <button
                                    onClick={() => copyToClipboard(cat.consolidatedDemo!.antigravityPrompt)}
                                    className="text-xs text-purple-700 hover:underline font-medium"
                                  >
                                    Copy Prompt
                                  </button>
                                </div>
                                <pre className="text-[10px] bg-white p-3 rounded-lg border border-purple-100 overflow-x-auto max-h-40 font-mono text-gray-700 leading-relaxed whitespace-pre-wrap">
                                  {cat.consolidatedDemo.antigravityPrompt}
                                </pre>
                              </div>
                              {event.status === 'active' && (
                                <button
                                  onClick={() => handleConsolidate(cat.id)}
                                  className="w-full mt-2 bg-purple-100 hover:bg-purple-200 text-purple-800 text-xs font-semibold py-2 rounded-lg transition"
                                >
                                  Regenerate Proposal
                                </button>
                              )}
                            </div>
                          ) : (
                            event.status === 'active' && (
                              <button
                                onClick={() => handleConsolidate(cat.id)}
                                disabled={catIdeas.length === 0}
                                className="w-full bg-purple-600 hover:bg-purple-700 text-white font-medium py-2 rounded-lg text-sm transition disabled:opacity-50"
                              >
                                Generate Demo Proposal with Gemini
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Unassigned Ideas Side panel */}
              <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 self-start space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Unassigned Ideas</h3>
                  <p className="text-xs text-gray-500">Ideas that were moved out of categories or not yet categorized.</p>
                </div>
                
                {getCategoryIdeas(null).length === 0 ? (
                  <p className="text-sm text-gray-400 italic py-6 text-center border border-dashed rounded-xl">No unassigned ideas.</p>
                ) : (
                  <div className="space-y-2">
                    {getCategoryIdeas(null).map((idea) => (
                      <div key={idea.id} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex justify-between items-start space-x-3">
                        <div className="space-y-1">
                          <p className="text-sm text-gray-800 leading-snug">{idea.ideaText}</p>
                          <span className="text-xs text-gray-400">By {idea.participantName}</span>
                        </div>
                        {event.status === 'active' && (
                          <select
                            value="unassigned"
                            onChange={(e) => handleMoveIdea(idea.id, e.target.value)}
                            className="text-xs border rounded px-1.5 py-1 bg-white text-gray-600 outline-none"
                          >
                            <option value="unassigned">Unassigned</option>
                            {categories.map(cat => (
                              <option key={cat.id} value={cat.id}>
                                Assign to {cat.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {showQrModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-2xl max-w-sm w-full mx-4 relative flex flex-col items-center shadow-xl">
            <button
              onClick={() => setShowQrModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 text-2xl font-bold transition cursor-pointer"
            >
              &times;
            </button>
            <h3 className="text-lg font-bold text-gray-900 mb-4">Participant QR Code</h3>
            
            <div className="w-64 h-64 bg-gray-50 flex items-center justify-center mb-4 border border-gray-100 rounded-xl overflow-hidden">
              {publicJoinUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(publicJoinUrl)}`}
                  alt="Participant Join QR Code"
                  className="w-full h-full p-2"
                />
              ) : (
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></div>
              )}
            </div>

            <p className="text-xs text-gray-500 break-all text-center mb-4 font-mono select-all max-w-[280px]">
              {publicJoinUrl}
            </p>

            <div className="text-2xl font-bold font-mono tracking-widest bg-gray-100 text-gray-800 px-6 py-2 rounded-xl border border-gray-200">
              {event.code}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
