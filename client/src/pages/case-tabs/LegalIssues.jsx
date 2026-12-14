import React from 'react';
import { Link } from 'react-router-dom';
import useCaseData, { asText, orUnavailable } from './useCaseData';

export default function LegalIssues() {
  const { caseId, caseData, loading } = useCaseData();
  const issuesText = orUnavailable('Legal issues', caseData?.legalIssues);
  const array = Array.isArray(caseData?.legalIssues) && caseData.legalIssues.filter(Boolean).length;
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-white p-8 text-gray-900">
      <div className="mx-auto max-w-4xl">
        <div className="rounded-xl border border-gray-300 bg-gray-50 p-8 shadow-sm">
          <p className="mb-1 font-mono text-xs font-bold uppercase tracking-widest text-gray-400">Case Workspace</p>
          <h1 className="mb-6 text-2xl font-bold text-gray-900">Legal Issues</h1>
          <div className="rounded-xl border border-gray-300 bg-gray-50 p-6">
            {array ? (
              <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-gray-400">
                {caseData.legalIssues.filter(Boolean).map((issue, index) => (
                  <li key={index}>{asText(issue)}</li>
                ))}
              </ul>
            ) : (
              <p className="whitespace-pre-line text-sm leading-6 text-gray-400">
                {loading ? 'Loading legal issues from the database…' : issuesText}
              </p>
            )}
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