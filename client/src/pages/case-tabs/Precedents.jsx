import React from 'react';
import { Link } from 'react-router-dom';
import useCaseData, { orUnavailable } from './useCaseData';

export default function Precedents() {
  const { caseId, caseData, loading } = useCaseData();
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#050B14] p-8 text-slate-100">
      <div className="mx-auto max-w-4xl">
        <div className="rounded-xl border border-slate-800 bg-[#0A1526] p-8 shadow-sm">
          <p className="mb-1 font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">Case Workspace</p>
          <h1 className="mb-6 text-2xl font-bold text-white">Precedent Comparison</h1>
          <div className="rounded-xl border border-slate-800 bg-[#050B14] p-6">
            <p className="whitespace-pre-line text-sm leading-6 text-slate-300">
              {loading
                ? 'Loading precedent comparison from the database…'
                : orUnavailable('Precedent comparison', caseData?.precedentComparison || caseData?.precedenceComparison)}
            </p>
          </div>
          <Link
            to={`/case-detail/${caseId}`}
            className="mt-6 inline-block rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300"
          >
            Back to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
