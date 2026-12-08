'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  History,
  Search,
  MessageSquare,
  MessageCircle,
  Phone,
  Download,
  Trash2,
  Calendar,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import FullReportModal from '../dashboard/FullReportModal';
import { ScamAnalysis } from '@/data/mockData';
import { useToast } from '@/components/ui/Toast';
import { useSafeUser } from '@/components/providers/SafeClerkProvider';

export interface HistoryRecord {
  id: string;
  type: 'SMS' | 'WhatsApp' | 'Call';
  title: string;
  preview: string;
  riskScore: number;
  riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk' | 'Safe';
  category: string;
  date: string;
  timestamp: string;
  summary: string;
  reasons: string[];
  recommendedActions: string[];
  persisted?: boolean;
}

const SAMPLE_REFERENCE_RECORDS: HistoryRecord[] = [
  {
    id: 'ref-101',
    type: 'SMS',
    title: 'SBI Account Block Notice',
    preview:
      'Dear Customer, Your SBI account will be blocked today due to non-updated PAN Card...',
    riskScore: 96,
    riskLevel: 'High Risk',
    category: 'Bank KYC Phishing',
    date: new Date().toISOString().slice(0, 10),
    timestamp: 'Sample Reference',
    summary: 'Phishing SMS attempting to harvest bank login credentials via fake domain.',
    reasons: [
      'Unverified domain (sbi-kyc-update.com)',
      'Urgent account suspension threat',
      'Requests PAN update',
    ],
    recommendedActions: ['Do not click link', 'Do not share OTP', 'Report to 1930'],
  },
  {
    id: 'ref-102',
    type: 'WhatsApp',
    title: 'KBC Lottery Cash Prize Claim',
    preview:
      'Congratulations! You have won ₹25,000 in KBC Lucky Draw. Click link to claim now...',
    riskScore: 89,
    riskLevel: 'High Risk',
    category: 'Lottery Fraud',
    date: new Date().toISOString().slice(0, 10),
    timestamp: 'Sample Reference',
    summary: 'Deceptive WhatsApp lottery fraud attempting to extract processing fees.',
    reasons: [
      'Unsolicited cash reward promise',
      'External win-prize.in link',
      'Requests bank details',
    ],
    recommendedActions: ['Do not click link', 'Block and report sender on WhatsApp'],
  },
  {
    id: 'ref-103',
    type: 'Call',
    title: 'Bank Executive OTP Inquiry',
    preview:
      'Caller asking for 6-digit OTP to unblock debit card due to biometric update...',
    riskScore: 93,
    riskLevel: 'High Risk',
    category: 'Vishing Call',
    date: new Date().toISOString().slice(0, 10),
    timestamp: 'Sample Reference',
    summary: 'Voice phishing attempting unauthorized card access via OTP request.',
    reasons: [
      'Caller impersonated SBI official',
      'Direct request for OTP',
      'Creating artificial panic',
    ],
    recommendedActions: ['Hang up immediately', 'Never share OTP over phone'],
  },
];

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export default function HistoryTab() {
  const [historyList, setHistoryList] = useState<HistoryRecord[]>(SAMPLE_REFERENCE_RECORDS);
  const { showToast } = useToast();
  const { isSignedIn } = useSafeUser();

  useEffect(() => {
    let cancelled = false;

    async function loadHistory() {
      const localItems: HistoryRecord[] = [];
      try {
        const saved = localStorage.getItem('safebank_user_history');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              localItems.push({
                id: String(item.id || `local-${Date.now()}`),
                type: item.type === 'WhatsApp' || item.type === 'Call' ? item.type : 'SMS',
                title: String(item.title || 'Reported Scam'),
                preview: String(item.preview || 'Submitted scam report'),
                riskScore: Number(item.riskScore ?? 98),
                riskLevel: item.riskLevel || 'High Risk',
                category: 'Local Report',
                date: new Date().toISOString().slice(0, 10),
                timestamp: String(item.timestamp || 'Recently'),
                summary: String(item.preview || 'User reported fraudulent attempt.'),
                reasons: ['Saved locally before sign-in'],
                recommendedActions: ['Do not respond or send money', 'Call 1930 Cyber Helpline'],
              });
            }
          }
        }
      } catch {
        // ignore invalid localStorage
      }

      if (!isSignedIn) {
        if (!cancelled) {
          setHistoryList([...localItems, ...SAMPLE_REFERENCE_RECORDS]);
        }
        return;
      }

      try {
        const res = await fetch('/api/history');
        if (res.ok) {
          const data = await res.json();
          const dbItems: HistoryRecord[] = Array.isArray(data.items)
            ? data.items.map((row: Record<string, unknown>) => ({
                id: String(row.id),
                type: row.type === 'WhatsApp' || row.type === 'Call' ? row.type : 'SMS',
                title: String(row.scamCategory || `${row.type} Scan`),
                preview: String(row.inputContent || ''),
                riskScore: Number(row.riskScore ?? 0),
                riskLevel: (row.riskLevel as HistoryRecord['riskLevel']) || 'Safe',
                category: String(row.scamCategory || 'Scan'),
                date: String(row.createdAt || new Date().toISOString()).slice(0, 10),
                timestamp: new Date(String(row.createdAt || Date.now())).toLocaleString(),
                summary: String(row.summary || ''),
                reasons: Array.isArray(row.reasons) ? (row.reasons as string[]) : [],
                recommendedActions: Array.isArray(row.safetyAdvice)
                  ? (row.safetyAdvice as string[])
                  : [],
                persisted: true,
              }))
            : [];

          if (!cancelled) {
            setHistoryList(
              dbItems.length > 0
                ? [...dbItems, ...localItems]
                : [...localItems, ...SAMPLE_REFERENCE_RECORDS]
            );
          }
          return;
        }
      } catch {
        // fallback cleanly
      }

      if (!cancelled) {
        setHistoryList([...localItems, ...SAMPLE_REFERENCE_RECORDS]);
      }
    }

    loadHistory();
    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  const handleExportCSV = () => {
    try {
      const headers = [
        'Record ID',
        'Channel Type',
        'Title',
        'Category',
        'Risk Score',
        'Risk Level',
        'Date',
        'Summary',
      ];
      const rows = historyList.map((r) => [
        escapeCsvCell(r.id),
        escapeCsvCell(r.type),
        escapeCsvCell(r.title),
        escapeCsvCell(r.category),
        escapeCsvCell(`${r.riskScore}%`),
        escapeCsvCell(r.riskLevel),
        escapeCsvCell(r.date),
        escapeCsvCell(r.summary),
      ]);

      const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute(
        'download',
        `SafeBank_Scan_History_${new Date().toISOString().slice(0, 10)}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      showToast(
        'success',
        'CSV Exported Successfully!',
        'Scan history downloaded as CSV file.'
      );
    } catch {
      showToast('error', 'Export Error', 'Unable to generate CSV download.');
    }
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'All' | 'High Risk' | 'Safe'>('All');
  const [selectedType, setSelectedType] = useState<'All' | 'SMS' | 'WhatsApp' | 'Call'>('All');
  const [selectedDateRange, setSelectedDateRange] = useState<'All' | 'Today' | '7days' | '30days'>('All');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;
  const [selectedModalReport, setSelectedModalReport] = useState<ScamAnalysis | null>(null);

  const filteredRecords = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return historyList.filter((item) => {
      const matchesSearch =
        item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.preview.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.category.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesStatus =
        selectedStatus === 'All'
          ? true
          : selectedStatus === 'High Risk'
          ? item.riskScore >= 70
          : item.riskScore < 30;

      const matchesType = selectedType === 'All' ? true : item.type === selectedType;

      let matchesDate = true;
      if (selectedDateRange === 'Today') {
        matchesDate = item.date === todayIso;
      }

      return matchesSearch && matchesStatus && matchesType && matchesDate;
    });
  }, [historyList, searchTerm, selectedStatus, selectedType, selectedDateRange]);

  const totalPages = Math.ceil(filteredRecords.length / itemsPerPage) || 1;
  const currentRecords = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRecords.slice(start, start + itemsPerPage);
  }, [filteredRecords, currentPage]);

  const handleDeleteRecord = async (record: HistoryRecord) => {
    setHistoryList((prev) => prev.filter((r) => r.id !== record.id));
    if (record.persisted) {
      await fetch(`/api/history?id=${encodeURIComponent(record.id)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
  };

  const handleOpenReport = (record: HistoryRecord) => {
    setSelectedModalReport({
      riskScore: record.riskScore,
      riskLevel: record.riskLevel,
      reasons: record.reasons,
      recommendedActions: record.recommendedActions,
      summary: record.summary,
    });
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 bg-indigo-50 border border-indigo-100 text-[#5345ED] text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider mb-2">
            <History className="w-3.5 h-3.5" />
            <span>Audit &amp; Scan Records</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Scan History
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Review and manage all past SMS, WhatsApp, and Call Audio fraud analyses.
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          className="bg-[#5345ED] hover:bg-[#4335dc] text-white text-xs font-bold px-4 py-3 rounded-2xl transition-all shadow-md shadow-indigo-500/20 flex items-center gap-2 w-fit cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Export History CSV</span>
        </button>
      </div>

      {/* Filter & Search Bar Controls */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-4 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-center">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by preview, title, category..."
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-9 pr-4 py-2.5 text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#5345ED]"
            />
          </div>

          <div className="lg:col-span-3 flex items-center gap-1 bg-slate-100 p-1 rounded-2xl">
            {(['All', 'High Risk', 'Safe'] as const).map((status) => (
              <button
                key={status}
                onClick={() => {
                  setSelectedStatus(status);
                  setCurrentPage(1);
                }}
                className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  selectedStatus === status
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="lg:col-span-3">
            <select
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value as 'All' | 'SMS' | 'WhatsApp' | 'Call');
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold rounded-2xl p-2.5 focus:outline-none focus:ring-2 focus:ring-[#5345ED] cursor-pointer"
            >
              <option value="All">All Channels (SMS, WhatsApp, Call)</option>
              <option value="SMS">SMS Scans Only</option>
              <option value="WhatsApp">WhatsApp Scans Only</option>
              <option value="Call">Call Audio Scans Only</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={selectedDateRange}
              onChange={(e) => {
                setSelectedDateRange(e.target.value as 'All' | 'Today' | '7days' | '30days');
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold rounded-2xl p-2.5 focus:outline-none focus:ring-2 focus:ring-[#5345ED] cursor-pointer"
            >
              <option value="All">All Dates</option>
              <option value="Today">Today Only</option>
              <option value="7days">Last 7 Days</option>
            </select>
          </div>
        </div>
      </div>

      {/* History Scan Cards Grid */}
      {filteredRecords.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-12 text-center space-y-3">
          <History className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-700">No Scan Records Found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Try adjusting your search keywords or filter dropdowns.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <AnimatePresence>
            {currentRecords.map((record) => {
              const isHighRisk = record.riskScore >= 70;
              const isSafe = record.riskScore < 30;

              return (
                <motion.div
                  key={record.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2 }}
                  className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-4 group"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-9 h-9 rounded-2xl flex items-center justify-center text-white shadow-xs ${
                            record.type === 'SMS'
                              ? 'bg-rose-500'
                              : record.type === 'WhatsApp'
                              ? 'bg-emerald-500'
                              : 'bg-[#5345ED]'
                          }`}
                        >
                          {record.type === 'SMS' && <MessageSquare className="w-4 h-4" />}
                          {record.type === 'WhatsApp' && <MessageCircle className="w-4 h-4" />}
                          {record.type === 'Call' && <Phone className="w-4 h-4" />}
                        </div>
                        <div>
                          <span className="text-xs font-extrabold text-slate-900 block">
                            {record.type} Scan
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">
                            {record.category}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-black px-3 py-1 rounded-full border ${
                          isHighRisk
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : isSafe
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {record.riskScore}% Risk
                      </span>
                    </div>

                    <div className="space-y-1 pt-1">
                      <h4 className="text-xs font-bold text-slate-900 group-hover:text-[#5345ED] transition-colors">
                        {record.title}
                      </h4>
                      <p className="text-[11px] font-mono text-slate-600 line-clamp-2 leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        {record.preview}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>{record.timestamp}</span>
                      </span>
                      <span>ID: #{record.id.slice(0, 8)}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleOpenReport(record)}
                        className="flex-1 bg-indigo-50 hover:bg-indigo-100/80 text-[#5345ED] text-xs font-bold py-2.5 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Report</span>
                      </button>

                      <button
                        onClick={() => handleDeleteRecord(record)}
                        className="p-2.5 bg-slate-50 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded-xl transition-colors cursor-pointer"
                        title="Delete Scan Record"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Pagination Bar */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
        <span className="text-xs font-semibold text-slate-500">
          Showing {filteredRecords.length > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
          {Math.min(currentPage * itemsPerPage, filteredRecords.length)} of {filteredRecords.length} scan records
        </span>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
            <button
              key={page}
              onClick={() => setCurrentPage(page)}
              className={`w-9 h-9 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                currentPage === page
                  ? 'bg-[#5345ED] text-white shadow-xs'
                  : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {page}
            </button>
          ))}

          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {selectedModalReport && (
        <FullReportModal
          isOpen={!!selectedModalReport}
          onClose={() => setSelectedModalReport(null)}
          analysis={selectedModalReport}
        />
      )}
    </div>
  );
}
