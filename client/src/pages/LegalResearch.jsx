import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, FileText, Loader2, Search, Sparkles, X } from 'lucide-react';

const API_BASE = 'http://localhost:5000/api';

const getAuthToken = () =>
  localStorage.getItem('case_lens_token') || localStorage.getItem('token');

async function aiExplain(text, instruction) {
  const token = getAuthToken();
  const response = await axios.post(
    `${API_BASE}/ai/explain-law`,
    { text, instruction },
    {
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      timeout: 60000,
    }
  );
  return response.data?.data?.answer || response.data?.answer || '';
}

export default function LegalResearch() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || searchParams.get('query') || '';

  const [query, setQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState('statutes');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  const [selectedStatute, setSelectedStatute] = useState(null);
  const [statuteExplanation, setStatuteExplanation] = useState('');
  const [explaining, setExplaining] = useState(false);

  const [selectedJudgment, setSelectedJudgment] = useState(null);
  const [judgmentLoading, setJudgmentLoading] = useState(false);
  const [judgmentSummary, setJudgmentSummary] = useState('');
  const [summarizing, setSummarizing] = useState(false);

  const runSearch = useCallback(async (searchTerm) => {
    const trimmed = String(searchTerm || '').trim();
    if (!trimmed) return;
    setSearching(true);
    setError('');
    setSelectedStatute(null);
    setSelectedJudgment(null);
    try {
      const response = await axios.get(`${API_BASE}/research/search`, {
        params: { query: trimmed },
        timeout: 20000,
      });
      setResults({
        statutes: response.data?.statutes || [],
        judgments: response.data?.judgments || [],
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Search failed. Is the backend running on port 5000?');
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    const paramQuery = (searchParams.get('q') || searchParams.get('query') || '').trim();
    if (paramQuery) {
      setQuery(paramQuery);
      runSearch(paramQuery);
    }
  }, [searchParams, runSearch]);

  const handleSearch = async (event) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchParams({ q: trimmed });
    await runSearch(trimmed);
  };

  const showStatute = (statute) => {
    setSelectedStatute(statute);
    setStatuteExplanation('');
  };

  const explainStatute = async () => {
    if (!selectedStatute || explaining) return;
    setExplaining(true);
    try {
      const text = `${selectedStatute.sectionNumber} — ${selectedStatute.actName}\n` +
        `${selectedStatute.title || ''}\n\n${selectedStatute.sectionText}`;
      setStatuteExplanation(await aiExplain(text, ''));
    } catch (err) {
      setStatuteExplanation(err.response?.data?.message || 'Could not explain this section right now.');
    } finally {
      setExplaining(false);
    }
  };

  const showJudgment = async (judgment) => {
    setSelectedJudgment({ ...judgment, fullText: '' });
    setJudgmentSummary('');
    setJudgmentLoading(true);
    try {
      const response = await axios.get(`${API_BASE}/search/${judgment._id}`, { timeout: 20000 });
      setSelectedJudgment((prev) => ({ ...prev, ...(response.data?.data || {}) }));
    } catch (err) {
      setSelectedJudgment((prev) => ({ ...prev, fullText: prev.summary || '' }));
    } finally {
      setJudgmentLoading(false);
    }
  };

  const summarizeJudgment = async () => {
    const source =
      selectedJudgment?.fullText ||
      selectedJudgment?.facts ||
      selectedJudgment?.summary;
    if (!source || summarizing) return;
    setSummarizing(true);
    try {
      setJudgmentSummary(await aiExplain(
        `Case Title: ${selectedJudgment.caseTitle}\nCourt: ${selectedJudgment.courtName}\n\n${source}`,
        'Summarize this Pakistani court judgment for a practicing lawyer in simple language: overview, key facts, legal issues, laws applied, and final outcome. Do not invent facts or laws that are not in the text.'
      ));
    } catch (err) {
      setJudgmentSummary(err.response?.data?.message || 'Could not summarize this judgment right now.');
    } finally {
      setSummarizing(false);
    }
  };

  const statutes = results?.statutes || [];
  const judgments = results?.judgments || [];

  return (
    <div className="flex-1 overflow-y-auto bg-white text-gray-900">
      <div className="mx-auto max-w-5xl p-8">
        {/* ── Heading + Search Bar ── */}
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-3xl font-bold text-gray-900">Search Pakistani Laws &amp; Judgments</h1>
          <p className="text-sm text-gray-400">
            Research statutes and court judgments globally — no uploaded case required.
          </p>
          <form onSubmit={handleSearch} className="mx-auto mt-6 max-w-2xl">
            <div className="flex overflow-hidden rounded-2xl border border-gray-300 bg-gray-50 shadow-sm focus-within:border-gray-300">
              <div className="flex items-center pl-4 text-gray-500/70"><Search size={18} /></div>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Section 497, murder bail, Article 199 writ…"
                className="flex-1 border-none bg-transparent px-4 py-3.5 text-sm text-gray-300 placeholder-gray-400 outline-none"
              />
              <button
                type="submit"
                disabled={searching || !query.trim()}
                className={`m-1.5 rounded-xl px-5 text-sm font-semibold transition ${
                  searching || !query.trim()
                    ? 'cursor-not-allowed bg-gray-200 text-gray-300'
                    : 'bg-gray-900 text-white hover:bg-gray-800'}
                }`}
              >
                {searching ? 'Searching…' : 'Search'}
              </button>
            </div>
          </form>
          {error && <p className="mt-3 text-xs font-medium text-red-400">{error}</p>}
        </div>

        {/* ── Results ── */}
        {results && (
          <div>
            <div className="mb-5 flex justify-center gap-2">
              {[
                { id: 'statutes', label: `Statutes (Laws) — ${statutes.length}`, icon: BookOpen },
                { id: 'judgments', label: `Judgments (Cases) — ${judgments.length}`, icon: FileText },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition ${
                    activeTab === tab.id
                      ? 'bg-gray-900 text-white shadow-[0_0_16px_rgba(0,0,0,0.3)]'
                      : 'border border-gray-300 bg-gray-50 text-gray-400 hover:border-gray-400 hover:text-gray-800'
                  }`}
                >
                  <tab.icon size={16} />
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'statutes' && (
              <div className="space-y-3">
                {statutes.length === 0 && (
                  <p className="rounded-xl border border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-400">
                    No statutes matched your search. Try a section number (e.g. &quot;497&quot;) or an act name (e.g. &quot;Penal Code&quot;).
                  </p>
                )}
                {statutes.map((statute) => (
                  <button
                    key={statute._id}
                    type="button"
                    onClick={() => showStatute(statute)}
                    className="block w-full rounded-xl border border-gray-300 bg-gray-50 p-5 text-left shadow-sm transition hover:border-gray-400/50"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-bold text-gray-900">{statute.sectionNumber}</span>
                      <span className="font-mono text-xs text-gray-400">{statute.actName}</span>
                    </div>
                    {statute.title && <p className="mt-1 text-sm font-medium text-gray-300">{statute.title}</p>}
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-gray-400">{statute.sectionText}</p>
                  </button>
                ))}
              </div>
            )}

            {activeTab === 'judgments' && (
              <div className="space-y-3">
                {judgments.length === 0 && (
                  <p className="rounded-xl border border-gray-300 bg-gray-50 p-6 text-center text-sm text-gray-400">
                    No judgments matched your search. Try keywords like &quot;murder&quot;, &quot;bail&quot; or a case title.
                  </p>
                )}
                {judgments.map((judgment) => (
                  <button
                    key={judgment._id}
                    type="button"
                    onClick={() => showJudgment(judgment)}
                    className="block w-full rounded-xl border border-gray-300 bg-gray-50 p-5 text-left shadow-sm transition hover:border-gray-400/50"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-bold text-gray-900">{judgment.caseTitle}</span>
                      {judgment.citation && <span className="font-mono text-xs text-gray-400">{judgment.citation}</span>}
                    </div>
                    <p className="mt-1 text-xs font-medium text-gray-400">{judgment.courtName}</p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-gray-400">{judgment.summary}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Statute Side Panel ── */}
        {selectedStatute && (
          <div className="fixed inset-0 z-40 flex justify-end bg-gray-900/60 backdrop-blur-sm" onClick={() => setSelectedStatute(null)}>
            <div
              className="h-full w-full max-w-xl overflow-y-auto border-l border-gray-300 bg-gray-50 p-8 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-6 flex items-start justify-between">
                <div>
                  <p className="font-mono text-xs text-gray-400">{selectedStatute.actName}</p>
                  <h2 className="mt-1 text-2xl font-bold text-gray-900">
                    {selectedStatute.sectionNumber}
                    {selectedStatute.title ? ` — ${selectedStatute.title}` : ''}
                  </h2>
                </div>
                <button type="button" onClick={() => setSelectedStatute(null)} className="rounded-lg p-2 text-gray-400 hover:bg-gray-300 hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <p className="mb-6 rounded-xl border border-gray-300 bg-gray-50 p-5 text-sm leading-7 text-gray-300 whitespace-pre-line">
                {selectedStatute.sectionText}
              </p>

              <button
                type="button"
                onClick={explainStatute}
                disabled={explaining}
                className={`flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${
                  explaining ? 'cursor-wait bg-gray-200 text-gray-300' : 'bg-gray-900 text-white hover:bg-gray-800'}
                }`}
              >
                {explaining ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {explaining ? 'AI is thinking…' : 'Explain with AI'}
              </button>

              {(explaining || statuteExplanation) && (
                <div className="mt-6 rounded-xl border border-gray-300 bg-gray-50 p-5">
                  <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-400">
                    AI Explanation
                  </p>
                  {explaining ? (
                    <p className="text-sm text-gray-400">Reading … analyzing the plain text of this section</p>
                  ) : (
                    <p className="whitespace-pre-line text-sm leading-7 text-gray-300">{statuteExplanation}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Judgment full-text view ── */}
        {selectedJudgment && (
          <div className="fixed inset-0 z-40 flex justify-end bg-gray-900/60 backdrop-blur-sm" onClick={() => setSelectedJudgment(null)}>
            <div
              className="h-full w-full max-w-xl overflow-y-auto border-l border-gray-300 bg-gray-50 p-8 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setSelectedJudgment(null)}
                className="mb-6 flex items-center gap-2 text-xs font-semibold text-gray-400 hover:text-gray-300"
              >
                <ArrowLeft size={14} /> Back to results
              </button>

              <h2 className="text-2xl font-bold text-gray-900">{selectedJudgment.caseTitle}</h2>
              <p className="mt-1 text-xs text-gray-400">
                {[selectedJudgment.courtName, selectedJudgment.citation].filter(Boolean).join(' · ')}
              </p>

              {judgmentLoading ? (
                <p className="mt-6 flex items-center gap-2 text-sm text-gray-400">
                  <Loader2 size={14} className="animate-spin text-gray-400" /> Loading full text…
                </p>
              ) : (
                <p className="mt-6 whitespace-pre-line rounded-xl border border-gray-300 bg-gray-50 p-5 text-sm leading-7 text-gray-300">
                  {selectedJudgment.fullText || selectedJudgment.facts || selectedJudgment.summary}
                </p>
              )}

              <button
                type="button"
                onClick={summarizeJudgment}
                disabled={summarizing}
                className={`mt-6 flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${
                  summarizing ? 'cursor-wait bg-gray-200 text-gray-300' : 'bg-gray-900 text-white hover:bg-gray-800'}
                }`}
              >
                {summarizing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {summarizing ? 'AI is summarizing…' : 'Summarize with AI'}
              </button>

              {(summarizing || judgmentSummary) && (
                <div className="mt-6 rounded-xl border border-gray-300 bg-gray-50 p-5">
                  <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-gray-400">
                    AI Summary
                  </p>
                  <p className="whitespace-pre-line text-sm leading-7 text-gray-300">{judgmentSummary}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}