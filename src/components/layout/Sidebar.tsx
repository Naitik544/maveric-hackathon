'use client';

import React from 'react';
import Image from 'next/image';
import {
  LayoutDashboard,
  Layers,
  MessageSquare,
  MessageCircle,
  Phone,
  ShieldCheck,
  Flag,
  History,
  Settings,
  Shield,
  ChevronDown,
  X,
  Star,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '@/data/mockData';
import { getTranslation } from '@/lib/translations';

export type NavTab =
  | 'dashboard'
  | 'services'
  | 'sms-checker'
  | 'whatsapp-checker'
  | 'call-analyzer'
  | 'safety-tips'
  | 'report-scam'
  | 'history'
  | 'settings'
  | 'feedback'
  | 'admin';

interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedLanguage: string;
  setSelectedLanguage: (lang: string) => void;
  isMobileOpen?: boolean;
  setIsMobileOpen?: (open: boolean) => void;
  isAdmin?: boolean;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  selectedLanguage,
  setSelectedLanguage,
  isMobileOpen = false,
  setIsMobileOpen,
  isAdmin = false,
}: SidebarProps) {
  const t = getTranslation(selectedLanguage);

  const baseItems = [
    { id: 'dashboard' as NavTab, label: t.sidebar.dashboard, icon: LayoutDashboard },
    { id: 'services' as NavTab, label: 'Platform Services', icon: Layers },
    { id: 'sms-checker' as NavTab, label: t.sidebar.smsChecker, icon: MessageSquare },
    { id: 'whatsapp-checker' as NavTab, label: t.sidebar.whatsappChecker, icon: MessageCircle },
    { id: 'call-analyzer' as NavTab, label: t.sidebar.callAnalyzer, icon: Phone },
    { id: 'safety-tips' as NavTab, label: t.sidebar.safetyTips, icon: ShieldCheck },
    { id: 'report-scam' as NavTab, label: t.sidebar.reportScam, icon: Flag },
    { id: 'history' as NavTab, label: t.sidebar.history, icon: History },
    { id: 'feedback' as NavTab, label: 'User Feedback & Reviews', icon: Star },
    { id: 'settings' as NavTab, label: t.sidebar.settings, icon: Settings },
  ];

  const NAV_ITEMS = isAdmin
    ? [...baseItems, { id: 'admin' as NavTab, label: 'Admin Command Center', icon: Shield }]
    : baseItems;

  const handleNavClick = (tab: NavTab) => {
    setActiveTab(tab);
    if (setIsMobileOpen) setIsMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen && setIsMobileOpen(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`w-72 glass-sidebar flex flex-col justify-between h-screen sticky top-0 left-0 p-5 overflow-y-auto select-none z-50 transition-transform duration-300 ${
          isMobileOpen ? 'fixed translate-x-0' : 'hidden lg:flex'
        }`}
      >
        <div className="space-y-6">
          {/* Logo Section */}
          <div className="flex items-center justify-between">
            <div
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-3 cursor-pointer group px-2 py-1"
            >
              {/* Brand Shield & Sprout Crest Icon */}
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#1B365D] via-[#5345ED] to-emerald-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 group-hover:scale-105 transition-transform duration-200 relative overflow-hidden">
                <Shield className="w-6 h-6 fill-white/20 stroke-[2.5]" />
                <span className="absolute text-[8px] font-black text-emerald-300 bottom-0.5">
                  RURAL
                </span>
              </div>
              <div>
                <h1 className="font-bold text-xl text-slate-900 tracking-tight flex items-center gap-1.5">
                  <span>SafeBank AI</span>
                </h1>
                <p className="text-[10px] font-extrabold text-emerald-700 tracking-wider uppercase">
                  RURAL TRUST • FINANCIAL GUARD
                </p>
              </div>
            </div>

            {/* Close button for mobile */}
            {setIsMobileOpen && (
              <button
                onClick={() => setIsMobileOpen(false)}
                className="lg:hidden p-1.5 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Navigation Menu */}
          <nav className="space-y-1.5 pt-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-semibold transition-all duration-200 cursor-pointer ${
                    isActive
                      ? 'bg-[#5345ED] text-white shadow-lg shadow-indigo-500/25 translate-x-0.5'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Section */}
        <div className="space-y-4 pt-4 border-t border-slate-100 mt-6">
          {/* Language selector */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1.5 px-1 uppercase tracking-wider">
              {t.sidebar.languageLabel}
            </label>
            <div className="relative">
              <select
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="w-full appearance-none bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-xl px-3.5 py-2.5 pr-8 font-medium focus:outline-none focus:ring-2 focus:ring-[#5345ED] cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Senior Awareness Illustration Card */}
          <div className="bg-gradient-to-br from-indigo-50/70 via-purple-50/40 to-slate-50 border border-indigo-100/60 rounded-2xl p-4 text-center relative overflow-hidden group hover:border-indigo-200 transition-colors">
            <div className="relative z-10 space-y-2">
              <div className="w-full h-20 bg-white/80 backdrop-blur-xs rounded-xl flex items-center justify-center p-1.5 border border-indigo-50/50 overflow-hidden">
                <Image
                  src="/images/safebank-hero.svg"
                  alt="SafeBank AI Protection"
                  width={160}
                  height={90}
                  unoptimized
                  className="h-full w-auto object-contain"
                />
              </div>

              <div className="space-y-0.5">
                <h4 className="text-xs font-bold text-slate-800 tracking-tight">
                  {t.sidebar.seniorBannerTitle}
                </h4>
                <p className="text-[11px] font-semibold text-[#5345ED]">
                  {t.sidebar.seniorBannerSubtitle}
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
