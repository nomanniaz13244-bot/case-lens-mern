import React from 'react';
import { Link } from 'react-router-dom';
import useCaseData, { orUnavailable } from './useCaseData';

export default function Precedents() {
  const { caseId, caseData, loading } = useCaseData();
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-white p-8 text-black">
      <div className="mx-auto max-w-4xl">
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-8 shadow-sm">
          <p className="mb-1 font-mono text-xs font-bold uppercase tracking-widest text-gray-500">Case Workspace</p>
          <h1 className="mb-6 text-2xl font-bold text-black">Precedent Comparison</h1>
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <p className="whitespace-pre-line text-sm leading-6 text-gray-700">
              {loading
                ? 'Loading precedent comparison from the database…'
                : orUnavailable('Precedent comparison', caseData?.precedentComparison || caseData?.precedenceComparison) ||
                  'No case laws extracted from this case text. Try adding more legal citations in the case description.'}
            </p>
          </div>
          <Link
            to={`/case-detail/${caseId}`}
            className="mt-6 inline-block rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800"
          >
            Back to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}
