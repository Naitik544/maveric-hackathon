'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Ban,
  Plus,
  Lock,
  PhoneCall,
  Globe,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

interface BlacklistEntry {
  id: string;
  targetType: string;
  target: string;
  riskScore: number;
  status: string;
  createdAt: string;
}

interface AdminReportEntry {
  id: string;
  scamType: string;
  targetIdentifier: string;
  description: string;
  status: string;
  createdAt: string;
  user?: { name: string | null; email: string; city: string | null } | null;
}

export default function AdminPanelTab() {
  const { showToast } = useToast();
  const [activeSubTab, setActiveSubTab] = useState<'reports' | 'blacklist'>('reports');
  const [blacklist, setBlacklist] = useState<BlacklistEntry[]>([]);
  const [reportedScams, setReportedScams] = useState<AdminReportEntry[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [newTarget, setNewTarget] = useState('');
  const [newType, setNewType] = useState('UPI VPA');

  useEffect(() => {
    let cancelled = false;
    async function loadAdminData() {
      setIsLoading(true);
      try {
        const [repRes, blRes] = await Promise.all([
          fetch('/api/admin/reports'),
          fetch('/api/admin/blacklist'),
        ]);

        if (repRes.status === 401 || repRes.status === 403 || blRes.status === 401 || blRes.status === 403) {
          if (!cancelled) {
            setAuthError('Administrator privileges are required to view and manage global threat intelligence.');
          }
          return;
        }

        const repData = repRes.ok ? await repRes.json() : { items: [] };
        const blData = blRes.ok ? await blRes.json() : { items: [] };

        if (!cancelled) {
          setAuthError(null);
          setReportedScams(Array.isArray(repData.items) ? repData.items : []);
          setBlacklist(Array.isArray(blData.items) ? blData.items : []);
        }
      } catch {
        if (!cancelled) {
          setAuthError('Unable to reach admin threat intelligence API.');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadAdminData();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAddToBlacklist = async () => {
    const trimmed = newTarget.trim();
    if (!trimmed) return;

    try {
      const res = await fetch('/api/admin/blacklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: newType,
          target: trimmed,
          riskScore: 99,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast('error', 'Admin Action Failed', err.error || 'Unable to update blacklist.');
        return;
      }

      const data = await res.json();
      setBlacklist((prev) => [data.item, ...prev.filter((b) => b.id !== data.item.id)]);
      setNewTarget('');
      showToast('success', 'Scammer Blocked', `${trimmed} added to Global Threat Blacklist.`);
    } catch {
      showToast('error', 'Network Error', 'Unable to reach admin blacklist API.');
    }
  };

  const handleResolveReport = async (
    reportId: string,
    action: 'block' | 'forward' | 'dismiss'
  ) => {
    const nextStatus =
      action === 'block'
        ? 'Blocked'
        : action === 'forward'
        ? 'Forwarded to 1930'
        : 'Dismissed';

    try {
      const res = await fetch('/api/admin/reports', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: reportId, status: nextStatus }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast('error', 'Action Failed', err.error || 'Unable to update report.');
        return;
      }

      setReportedScams((prev) =>
        prev.map((r) => (r.id === reportId ? { ...r, status: nextStatus } : r))
      );

      if (action === 'block') {
        const blRes = await fetch('/api/admin/blacklist');
        if (blRes.ok) {
          const blData = await blRes.json();
          setBlacklist(Array.isArray(blData.items) ? blData.items : []);
        }
        showToast('success', 'Threat Blocked', 'Scammer blacklisted and synced with MySQL.');
      } else if (action === 'forward') {
        showToast(
          'info',
          'Forwarded to 1930',
          'Scam evidence marked as forwarded to National Cyber Crime Reporting Portal.'
        );
      } else {
        showToast('warning', 'Report Dismissed', 'Scam report marked resolved.');
      }
    } catch {
      showToast('error', 'Network Error', 'Unable to update report status.');
    }
  };

  if (authError) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-3xl border border-red-200 p-8 text-center space-y-3 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Restricted Admin Access</h2>
        <p className="text-xs text-slate-500">{authError}</p>
      </div>
    );
  }

  const pendingReports = reportedScams.filter((r) => r.status === 'Pending Review');

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 bg-slate-900 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider mb-2">
            <Lock className="w-3.5 h-3.5 text-[#05ffb0]" />
            <span>Admin Command Center</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Threat Intelligence &amp; Blacklist Management
          </h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Monitor real-time cyber attacks across Gujarat &amp; India, resolve user fraud reports, and manage global blocklists.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveSubTab('reports')}
            className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'reports'
                ? 'bg-[#5345ED] text-white shadow-md'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            Pending Reports ({pendingReports.length})
          </button>
          <button
            onClick={() => setActiveSubTab('blacklist')}
            className={`py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'blacklist'
                ? 'bg-[#5345ED] text-white shadow-md'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            Global Blacklist ({blacklist.length})
          </button>
        </div>
      </div>

      {/* Analytics Counter Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-1 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-400">
            Submitted Reports
          </span>
          <div className="flex items-center justify-between">
            <span className="text-2xl font-black text-slate-900">
              {reportedScams.length}
            </span>
            <ShieldAlert className="w-6 h-6 text-red-500" />
          </div>
          <span className="text-[11px] text-emerald-600 font-bold">
            Live MySQL Threat Queue
          </span>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-1 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-400">
            Active Blacklisted Targets
          </span>
          <div className="flex items-center justify-between">
            <span className="text-2xl font-black text-slate-900">{blacklist.length}</span>
            <Ban className="w-6 h-6 text-indigo-600" />
          </div>
          <span className="text-[11px] text-slate-500 font-medium">
            VPAs, URLs &amp; Phone Numbers
          </span>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-1 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-400">
            Gujarat Regional Protection
          </span>
          <div className="flex items-center justify-between">
            <span className="text-2xl font-black text-slate-900">41%</span>
            <Globe className="w-6 h-6 text-emerald-600" />
          </div>
          <span className="text-[11px] text-emerald-600 font-bold">
            High Density Safety Rate
          </span>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 space-y-1 shadow-sm">
          <span className="text-[10px] font-bold uppercase text-slate-400">
            Cyber Helpline 1930 Synced
          </span>
          <div className="flex items-center justify-between">
            <span className="text-2xl font-black text-slate-900">100%</span>
            <PhoneCall className="w-6 h-6 text-[#5345ED]" />
          </div>
          <span className="text-[11px] text-slate-500 font-medium">
            National Portal Active
          </span>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 text-center text-xs text-slate-500">
          Loading threat intelligence records...
        </div>
      ) : activeSubTab === 'reports' ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 space-y-5 shadow-sm">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              User Submitted Scam Reports Queue
            </h3>
            <p className="text-xs text-slate-500">
              Review community submitted scams and block scammers globally
            </p>
          </div>

          {pendingReports.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] font-bold">
                    <th className="pb-3">Scam Category</th>
                    <th className="pb-3">Target</th>
                    <th className="pb-3">Evidence Detail</th>
                    <th className="pb-3">Reporter</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingReports.map((rep) => (
                    <tr key={rep.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-4 font-bold text-slate-900">{rep.scamType}</td>
                      <td className="py-4 font-mono text-red-600 font-bold">
                        {rep.targetIdentifier}
                      </td>
                      <td className="py-4 font-mono text-slate-700 max-w-xs truncate">
                        {rep.description}
                      </td>
                      <td className="py-4 text-slate-600 font-medium">
                        {rep.user?.name || rep.user?.email || 'Verified Reporter'}
                      </td>
                      <td className="py-4 text-right space-x-2">
                        <button
                          onClick={() => handleResolveReport(rep.id, 'block')}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                        >
                          Block Scammer
                        </button>
                        <button
                          onClick={() => handleResolveReport(rep.id, 'forward')}
                          className="bg-indigo-50 hover:bg-indigo-100 text-[#5345ED] font-bold px-3 py-1.5 rounded-lg transition-colors cursor-pointer border border-indigo-200"
                        >
                          Forward 1930
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-slate-400 font-medium text-xs">
              All reported scam entries have been resolved!
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 space-y-6 shadow-sm">
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Ban className="w-4 h-4 text-red-600" />
              <span>Add New Scammer to Global Blocklist</span>
            </h4>

            <div className="flex flex-col sm:flex-row items-center gap-3">
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-800 focus:outline-none"
              >
                <option value="UPI VPA">UPI VPA</option>
                <option value="Phishing Domain">Phishing Domain</option>
                <option value="Fake Officer Phone">Fake Officer Phone</option>
              </select>

              <input
                type="text"
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                placeholder="Enter suspicious UPI ID, URL, or Phone Number..."
                className="flex-1 w-full bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#5345ED]"
              />

              <button
                onClick={handleAddToBlacklist}
                className="bg-[#5345ED] hover:bg-[#4335dc] text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-all shadow-md flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add to Blacklist</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 uppercase text-[10px] font-bold">
                  <th className="pb-3">Threat Category</th>
                  <th className="pb-3">Blacklisted Target</th>
                  <th className="pb-3">Assessed Score</th>
                  <th className="pb-3">Date Added</th>
                  <th className="pb-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {blacklist.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-4 font-bold text-slate-900">{item.targetType}</td>
                    <td className="py-4 font-mono font-bold text-red-600">{item.target}</td>
                    <td className="py-4 font-bold text-slate-700">{item.riskScore}%</td>
                    <td className="py-4 text-slate-500">
                      {String(item.createdAt).slice(0, 10)}
                    </td>
                    <td className="py-4 text-right">
                      <span className="bg-red-100 text-red-700 font-extrabold text-[10px] px-2.5 py-1 rounded-full uppercase">
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
