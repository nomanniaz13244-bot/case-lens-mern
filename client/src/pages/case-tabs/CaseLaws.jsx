import React from 'react';
import { Link } from 'react-router-dom';
import useCaseData, { asText, orUnavailable } from './useCaseData';

export default function CaseLaws() {
  const { caseId, caseData, loading } = useCaseData();
  const laws = Array.isArray(caseData?.legalLaws) && caseData.legalLaws.length
    ? caseData.legalLaws.filter(Boolean)
    : Array.isArray(caseData?.lawsApplied)
      ? caseData.lawsApplied.filter(Boolean)
      : [];
  const extractedCaseLaws = Array.isArray(caseData?.caseLaws)
    ? caseData.caseLaws.filter((item) => item && String(item).trim().toLowerCase() !== 'not available')
    : orUnavailable('Legal laws / case laws', caseData?.caseLaws)
      ? [orUnavailable('Legal laws / case laws', caseData?.caseLaws)]
      : [];

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-white p-8 text-gray-900">
      <div className="mx-auto max-w-4xl">
        <div className="rounded-xl border border-gray-300 bg-gray-50 p-8 shadow-sm">
          <p className="mb-1 font-mono text-xs font-bold uppercase tracking-widest text-gray-400">Case Workspace</p>
          <h1 className="mb-6 text-2xl font-bold text-gray-900">Laws &amp; Case Law</h1>
          <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-6">
            <div>
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">Applicable Laws &amp; Sections</h2>
              {loading ? (
                <p className="text-sm text-gray-600">Loading laws from the database…</p>
              ) : laws.length ? (
                <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-gray-700">
                  {laws.map((law, index) => (
                    <li key={index}>{asText(law)}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-600">No statutory sections extracted from this case text.</p>
              )}
            </div>
            <div className="border-t border-gray-200 pt-4">
              <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">Case Laws &amp; Precedents</h2>
              {loading ? (
                <p className="text-sm text-gray-600">Loading case laws…</p>
              ) : extractedCaseLaws.length ? (
                <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-gray-700">
                  {extractedCaseLaws.map((entry, index) => (
                    <li key={index}>{asText(entry)}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-600">
                  No case laws extracted from this case text. Try adding more legal citations in the case description.
                </p>
              )}
            </div>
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