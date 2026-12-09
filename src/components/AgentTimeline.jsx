const AGENT_CARDS = [
  {
    key: 'mastermind',
    label: 'Mastermind',
    role: 'Strategy & Feasibility',
    badgeClass: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
  },
  {
    key: 'workhorse',
    label: 'Workhorse',
    role: 'Schedule, Budget & Checklist',
    badgeClass: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  },
  {
    key: 'validator',
    label: 'Validator',
    role: 'Deterministic Rules',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  {
    key: 'advocate',
    label: "Devil's Advocate",
    role: 'Audit & Risk Sign-off',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
];

function StatusPill({ status, ms }) {
  if (status === 'running') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-300">
        <span className="h-1.5 w-1.5 animate-ping rounded-full bg-cyan-400" />
        Running
      </span>
    );
  }
  if (status === 'done') {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
        Done{typeof ms === 'number' ? ` · ${ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`}` : ''}
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center rounded-full border border-red-500/40 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-medium text-red-300">
        Error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-800 bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
      Idle
    </span>
  );
}

function EventDot({ status }) {
  if (status === 'running') {
    return <span className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.7)]" />;
  }
  if (status === 'done') {
    return <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-400" />;
  }
  if (status === 'error') {
    return <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-400" />;
  }
  return <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-600" />;
}

export default function AgentTimeline({ events, isRunning }) {
  const latestByAgent = {};
  for (const evt of events) {
    latestByAgent[evt.agent] = evt;
  }

  return (
    <section
      aria-label="Live Agent Timeline"
      className="rounded-2xl border border-slate-800/80 bg-[#111520] p-4 shadow-xl shadow-black/20"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Agent Timeline
          </h2>
          {isRunning && (
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-violet-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" />
              Live stream
            </span>
          )}
        </div>
        <span className="text-xs text-slate-500">{events.length} event(s)</span>
      </div>

      {/* Agent summary cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {AGENT_CARDS.map((card, index) => {
          const latest = latestByAgent[card.key];
          const status = latest?.status || 'idle';
          return (
            <div
              key={card.key}
              className={`rounded-xl border p-3 transition ${
                status === 'running'
                  ? 'border-cyan-500/50 bg-cyan-950/20'
                  : status === 'error'
                    ? 'border-red-500/40 bg-red-950/15'
                    : 'border-slate-800/90 bg-[#0b0e16]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold ${card.badgeClass}`}
                    >
                      {index + 1}
                    </span>
                    <span className="truncate text-sm font-semibold text-slate-100">
                      {card.label}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{card.role}</p>
                </div>
                <StatusPill status={status} ms={latest?.ms} />
              </div>
              {latest?.detail && (
                <p className="mt-2 truncate text-[11px] text-slate-300" title={latest.detail}>
                  {latest.detail}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Real chronological event stream */}
      {events.length > 0 && (
        <div className="mt-4 max-h-52 overflow-y-auto rounded-xl border border-slate-800/80 bg-[#0b0e16] p-3">
          <ol className="space-y-2.5">
            {events.map((evt, idx) => {
              const cardMeta = AGENT_CARDS.find((c) => c.key === evt.agent);
              return (
                <li key={idx} className="flex items-start justify-between gap-3 text-xs">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <EventDot status={evt.status} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-200">
                          {cardMeta?.label || evt.agent}
                        </span>
                        {typeof evt.round === 'number' && evt.round > 0 && (
                          <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">
                            Rev {evt.round}
                          </span>
                        )}
                        <span className="text-slate-300">{evt.message}</span>
                      </div>
                      {evt.detail && (
                        <p className="mt-0.5 text-[11px] text-slate-400">{evt.detail}</p>
                      )}
                    </div>
                  </div>
                  {typeof evt.ms === 'number' && (
                    <span className="shrink-0 font-mono text-[11px] text-slate-500">
                      {evt.ms >= 1000 ? `${(evt.ms / 1000).toFixed(2)}s` : `${evt.ms}ms`}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
