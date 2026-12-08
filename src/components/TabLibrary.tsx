'use client';

import Link from 'next/link';
import { useTransition } from 'react';
import { deleteTabAction } from '@/application/tabs/tab.actions';
import { getTuning } from '@/domain/music/tuning';
import { isMeasureEmpty, renderTab } from '@/domain/tab/tab';
import type { TabSheet } from '@/domain/tab/types';

const PREVIEW_MEASURES = 2;

export function TabLibrary({ tabs }: { tabs: TabSheet[] }) {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-10 bg-zinc-950/90 backdrop-blur border-b border-zinc-800">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-3">
          <Link href="/" className="text-zinc-500 hover:text-zinc-300 transition-colors text-sm">
            ← Songs
          </Link>
          <h1 className="text-lg font-bold text-zinc-100 flex-1">Tabs</h1>
          <Link
            href="/tabs/new"
            className="px-4 py-2 rounded-xl shrink-0 bg-amber-500 text-zinc-950
              text-sm font-semibold hover:bg-amber-400 transition-colors touch-manipulation"
          >
            + New tab
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {tabs.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="space-y-3">
            {tabs.map((tab) => <TabCard key={tab.id} tab={tab} />)}
          </div>
        )}
      </main>
    </div>
  );
}

// ─── Tab card ─────────────────────────────────────────────────────────────────

function TabCard({ tab }: { tab: TabSheet }) {
  const [pending, startTransition] = useTransition();
  const tuning  = getTuning(tab.tuningId);
  const preview = tab.measures.slice(0, PREVIEW_MEASURES);

  const handleDelete = () => {
    if (!confirm(`Delete tab "${tab.title}"?`)) return;
    startTransition(async () => {
      await deleteTabAction(tab.id);
    });
  };

  return (
    <div className={[
      'rounded-2xl border border-zinc-800 bg-zinc-900 p-4 transition-opacity',
      pending ? 'opacity-50' : '',
    ].join(' ')}>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-semibold text-zinc-100 truncate">{tab.title}</h2>
          <p className="text-xs text-zinc-500 mt-0.5 truncate">
            {tab.artist && <>{tab.artist}<span className="text-zinc-600"> · </span></>}
            {tuning.name}
            <span className="text-zinc-600"> · </span>
            <span className="tabular-nums">
              {tab.measures.length} measure{tab.measures.length === 1 ? '' : 's'}
            </span>
            {tab.youtubeUrl && <><span className="text-zinc-600"> · </span>video</>}
            {tab.cuePoints.length > 0 && (
              <>
                <span className="text-zinc-600"> · </span>
                <span className="tabular-nums">
                  {tab.cuePoints.length} cue{tab.cuePoints.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDelete}
            disabled={pending}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-500
              hover:text-red-400 hover:bg-red-950/40 disabled:opacity-40 transition-colors"
          >
            Delete
          </button>
          <Link
            href={`/tabs/${tab.id}/edit`}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-400
              hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            Edit
          </Link>
          <Link
            href={`/tabs/${tab.id}`}
            className="px-4 py-1.5 rounded-lg bg-amber-500 text-zinc-950
              text-xs font-semibold hover:bg-amber-400 transition-colors touch-manipulation"
          >
            Play
          </Link>
        </div>
      </div>

      {!preview.every(isMeasureEmpty) && (
        <pre className="mt-3 overflow-x-auto font-mono text-[11px] leading-4 text-zinc-500">
          {renderTab(preview, tuning)}
        </pre>
      )}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-3 py-20 text-center">
      <p className="text-zinc-400">No tabs yet.</p>
      <p className="text-sm text-zinc-600 max-w-sm">
        Write riffs and solos measure by measure, then copy them out as plain-text tab.
      </p>
      <Link
        href="/tabs/new"
        className="mt-2 px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950
          text-sm font-semibold hover:bg-amber-400 transition-colors"
      >
        Write your first tab
      </Link>
    </div>
  );
}
