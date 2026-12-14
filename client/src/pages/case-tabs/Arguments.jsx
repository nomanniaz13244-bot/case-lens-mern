import React from 'react';
import { Link } from 'react-router-dom';
import useCaseData, { orUnavailable } from './useCaseData';

export default function Arguments() {
  const { caseId, caseData, loading } = useCaseData();
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-white p-8 text-gray-900">
      <div className="mx-auto max-w-4xl">
        <div className="rounded-xl border border-gray-300 bg-gray-50 p-8 shadow-sm">
          <p className="mb-1 font-mono text-xs font-bold uppercase tracking-widest text-gray-400">Case Workspace</p>
          <h1 className="mb-6 text-2xl font-bold text-gray-900">Opposing Arguments</h1>
          <div className="rounded-xl border border-gray-300 bg-gray-50 p-6">
            <p className="whitespace-pre-line text-sm leading-6 text-gray-400">
              {loading
                ? 'Loading opposing arguments from the database…'
                : orUnavailable('Opposing arguments', caseData?.opposingArguments)}
            </p>
          </div>
          <Link
            to={`/case-detail/${caseId}`}
            className="mt-6 inline-block rounded-lg border border-gray-300 bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-700 transition hover:border-gray-400 hover:bg-gray-100"
          >
            Back to Workspace
          </Link>
        </div>
      </div>
    </div>
  );
}