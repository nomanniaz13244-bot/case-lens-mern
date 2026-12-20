import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from '../config';
import ReactMarkdown from 'react-markdown';
import { useAuth } from '../context/AuthContext';
import NeuralMindMap from '../components/NeuralMindMap';
import { ChevronLeft, Send, X, Maximize2, Minimize2, MessageSquare, Star } from 'lucide-react';

const getAuthToken = () => localStorage.getItem('case_lens_token') || localStorage.getItem('token');

export default function CaseDetail() {
  const { caseId } = useParams();
  const navigate = useNavigate();
  const { updateUser, refreshUser } = useAuth();

  const [caseData, setCaseData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [activeTab, setActiveTab] = useState('AI Understanding');
  const tabs = [
    'My Cases', 'Facts', 'AI Understanding', 'Legal Issues',
    'Laws & Case Law', 'Precedent Comparison', 'Supporting/Contradicting', 'Opposing Arguments',
  ];

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    const fetchCase = async () => {
      try {
        setLoading(true);
        const token = getAuthToken();
        const res = await axios.get(`/api/workspace/case/${caseId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setCaseData(res.data?.data || res.data);
        setError(null);
      } catch (err) {
        setError('Failed to load case details.');
      } finally {
        setLoading(false);
      }
    };
    if (caseId) fetchCase();
  }, [caseId]);

  useEffect(() => {
    const loadChatHistory = async () => {
      if (!caseId) return;
      try {
        const token = getAuthToken();
        const res = await axios.get(`/api/ai/case-chat/${caseId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setChatHistory(res.data?.data?.messages || []);
      } catch (err) {
        console.error('Failed to load chat history:', err);
        setChatHistory([]);
      }
    };
    loadChatHistory();
  }, [caseId]);

  useEffect(() => {
    if (chatEndRef.current && isChatOpen) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, isTyping, isChatOpen, isMaximized]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || isTyping) return;

    const userMsg = chatInput.trim();
    setChatHistory((prev) => [...prev, { role: 'user', text: userMsg }]);
    setChatInput('');
    setIsTyping(true);

    try {
      const token = getAuthToken();
      const res = await axios.post(
        '/api/ai/case-chat',
        { caseId, question: userMsg },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const returnedMessages = res.data?.data?.messages;
      if (Array.isArray(returnedMessages) && returnedMessages.length > 0) {
        setChatHistory(returnedMessages);
      } else {
        const aiText = res.data?.data?.answer || res.data?.answer || 'No response from AI.';
        const aiId = res.data?.data?.aiMessageId;
        setChatHistory((prev) => [...prev, { _id: aiId, role: 'ai', text: aiText, isStarred: false }]);
      }
      const updatedCredits = res.data?.credits ?? res.data?.data?.credits;
      if (typeof updatedCredits === 'number' && updateUser) {
        updateUser({ credits: updatedCredits });
      }
      if (refreshUser) refreshUser();
    } catch (err) {
      setChatHistory((prev) => [...prev, { role: 'ai', text: 'Error connecting to AI.' }]);
    } finally {
      setIsTyping(false);
    }
  };

  const toggleStar = async (msg, idx) => {
    const messageId = msg?._id ?? idx;
    try {
      const token = getAuthToken();
      const res = await axios.patch(
        `/api/ai/case-chat/${caseId}/star/${messageId}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const nextStarred = res.data?.data?.isStarred;
      setChatHistory((prev) =>
        prev.map((item, i) => {
          const matches = msg?._id ? item._id === msg._id : i === idx;
          return matches
            ? { ...item, isStarred: typeof nextStarred === 'boolean' ? nextStarred : !item.isStarred }
            : item;
        })
      );
    } catch (err) {
      console.error('Failed to toggle star:', err);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-black font-bold">Loading Case...</div>;
  }

  if (error) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-red-500">{error}</div>;
  }

  if (!caseData) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">Case not found.</div>;
  }

  const tabContent = {
    'My Cases': { title: 'My Cases', text: `${caseData?.caseTitle || 'Case'} is open.` },
    'Facts': { title: 'Facts & Timeline', text: caseData?.facts || 'No facts available.' },
    'Legal Issues': {
      title: 'Legal Issues',
      items: Array.isArray(caseData?.legalIssues)
        ? caseData?.legalIssues
        : [caseData?.legalIssues || 'No issues available.'],
    },
    'Laws & Case Law': {
      title: 'Laws & Case Law',
      text: Array.isArray(caseData?.lawsApplied) && caseData?.lawsApplied?.length
        ? caseData.lawsApplied.join(', ')
        : Array.isArray(caseData?.legalLaws) && caseData?.legalLaws?.length
          ? caseData.legalLaws.join(', ')
          : caseData?.lawsApplied || caseData?.caseLaws || 'No laws available.',
    },
    'Precedent Comparison': { title: 'Precedent Comparison', text: caseData?.precedentComparison || 'No comparison available.' },
    'Supporting/Contradicting': { title: 'Supporting/Contradicting', text: caseData?.supportingContradicting || 'No data available.' },
    'Opposing Arguments': { title: 'Opposing Arguments', text: caseData?.opposingArguments || 'No arguments available.' },
  };

  const activeContent = tabContent[activeTab] || { title: activeTab, text: 'No details available.' };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white border-b border-gray-200 p-6">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-4">
            <button onClick={() => navigate('/my-cases')} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
              <ChevronLeft className="w-6 h-6 text-black" />
            </button>
            <div>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-widest">Active Case</p>
              <h1 className="text-2xl font-bold text-black">{caseData?.caseTitle || 'Untitled Case'}</h1>
            </div>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
          {tabs.map((tab, i) => (
            <button
              key={i}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-colors border ${
                activeTab === tab
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-black'
              }`}
            >
              {i + 1}. {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 p-6 relative">
        {activeTab === 'AI Understanding' ? (
          <div className="h-[600px] w-full">
            <NeuralMindMap caseData={caseData} />
          </div>
        ) : (
          <div className="max-w-4xl mx-auto bg-white border border-gray-200 rounded-2xl p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-black mb-6">{activeContent.title}</h2>
            <div className="text-gray-700 leading-relaxed whitespace-pre-wrap">
              {activeContent.items ? (
                <ul className="list-disc pl-6 space-y-2">
                  {activeContent.items.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              ) : (
                activeContent.text
              )}
            </div>
          </div>
        )}
      </div>

      {isChatOpen && (
        <div className={`fixed z-50 bg-white border border-gray-300 shadow-2xl flex flex-col transition-all duration-300 rounded-2xl overflow-hidden ${
          isMaximized ? 'inset-4' : 'bottom-24 right-6 w-96 h-[500px]'
        }`}>
          <div className="bg-black text-white p-4 flex justify-between items-center shrink-0">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5" />
              <h3 className="font-bold">Lawyer Bot</h3>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setIsMaximized(!isMaximized)} className="p-2 hover:bg-gray-800 rounded transition-colors">
                {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button onClick={() => setIsChatOpen(false)} className="p-2 hover:bg-red-500 rounded transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
            {chatHistory.length === 0 && (
              <div className="text-center text-gray-500 text-sm mt-10">
                <p>Ask me anything about this case.</p>
                <p className="text-xs mt-2">I am grounded in the case files.</p>
              </div>
            )}
            {chatHistory.map((msg, idx) => {
              const isAI = msg.role === 'ai' || msg.role === 'assistant';
              const isStarred = msg.isStarred;
              return (
                <div key={idx} className={`flex ${isAI ? 'justify-start' : 'justify-end'}`}>
                  <div
                    className={`relative max-w-[85%] p-3 rounded-xl text-sm leading-relaxed ${
                      isAI
                        ? `bg-white border ${isStarred ? 'border-yellow-400 bg-yellow-50/30' : 'border-gray-200'} text-black`
                        : 'bg-black text-white'
                    }`}
                  >
                    {isAI ? (
                      <ReactMarkdown
                        components={{
                          h1: ({ node, ...props }) => <h1 className="text-lg font-bold mb-2 mt-4 text-black" {...props} />,
                          h2: ({ node, ...props }) => <h2 className="text-md font-bold mb-2 mt-3 text-black" {...props} />,
                          h3: ({ node, ...props }) => <h3 className="text-sm font-bold mb-2 mt-2 text-black" {...props} />,
                          strong: ({ node, ...props }) => <strong className="font-bold text-black" {...props} />,
                          ul: ({ node, ...props }) => <ul className="list-disc pl-5 mb-3 space-y-1" {...props} />,
                          ol: ({ node, ...props }) => <ol className="list-decimal pl-5 mb-3 space-y-1" {...props} />,
                          li: ({ node, ...props }) => <li className="text-gray-700" {...props} />,
                          p: ({ node, ...props }) => <p className="mb-3 text-gray-700 leading-relaxed" {...props} />,
                          table: ({ node, ...props }) => (
                            <div className="overflow-x-auto my-4 border border-gray-200 rounded-lg">
                              <table className="min-w-full divide-y divide-gray-200" {...props} />
                            </div>
                          ),
                          thead: ({ node, ...props }) => <thead className="bg-gray-50" {...props} />,
                          tbody: ({ node, ...props }) => <tbody className="divide-y divide-gray-200" {...props} />,
                          tr: ({ node, ...props }) => <tr {...props} />,
                          th: ({ node, ...props }) => <th className="px-4 py-3 text-left text-xs font-bold text-gray-700 uppercase tracking-wider" {...props} />,
                          td: ({ node, ...props }) => <td className="px-4 py-3 text-sm text-gray-600" {...props} />,
                        }}
                      >
                        {msg.text || ''}
                      </ReactMarkdown>
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    )}

                    {isAI && (
                      <button
                        onClick={() => toggleStar(msg, idx)}
                        className="absolute -right-2 -top-2 p-1 rounded-full bg-white border border-gray-200 shadow-sm hover:scale-110 transition-transform"
                        title={isStarred ? 'Unstar' : 'Star message'}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            isStarred ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'
                          }`}
                        />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-white border border-gray-200 text-gray-500 p-3 rounded-xl text-sm animate-pulse">
                  AI is thinking...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-gray-200 flex gap-2 shrink-0">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Type your question..."
              className="flex-1 bg-gray-50 border border-gray-300 text-black rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-black"
            />
            <button
              type="submit"
              disabled={isTyping}
              className="bg-black text-white px-4 py-2 rounded-lg hover:bg-gray-800 disabled:opacity-50 transition-colors flex items-center justify-center"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      )}

      <button
        onClick={() => {
          setIsChatOpen(!isChatOpen);
          if (isChatOpen) setIsMaximized(false);
        }}
        className="fixed bottom-6 right-6 z-40 bg-black text-white p-4 rounded-full shadow-xl hover:scale-105 transition-transform flex items-center justify-center"
      >
        <img
          src="/lawyer.png"
          alt="Chat"
          className="w-8 h-8 rounded-full object-cover"
          onError={(e) => {
            e.target.src = 'https://cdn-icons-png.flaticon.com/512/149/149071.png';
          }}
        />
        <span className="absolute top-0 right-0 w-3.5 h-3.5 bg-green-500 rounded-full border-2 border-white"></span>
      </button>
    </div>
  );
}