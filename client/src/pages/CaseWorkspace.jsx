import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from '../config';
import { UploadCloud, FileText, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const getAuthToken = () =>
  localStorage.getItem('case_lens_token') || localStorage.getItem('token');

export default function CaseWorkspace() {
  // ✅ ALL useState declarations at the very top
  const [caseTitle, setCaseTitle] = useState('');
  const [courtType, setCourtType] = useState('Other');
  const [caseText, setCaseText] = useState('');
  const [inputType, setInputType] = useState('manual');
  const [uploadedFile, setUploadedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const { updateUser, refreshUser } = useAuth();

  // ✅ Handlers AFTER all hooks
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      setLoading(true);
      const token = getAuthToken();
      const res = await axios.post('/api/workspace/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Authorization: `Bearer ${token}`,
        },
      });
      setUploadedFile({
        name: file.name,
        text: res.data?.text || res.data?.data?.text || '',
      });
      setError(null);
    } catch (err) {
      console.error('Upload failed:', err);
      setError('Failed to extract text from the file. Please try manual entry.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCase = async (e) => {
    e.preventDefault();
    const finalText = inputType === 'upload' ? uploadedFile?.text : caseText;

    if (!caseTitle.trim() || !finalText) {
      setError('Please provide a case title and case details.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const token = getAuthToken();
      const response = await axios.post(
        '/api/workspace/create',
        { caseTitle, courtType, caseText: finalText },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const newCaseId = response.data?.data?._id || response.data?._id || response.data?.data?.case?._id;
      const updatedCredits = response.data?.credits ?? response.data?.data?.credits;
      if (typeof updatedCredits === 'number' && updateUser) {
        updateUser({ credits: updatedCredits });
      }
      if (refreshUser) await refreshUser();
      if (newCaseId) {
        navigate(`/case-detail/${newCaseId}`);
      } else {
        throw new Error('Case created but ID not returned.');
      }
    } catch (err) {
      console.error('Create case failed:', err);
      if (err.response?.status === 402) {
        sessionStorage.setItem('pricing_notice', err.response?.data?.message || 'Free credits exhausted. Choose a plan.');
        navigate('/pricing');
        return;
      }
      const msg = err.response?.data?.message || err.message || 'Failed to create case. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <p className="text-xs text-gray-500 font-bold tracking-widest uppercase mb-1">New Case</p>
          <h1 className="text-3xl font-bold text-black">Create Case Workspace</h1>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 p-4 rounded-lg mb-6">
            {error}
          </div>
        )}

        <form onSubmit={handleCreateCase} className="bg-white border border-gray-200 rounded-xl p-8 shadow-sm">
          {/* Case Title */}
          <div className="mb-6">
            <label className="block text-sm font-bold text-gray-700 mb-2">Case Title</label>
            <input
              type="text"
              value={caseTitle}
              onChange={(e) => setCaseTitle(e.target.value)}
              placeholder="e.g., State vs. Tariq (Armed Robbery & Bail)"
              className="w-full bg-white border border-gray-300 text-black rounded-lg px-4 py-3 focus:outline-none focus:border-black"
              required
            />
          </div>

          {/* Input Method Toggle */}
          <div className="mb-6">
            <label className="block text-sm font-bold text-gray-700 mb-2">Choose Case Input Method</label>
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setInputType('manual')}
                className={`flex-1 py-3 rounded-lg font-bold border transition-colors ${
                  inputType === 'manual'
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-black'
                }`}
              >
                Manual Text
              </button>
              <button
                type="button"
                onClick={() => setInputType('upload')}
                className={`flex-1 py-3 rounded-lg font-bold border transition-colors ${
                  inputType === 'upload'
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-gray-600 border-gray-300 hover:border-black'
                }`}
              >
                Upload Document
              </button>
            </div>
          </div>

          {/* Manual Text */}
          {inputType === 'manual' && (
            <div className="mb-6">
              <label className="block text-sm font-bold text-gray-700 mb-2">Case Description / Facts</label>
              <textarea
                value={caseText}
                onChange={(e) => setCaseText(e.target.value)}
                placeholder="Paste the full judgment text or case facts here..."
                className="w-full h-64 bg-white border border-gray-300 text-black rounded-lg px-4 py-3 focus:outline-none focus:border-black resize-none"
                required={inputType === 'manual'}
              />
            </div>
          )}

          {/* Upload Document */}
          {inputType === 'upload' && (
            <div className="mb-6">
              <label className="block text-sm font-bold text-gray-700 mb-2">Upload PDF or Image</label>
              {!uploadedFile ? (
                <div className="border-2 border-dashed border-gray-300 rounded-xl p-12 text-center hover:bg-gray-50 transition-colors relative">
                  <input
                    type="file"
                    onChange={handleFileUpload}
                    accept=".pdf,.txt,.jpg,.jpeg,.png"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <UploadCloud className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-black font-bold mb-1">Click to upload or drag and drop</p>
                  <p className="text-gray-500 text-sm">PDF, TXT, JPG, or PNG</p>
                </div>
              ) : (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <FileText className="w-8 h-8 text-black" />
                      <div>
                        <p className="font-bold text-black">{uploadedFile.name}</p>
                        <p className="text-xs text-green-600 font-medium">Text extracted successfully</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUploadedFile(null)}
                      className="p-2 bg-white border border-gray-300 rounded-lg hover:bg-red-50 hover:text-red-500 hover:border-red-200 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="bg-white border border-gray-200 rounded-lg p-4 max-h-40 overflow-y-auto">
                    <p className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">Extracted Text Preview</p>
                    <p className="text-sm text-gray-700 whitespace-pre-wrap">
                      {uploadedFile?.text ? uploadedFile.text : 'No preview available.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mb-6">
            <label className="block text-sm font-bold text-gray-700 mb-2">Court Type</label>
            <select
              value={courtType}
              onChange={(e) => setCourtType(e.target.value)}
              className="w-full bg-white border border-gray-300 text-black rounded-lg px-4 py-3 focus:outline-none focus:border-black"
            >
              <option value="Supreme Court">Supreme Court</option>
              <option value="High Court">High Court</option>
              <option value="District Court">District Court</option>
              <option value="Session Court">Session Court</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="pt-4 border-t border-gray-200">
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-black text-white px-6 py-4 rounded-lg font-bold hover:bg-gray-800 transition-colors disabled:opacity-50 flex justify-center items-center"
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-3"></div>
                  Processing...
                </>
              ) : (
                'Create Case Workspace'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}