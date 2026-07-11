'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function Home() {
  const [code, setCode] = useState('');
  const [appMode, setAppMode] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setAppMode(data.appMode))
      .catch(() => setAppMode('public'));
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim()) {
      router.push(`/e/${code.trim().toUpperCase()}`);
    }
  };


  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md w-full space-y-8 p-6 bg-white rounded-xl shadow-md text-center">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900">Event Demo Planner</h1>
          <p className="mt-2 text-sm text-gray-600">
            Enter your event code to join the ideation session.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <input
            type="text"
            required
            placeholder="Event Code (e.g. ABCD)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="appearance-none rounded-md relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm text-center font-bold tracking-widest uppercase"
          />
          <button
            type="submit"
            className="w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
          >
            Join Event
          </button>
        </form>
        {appMode === 'admin' && (
          <div className="border-t pt-4">
            <Link href="/admin" className="text-xs text-gray-500 hover:underline">
              Admin Dashboard
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
