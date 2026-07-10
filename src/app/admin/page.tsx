'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface Event {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'archived';
  createdAt: any;
}

export default function AdminDashboard() {
  const [events, setEvents] = useState<Event[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchEvents();
  }, []);

  async function fetchEvents() {
    try {
      const res = await fetch('/api/events');
      if (!res.ok) throw new Error('Failed to fetch events');
      const data = await res.json();
      setEvents(data);
    } catch (err: any) {
      setError(err.message || 'Error loading events');
    } finally {
      setLoading(false);
    }
  }

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setCreating(true);
    setError('');

    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          code: code.trim() || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create event');
      }

      const newEvent = await res.json();
      setEvents([newEvent, ...events]);
      setName('');
      setCode('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const activeEvents = events.filter((e) => e.status === 'active');
  const archivedEvents = events.filter((e) => e.status === 'archived');

  const formatDate = (createdAt: any) => {
    if (!createdAt) return '';
    const seconds = createdAt._seconds || createdAt.seconds;
    if (seconds) {
      return new Date(seconds * 1000).toLocaleDateString();
    }
    return new Date(createdAt).toLocaleDateString();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900 font-sans">Admin Dashboard</h1>
            <p className="text-sm text-gray-500 mt-1">Manage ideation events and generate demo proposals.</p>
          </div>
          <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wider">
            Admin Mode
          </span>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded-md">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {/* Create Event Form */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Create New Event</h2>
          <form onSubmit={handleCreateEvent} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div className="space-y-1">
              <label htmlFor="eventName" className="block text-sm font-medium text-gray-700">
                Event Name
              </label>
              <input
                type="text"
                id="eventName"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Hackathon 2026"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 outline-none text-gray-800"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="eventCode" className="block text-sm font-medium text-gray-700">
                Custom Code <span className="text-gray-400 font-normal">(Optional, 3-10 chars)</span>
              </label>
              <input
                type="text"
                id="eventCode"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. HACK26"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500 outline-none text-gray-800"
              />
            </div>
            <button
              type="submit"
              disabled={creating || !name.trim()}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 px-4 rounded-md transition duration-150 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Event'}
            </button>
          </form>
        </div>

        {/* Events Lists */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Active Events */}
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-gray-900 flex items-center">
              <span className="h-3 w-3 bg-green-500 rounded-full mr-2"></span>
              Active Events ({activeEvents.length})
            </h2>
            {activeEvents.length === 0 ? (
              <div className="bg-white p-6 rounded-xl border border-gray-200 text-center py-10">
                <p className="text-gray-500">No active events found.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeEvents.map((event) => (
                  <div
                    key={event.id}
                    className="bg-white p-5 rounded-xl border border-gray-200 hover:shadow-md transition flex justify-between items-center"
                  >
                    <div>
                      <h3 className="font-bold text-gray-900">{event.name}</h3>
                      <div className="flex space-x-4 text-xs text-gray-500 mt-1">
                        <span>Code: <strong className="text-blue-600">{event.code}</strong></span>
                        <span>Created: {formatDate(event.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Link
                        href={`/admin/events/${event.id}`}
                        className="bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-1.5 rounded-md text-sm font-medium transition"
                      >
                        Manage
                      </Link>
                      <a
                        href={`/e/${event.code}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-gray-50 hover:bg-gray-100 text-gray-700 px-3 py-1.5 rounded-md text-sm font-medium transition"
                      >
                        Open UI
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Archived Events */}
          <div className="space-y-4">
            <h2 className="text-xl font-bold text-gray-900 flex items-center">
              <span className="h-3 w-3 bg-gray-400 rounded-full mr-2"></span>
              Archived Events ({archivedEvents.length})
            </h2>
            {archivedEvents.length === 0 ? (
              <div className="bg-white p-6 rounded-xl border border-gray-200 text-center py-10">
                <p className="text-gray-500">No archived events found.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {archivedEvents.map((event) => (
                  <div
                    key={event.id}
                    className="bg-white p-5 rounded-xl border border-gray-200 opacity-75 hover:opacity-100 transition flex justify-between items-center"
                  >
                    <div>
                      <h3 className="font-bold text-gray-900">{event.name}</h3>
                      <div className="flex space-x-4 text-xs text-gray-500 mt-1">
                        <span>Code: <strong>{event.code}</strong></span>
                        <span>Created: {formatDate(event.createdAt)}</span>
                      </div>
                    </div>
                    <Link
                      href={`/admin/events/${event.id}`}
                      className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded-md text-sm font-medium transition"
                    >
                      View Details
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
