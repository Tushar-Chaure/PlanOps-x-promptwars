const AGENT_META = [
  {
    key: 'mastermind',
    name: 'Mastermind',
    subtitle: 'Strategy & Feasibility',
    accent: 'text-violet-300 border-violet-500/30 bg-violet-500/10',
  },
  {
    key: 'workhorse',
    name: 'Workhorse',
    subtitle: 'Schedule, Budget & Checklist',
    accent: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
  },
  {
    key: 'validator',
    name: 'Validator',
    subtitle: 'Deterministic Checks',
    accent: 'text-teal-300 border-teal-500/30 bg-teal-500/10',
  },
  {
    key: 'advocate',
    name: "Devil's Advocate",
    subtitle: 'Audit & Risk Review',
    accent: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  },
];

function StatusBadge({ status, ms }) {
  if (status === 'running') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
        <span className="h-1.5 w-1.5 animate-ping rounded-full bg-indigo-400" />
        Running
      </span>
    );
  }
  if (status === 'done') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
        Done{typeof ms === 'number' ? ` · ${(ms / 1000).toFixed(1)}s` : ''}
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-medium text-rose-300">
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-400">
      Waiting
    </span>
  );
}

export default function AgentPipeline({ stages, revisionCount }) {
  return (
    <section aria-label="Agent pipeline status" className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Agent Pipeline
        </h2>
        {revisionCount > 0 && (
          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
            Revision Pass #{revisionCount}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {AGENT_META.map((agent, index) => {
          const state = stages[agent.key] || { status: 'idle' };
          return (
            <div
              key={agent.key}
              className={`rounded-lg border p-3 transition-colors ${
                state.status === 'running'
                  ? 'border-indigo-500/60 bg-indigo-950/30'
                  : 'border-slate-800 bg-slate-950/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold border ${agent.accent}`}>
                      {index + 1}
                    </span>
                    <span className="text-sm font-semibold text-slate-100">{agent.name}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{agent.subtitle}</p>
                </div>
                <StatusBadge status={state.status} ms={state.ms} />
              </div>
              {state.detail && (
                <p className="mt-2 truncate text-xs text-slate-300" title={state.detail}>
                  {state.detail}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
