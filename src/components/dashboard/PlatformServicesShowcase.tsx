'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Flag,
  Lock,
  Layers,
} from 'lucide-react';
import type { NavTab } from '@/components/layout/Sidebar';

interface PlatformServicesShowcaseProps {
  onSelectTab: (tab: NavTab) => void;
  isAdmin?: boolean;
  onLaunchStudio?: () => void;
}

interface ServiceCardSpec {
  id: string;
  title: string;
  badge: string;
  badgeTone: string;
  imageSrc: string;
  imageAlt: string;
  description: string;
  actionLabel: string;
  targetTab: NavTab;
  requiresAdmin?: boolean;
}

const CORE_SERVICES: ServiceCardSpec[] = [
  {
    id: 'sms',
    title: 'SMS Phishing Shield',
    badge: 'KYC & Link Guard',
    badgeTone: 'bg-indigo-50 text-[#5345ED]',
    imageSrc: '/images/service-sms.svg',
    imageAlt: 'SMS Phishing Shield illustration',
    description:
      'Detects fake bank KYC suspension notices, shortened phishing URLs, and unauthorized OTP harvesting messages in seconds.',
    actionLabel: 'Scan SMS Now',
    targetTab: 'sms-checker',
  },
  {
    id: 'whatsapp',
    title: 'WhatsApp Scam Guard',
    badge: 'Chat & QR Defense',
    badgeTone: 'bg-emerald-50 text-emerald-700',
    imageSrc: '/images/service-whatsapp.svg',
    imageAlt: 'WhatsApp Scam Guard illustration',
    description:
      'Identifies lottery prize lures, fake cashback QR traps, malicious APK drops, and impersonated customer support chats.',
    actionLabel: 'Check WhatsApp',
    targetTab: 'whatsapp-checker',
  },
  {
    id: 'voice',
    title: 'Vishing Call Analyzer',
    badge: 'Audio & Transcript AI',
    badgeTone: 'bg-amber-50 text-amber-700',
    imageSrc: '/images/service-voice.svg',
    imageAlt: 'Vishing Call Analyzer illustration',
    description:
      'Evaluates recorded call audio or speech transcripts to catch fake RBI/bank officials pressuring victims for OTPs or PINs.',
    actionLabel: 'Analyze Call',
    targetTab: 'call-analyzer',
  },
  {
    id: 'admin',
    title: 'Admin Threat Intelligence & Blacklist',
    badge: 'SOC & 1930 Ops',
    badgeTone: 'bg-slate-100 text-slate-700',
    imageSrc: '/images/service-admin.svg',
    imageAlt: 'Admin Threat Intelligence and Blacklist illustration',
    description:
      'Central command center to triage citizen scam reports, block malicious UPI handles & domains, and escalate threats to 1930.',
    actionLabel: 'Open Command Center',
    targetTab: 'admin',
    requiresAdmin: true,
  },
];

export default function PlatformServicesShowcase({
  onSelectTab,
  isAdmin = false,
  onLaunchStudio,
}: PlatformServicesShowcaseProps) {
  return (
    <section className="space-y-6" aria-label="SafeBank AI Platform Overview and Core Services">
      {/* Platform Overview Hero Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-xs relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 bg-indigo-50 border border-indigo-100 text-[#5345ED] text-[11px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5" />
              <span>What SafeBank AI Does</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-snug">
              Complete Digital Banking Protection Across SMS, WhatsApp, Voice &amp; UPI
            </h2>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              SafeBank AI combines real-time fraud heuristics, multilingual guidance (English, Hindi,
              Gujarati, and Hinglish), and a verified threat blacklist to stop financial scams before
              money leaves your account.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (onLaunchStudio) {
                    onLaunchStudio();
                  } else {
                    onSelectTab('sms-checker');
                  }
                }}
                className="inline-flex items-center gap-2 bg-[#5345ED] hover:bg-[#4335dc] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Launch Scam Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onSelectTab('report-scam')}
                className="inline-flex items-center gap-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report Scam to 1930</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectTab('safety-tips')}
                className="inline-flex items-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>60-Sec Safety Quiz</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[420px] rounded-2xl overflow-hidden border border-slate-100 bg-slate-50/50">
              <Image
                src="/images/safebank-hero.svg"
                alt="SafeBank AI Multi-Channel Financial Fraud Shield"
                width={420}
                height={300}
                unoptimized
                className="w-full h-auto block"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4 Core Services Visual Cards */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h3 className="text-lg font-black text-slate-900 tracking-tight">
              4 Core Protection Services
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Choose a dedicated SafeBank AI shield below for instant scam screening and threat response.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {CORE_SERVICES.map((service) => {
            const adminLocked = Boolean(service.requiresAdmin && !isAdmin);

            return (
              <div
                key={service.id}
                className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs hover:border-[#5345ED]/60 transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="rounded-2xl overflow-hidden border border-slate-100 bg-slate-50">
                    <Image
                      src={service.imageSrc}
                      alt={service.imageAlt}
                      width={180}
                      height={120}
                      unoptimized
                      className="w-full h-32 object-cover block"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${service.badgeTone}`}
                    >
                      {service.badge}
                    </span>
                    {adminLocked && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500">
                        <Lock className="w-3 h-3" />
                        Admin Role
                      </span>
                    )}
                  </div>

                  <h4 className="text-sm font-black text-slate-900 leading-snug">
                    {service.title}
                  </h4>

                  <p className="text-xs text-slate-500 leading-relaxed">
                    {service.description}
                  </p>
                </div>

                {adminLocked ? (
                  <Link
                    href="/sign-in"
                    className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 px-4 rounded-xl transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Admin Sign In</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectTab(service.targetTab)}
                    className="w-full inline-flex items-center justify-center gap-2 bg-indigo-50 hover:bg-[#5345ED] text-[#5345ED] hover:text-white text-xs font-bold py-2.5 px-4 rounded-xl transition-colors cursor-pointer"
                  >
                    <span>{service.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
