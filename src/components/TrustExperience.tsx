'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  computeSyncedStatValue,
  extractPostImpactCount,
  syncAutoStats,
  type CategoryItem,
  type DiaryItem,
  type ImpactStat,
  type PostItem,
  type SiteSettings
} from '@/lib/seedData';

interface SitePayload {
  settings: SiteSettings;
  stats: ImpactStat[];
  categories: CategoryItem[];
  posts: PostItem[];
  featuredPosts: PostItem[];
  diary: DiaryItem[];
}

interface TrustExperienceProps {
  initialData: SitePayload;
  isTrusteeMode?: boolean;
  trusteeEmail?: string;
  isDemoMode?: boolean;
  mustChangePassword?: boolean;
}

type EditableTarget =
  | { kind: 'hero'; id: 'main'; elementId: string; label: string }
  | { kind: 'stat'; id: string; elementId: string; label: string }
  | { kind: 'category'; id: string; elementId: string; label: string }
  | { kind: 'post'; id: string; categoryId: string; elementId: string; label: string }
  | { kind: 'diary'; id: string; elementId: string; label: string };

interface ExpenseRow {
  id: string;
  activity_date: string;
  category_id: string | null;
  category_name: string;
  activity_title: string;
  vendor_or_payee: string;
  amount_spent_inr: number;
  payment_mode: string;
  notes: string;
}

const DEMO_STORAGE_KEY = 'panchajanya_demo_site_data_v1';
const DEMO_EXPENSES_KEY = 'panchajanya_demo_expenses_v1';

const INITIAL_DEMO_EXPENSES: ExpenseRow[] = [
  {
    id: 'exp-1',
    activity_date: '2026-11-28',
    category_id: 'cat-food',
    category_name: 'Food Drives (Annadana)',
    activity_title: 'Sunday Annadana Groceries & Rice (450 Meals)',
    vendor_or_payee: 'Sri Lakshmi Wholesale Provisions',
    amount_spent_inr: 18500,
    payment_mode: 'UPI',
    notes: 'Bill #408 verified by trustee'
  },
  {
    id: 'exp-2',
    activity_date: '2026-11-25',
    category_id: 'cat-edu',
    category_name: 'Education Support',
    activity_title: 'Tumakuru 35 School Kits & Notebooks',
    vendor_or_payee: 'Vidya Book House',
    amount_spent_inr: 24500,
    payment_mode: 'Bank Transfer',
    notes: 'Includes school bags and geometry boxes'
  },
  {
    id: 'exp-3',
    activity_date: '2026-11-23',
    category_id: 'cat-health',
    category_name: 'Healthcare Camps',
    activity_title: 'Eye Camp Medicines & Reading Glasses',
    vendor_or_payee: 'Janata Medicals',
    amount_spent_inr: 14200,
    payment_mode: 'UPI',
    notes: '120 senior citizens screened'
  }
];

export default function TrustExperience({
  initialData,
  isTrusteeMode = false,
  trusteeEmail,
  isDemoMode = false,
  mustChangePassword = false
}: TrustExperienceProps) {
  const router = useRouter();
  const [data, setData] = useState<SitePayload>(initialData);
  const [lang, setLang] = useState<'kn' | 'en'>('kn');
  const [scrolled, setScrolled] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  // Same-Page Plain Cream + Green Card Login & Personal Password Overlay
  const [showLogin, setShowLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const [forcePasswordChange, setForcePasswordChange] = useState(Boolean(mustChangePassword));
  const [showPasswordModal, setShowPasswordModal] = useState(Boolean(mustChangePassword));
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  // Trustee AI Agent Composer
  const [showComposer, setShowComposer] = useState(false);
  const [rawNotes, setRawNotes] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string>('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [agentRec, setAgentRec] = useState<any>(null);
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentError, setAgentError] = useState('');

  // Trustee Audit Log & Donations Drawer
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [donations, setDonations] = useState<any[]>([]);

  // Inline Placeholder & Content Editor
  const [editingTarget, setEditingTarget] = useState<{ kind: EditableTarget['kind']; id: string } | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, string>>({});
  const [editMediaFile, setEditMediaFile] = useState<File | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editAssisting, setEditAssisting] = useState(false);
  const [editAssistNote, setEditAssistNote] = useState('');
  const [editError, setEditError] = useState('');
  const [inputLang, setInputLang] = useState<'en' | 'kn' | 'both'>('en');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [statOverrideAlert, setStatOverrideAlert] = useState<{
    statId: string;
    customVal: string;
    syncedVal: string;
  } | null>(null);
  const [syncNotice, setSyncNotice] = useState('');

  // Simple Non-Tech Activities Customization State
  const [showNewCatForm, setShowNewCatForm] = useState(false);
  const [newCatEn, setNewCatEn] = useState('');
  const [newCatKn, setNewCatKn] = useState('');
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState('');
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [confirmDeleteDiaryId, setConfirmDeleteDiaryId] = useState<string | null>(null);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddCatId, setQuickAddCatId] = useState('');
  const [quickTitleEn, setQuickTitleEn] = useState('');
  const [quickTitleKn, setQuickTitleKn] = useState('');
  const [quickCaptionEn, setQuickCaptionEn] = useState('');
  const [quickCaptionKn, setQuickCaptionKn] = useState('');
  const [quickLocation, setQuickLocation] = useState('Bengaluru');
  const [quickImpactCount, setQuickImpactCount] = useState('');
  const [quickFeatureTop, setQuickFeatureTop] = useState(true);
  const [quickMediaFile, setQuickMediaFile] = useState<File | null>(null);
  const [quickMediaPreview, setQuickMediaPreview] = useState('');
  const [quickMediaType, setQuickMediaType] = useState<'image' | 'video'>('image');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState('');

  const trackRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pausedTracksRef = useRef<Record<string, boolean>>({});

  // Trustee-Only Confidential Expense Spreadsheet Window
  const [showExpenseSheet, setShowExpenseSheet] = useState(false);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [expensesLoading, setExpensesLoading] = useState(false);
  const [expenseStatusMsg, setExpenseStatusMsg] = useState('');
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCatFilter, setExpenseCatFilter] = useState('ALL');
  const [confirmDeleteExpenseId, setConfirmDeleteExpenseId] = useState<string | null>(null);
  const [expenseAiNote, setExpenseAiNote] = useState('');
  const [expenseAiBusy, setExpenseAiBusy] = useState(false);
  const [expenseAiInsight, setExpenseAiInsight] = useState('');

  // AI-Assisted New Diary Form
  const [showNewDiaryForm, setShowNewDiaryForm] = useState(false);
  const [newDiaryTitleEn, setNewDiaryTitleEn] = useState('');
  const [newDiaryTitleKn, setNewDiaryTitleKn] = useState('');
  const [newDiaryExcerptEn, setNewDiaryExcerptEn] = useState('');
  const [newDiaryExcerptKn, setNewDiaryExcerptKn] = useState('');
  const [newDiaryBodyEn, setNewDiaryBodyEn] = useState('');
  const [newDiaryBodyKn, setNewDiaryBodyKn] = useState('');
  const [newDiaryDate, setNewDiaryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [diaryBusy, setDiaryBusy] = useState(false);

  // Public RAG Donor Chatbot (In-Page Expandable Window)
  const [showChat, setShowChat] = useState(false);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [chatQuestion, setChatQuestion] = useState('');
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'bot'; text: string }[]>([]);
  const [chatBusy, setChatBusy] = useState(false);

  // Mobile Menu, Diary Reader, Donate Form & AI Document Studio
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDiary, setActiveDiary] = useState<DiaryItem | null>(null);
  const [showDonateForm, setShowDonateForm] = useState(false);
  const [donorName, setDonorName] = useState('');
  const [donorContact, setDonorContact] = useState('');
  const [donorPan, setDonorPan] = useState('');
  const [donorAmount, setDonorAmount] = useState('');
  const [donorUtr, setDonorUtr] = useState('');
  const [donateBusy, setDonateBusy] = useState(false);
  const [gatewayPaying, setGatewayPaying] = useState(false);
  const [donateSuccess, setDonateSuccess] = useState('');
  const [donateError, setDonateError] = useState('');
  const [upiQrUrl, setUpiQrUrl] = useState('');
  const [upiDeepLink, setUpiDeepLink] = useState('');
  const [activeReceipt, setActiveReceipt] = useState<any | null>(null);
  const [serviceHealth, setServiceHealth] = useState<any | null>(null);

  const [socialPlatforms, setSocialPlatforms] = useState<string[]>(['wa', 'fb', 'x', 'ig', 'yt']);
  const [socialBroadcastResult, setSocialBroadcastResult] = useState<{
    title: string;
    results: { platform: string; status: string; detail: string }[];
    shareLinks: { wa: string; x: string; fb: string; igCaption: string; ytStudioUrl: string };
  } | null>(null);
  const [igCopied, setIgCopied] = useState(false);

  const [showDocModal, setShowDocModal] = useState(false);
  const [docType, setDocType] = useState<'event_report' | '80g_receipt_letter' | 'circular_invitation' | 'volunteer_appreciation'>('event_report');
  const [docLangMode, setDocLangMode] = useState<'en' | 'kn' | 'both'>('both');
  const [docNotes, setDocNotes] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [docCopied, setDocCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const catFluteTrackRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const catFluteThumbRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Restore local preview edits & listen for live cross-tab dynamic sync
  useEffect(() => {
    if (isDemoMode) {
      try {
        const saved = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as SitePayload;
          if (parsed?.settings && Array.isArray(parsed?.categories)) {
            const migratedStats = (parsed.stats || []).map((s) =>
              s.id === 'st-4' && s.is_placeholder && s.label_en === 'Active Volunteers'
                ? { ...s, label_en: 'Total Lives Impacted', label_kn: 'ಒಟ್ಟು ಫಲಾನುಭವಿಗಳು' }
                : s
            );
            setData({
              ...parsed,
              stats: syncAutoStats(migratedStats, parsed.posts || [], parsed.categories || [])
            });
          }
        }
      } catch {
        // Ignore malformed local storage
      }
    }

    let channel: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      channel = new BroadcastChannel('panchajanya_site_sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'SITE_DATA_UPDATED' && event.data?.payload) {
          const incoming = event.data.payload as SitePayload;
          setData({
            ...incoming,
            stats: syncAutoStats(incoming.stats || [], incoming.posts || [], incoming.categories || [])
          });
        } else if (event.data?.type === 'REFRESH_FROM_SERVER' && !isDemoMode) {
          refreshSiteData();
        }
      };
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === DEMO_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as SitePayload;
          if (parsed?.settings) {
            setData({
              ...parsed,
              stats: syncAutoStats(parsed.stats || [], parsed.posts || [], parsed.categories || [])
            });
          }
        } catch {
          // Ignore malformed storage payload
        }
      }
    };
    window.addEventListener('storage', onStorage);

    const onFocus = () => {
      if (!isDemoMode) refreshSiteData();
    };
    window.addEventListener('focus', onFocus);

    const intervalId = !isDemoMode ? window.setInterval(refreshSiteData, 15000) : 0;

    return () => {
      channel?.close();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [isDemoMode]);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  function applyNextData(next: SitePayload) {
    const syncedNext: SitePayload = {
      ...next,
      stats: syncAutoStats(next.stats, next.posts, next.categories)
    };
    setData(syncedNext);
    if (isDemoMode) {
      try {
        window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(syncedNext));
      } catch {
        // Ignore storage quota errors
      }
    }
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const ch = new BroadcastChannel('panchajanya_site_sync');
        ch.postMessage(
          isDemoMode
            ? { type: 'SITE_DATA_UPDATED', payload: syncedNext }
            : { type: 'REFRESH_FROM_SERVER' }
        );
        ch.close();
      } catch {
        // Ignore broadcast errors
      }
    }
  }

  function resetDemoData() {
    if (isDemoMode) {
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
    }
    setData(initialData);
    setEditingTarget(null);
  }

  // Single huge Trust logo progressively revealed on scroll over rich antique beige canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const logoImg = new window.Image();
    let logoLoaded = false;
    logoImg.onload = () => {
      logoLoaded = true;
    };
    logoImg.src = '/images/logo.png';

    let w = 0;
    let h = 0;
    let grad: CanvasGradient;
    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#f4e5c8');
      grad.addColorStop(0.5, '#ead4a9');
      grad.addColorStop(1, '#dcc08b');
    };
    resize();
    window.addEventListener('resize', resize);

    let t = 0;
    let smoothScroll = window.scrollY || 0;
    let raf = 0;
    const render = () => {
      t += 1;
      smoothScroll += ((window.scrollY || 0) - smoothScroll) * 0.085;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - h);
      const scrollPct = Math.min(1, Math.max(0, smoothScroll / maxScroll));

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Single massive Trust Logo spanning > viewport height, revealed progressively from top to bottom as user scrolls
      if (logoLoaded) {
        const aspect =
          logoImg.naturalWidth && logoImg.naturalHeight
            ? logoImg.naturalHeight / logoImg.naturalWidth
            : 1;
        const drawW = Math.max(w * 0.88, h * 1.48);
        const drawH = drawW * aspect;
        const cyStart = h * 0.05 + drawH * 0.5;
        const cyEnd = h * 0.95 - drawH * 0.5;
        const cy = cyStart + (cyEnd - cyStart) * scrollPct + Math.sin(t * 0.008) * 4;

        // Soft warm radial glow behind the huge background logo
        const halo = ctx.createRadialGradient(w * 0.5, cy, drawW * 0.08, w * 0.5, cy, drawW * 0.56);
        halo.addColorStop(0, 'rgba(253, 244, 220, 0.34)');
        halo.addColorStop(1, 'rgba(253, 244, 220, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.translate(w * 0.5, cy);
        ctx.drawImage(logoImg, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      }

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Gentle horizontal auto-scroll on collapsed category tracks (pauses on interaction/edit)
  useEffect(() => {
    let raf = 0;
    const step = () => {
      for (const [catId, el] of Object.entries(trackRefs.current)) {
        if (!el) continue;
        if (!expandedCats[catId] && !pausedTracksRef.current[catId] && editingTarget?.kind !== 'post') {
          if (el.scrollWidth > el.clientWidth + 4) {
            if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 2) {
              el.scrollLeft = 0;
            } else {
              el.scrollLeft += 0.45;
            }
          }
        }
        syncCatFluteThumb(catId);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [expandedCats, editingTarget]);

  // GPU-friendly CSS scroll vars (--scroll-y, --scroll-pct) & navbar scrolled state
  useEffect(() => {
    let rafId = 0;
    const updateScrollVars = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, y / maxScroll));
      document.documentElement.style.setProperty('--scroll-y', `${y.toFixed(1)}`);
      document.documentElement.style.setProperty('--scroll-pct', pct.toFixed(4));
      const nextScrolled = y > 36;
      setScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = requestAnimationFrame(updateScrollVars);
      }
    };

    updateScrollVars();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Scroll-triggered IntersectionObserver choreography for sections below the fold
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!els.length) return;

    const revealVisibleFallback = () => {
      const vh = window.innerHeight || 900;
      for (const el of els) {
        if (!el.classList.contains('is-revealed')) {
          const rect = el.getBoundingClientRect();
          if (rect.top < vh * 0.96) {
            el.classList.add('is-revealed');
          }
        }
      }
    };

    revealVisibleFallback();

    if (typeof IntersectionObserver === 'undefined') {
      els.forEach((el) => el.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' }
    );

    els.forEach((el) => {
      if (!el.classList.contains('is-revealed')) {
        observer.observe(el);
      }
    });

    window.addEventListener('scroll', revealVisibleFallback, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', revealVisibleFallback);
    };
  }, [data.categories.length, data.diary.length, data.stats.length, isTrusteeMode, lang]);

  useEffect(() => {
    if (slideIdx >= data.featuredPosts.length && data.featuredPosts.length > 0) {
      setSlideIdx(0);
    }
  }, [data.featuredPosts.length, slideIdx]);

  useEffect(() => {
    if (data.featuredPosts.length <= 1) return;
    const id = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % data.featuredPosts.length);
    }, 5500);
    return () => clearInterval(id);
  }, [data.featuredPosts.length]);

  async function refreshSiteData() {
    const query = isTrusteeMode ? '?includeHidden=1' : '';
    const res = await fetch(`/api/site-data${query}`, { cache: 'no-store' });
    if (res.ok) {
      setData(await res.json());
      router.refresh();
    }
  }

  async function parseManageResponse(res: Response, fallbackMsg: string): Promise<{ ok: boolean; json: any }> {
    let json: any = {};
    try {
      json = await res.json();
    } catch {
      json = {};
    }
    if (!res.ok) {
      if (res.status === 401) {
        const authMsg = 'Session expired. Please log in again as a trustee to save or delete changes.';
        setSyncNotice(authMsg);
        setLoginError(authMsg);
        setShowLogin(true);
      } else {
        setSyncNotice(json.error || fallbackMsg);
      }
      return { ok: false, json };
    }
    return { ok: true, json };
  }

  async function handleTrusteeLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginEmail, email: loginEmail, password: loginPassword })
      });
      const json = await res.json();
      if (!res.ok) {
        setLoginError(json.error || 'Login failed');
        setLoginLoading(false);
        return;
      }
      setShowLogin(false);
      router.push('/trustee');
      router.refresh();
    } catch {
      setLoginError('Network error while logging in.');
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError('');
    if (newPw !== confirmPw) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    if (newPw.length < 8 || !/[A-Za-z]/.test(newPw) || !/\d/.test(newPw)) {
      setPwError('Password must be 8+ characters and include both letters and numbers.');
      return;
    }
    if (newPw === curPw) {
      setPwError('New password must be different from your current/primary password.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw })
      });
      const json = await res.json();
      if (!res.ok) {
        setPwError(json.error || 'Could not update password.');
        setPwSaving(false);
        return;
      }
      setForcePasswordChange(false);
      setShowPasswordModal(false);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      setSyncNotice('Personal trustee password updated cleanly. Your account is now secured with your own password.');
      router.refresh();
    } catch {
      setPwError('Network error while updating password.');
    } finally {
      setPwSaving(false);
    }
  }

  async function handleAnalyzeWithAgent() {
    if (!rawNotes.trim()) return;
    setAgentBusy(true);
    setAgentError('');
    try {
      let uploadedUrl = mediaPreview || 'https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1200&q=85';

      if (mediaFile) {
        const uploaded = await uploadMediaOrPreview(mediaFile);
        uploadedUrl = uploaded.url;
      }

      const res = await fetch('/api/agent/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawNotes, mediaUrl: uploadedUrl, mediaType })
      });
      const json = await res.json();
      if (!res.ok) {
        setAgentError(json.error || 'AI analysis failed.');
        return;
      }
      if (json.recommendation) {
        setAgentRec({ ...json.recommendation, media_url: uploadedUrl, media_type: mediaType });
      }
    } catch {
      setAgentError('Network error while analyzing submission.');
    } finally {
      setAgentBusy(false);
    }
  }

  async function handleApprovePublish() {
    if (!agentRec) return;
    setAgentBusy(true);
    setAgentError('');
    try {
      const res = await fetch('/api/agent/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(agentRec)
      });
      const json = await res.json();
      if (!res.ok) {
        setAgentError(json.error || 'Could not publish activity.');
        return;
      }
      if (json.mode === 'demo' || isDemoMode) {
        const now = new Date();
        const nowIso = now.toISOString();
        const featuredUntil = new Date(
          now.getTime() + Number(agentRec.feature_in_marquee_days ?? 10) * 24 * 60 * 60 * 1000
        ).toISOString();
        let nextCategories = [...data.categories];
        let catId = agentRec.recommended_category_id as string | null;
        if (!catId && agentRec.create_new_category) {
          const newCat: CategoryItem = {
            id: `cat-${Date.now()}`,
            slug: agentRec.create_new_category.slug,
            name_kn: agentRec.create_new_category.name_kn,
            name_en: agentRec.create_new_category.name_en,
            motif: 'feather',
            sort_order: nextCategories.length + 1,
            is_visible: true,
            is_placeholder: false
          };
          nextCategories = [...nextCategories, newCat];
          catId = newCat.id;
        }
        const newPost: PostItem = {
          id: `post-${Date.now()}`,
          category_id: catId || nextCategories[0]?.id || 'cat-food',
          media_url: agentRec.media_url,
          media_type: agentRec.media_type || 'image',
          title_kn: agentRec.title_kn,
          title_en: agentRec.title_en,
          caption_kn: agentRec.caption_kn,
          caption_en: agentRec.caption_en,
          location: agentRec.location || 'Bengaluru',
          author_kn: 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ತಂಡ',
          author_en: 'Shree Paanchajanya Team',
          event_date: nowIso,
          featured_until: featuredUntil,
          impact_count:
            agentRec.impact_count !== undefined && agentRec.impact_count !== null
              ? Number(agentRec.impact_count)
              : null,
          sort_order: 0,
          likes_count: 0,
          is_placeholder: false
        };
        const nextPosts = [newPost, ...data.posts];
        const nextDiary = agentRec.should_create_diary
          ? [
            {
              id: `diary-${Date.now()}`,
              title_kn: agentRec.title_kn,
              title_en: agentRec.title_en,
              excerpt_kn: agentRec.diary_excerpt_kn || agentRec.caption_kn,
              excerpt_en: agentRec.diary_excerpt_en || agentRec.caption_en,
              body_kn: agentRec.diary_excerpt_kn || agentRec.caption_kn,
              body_en: agentRec.diary_excerpt_en || agentRec.caption_en,
              entry_date: nowIso.slice(0, 10),
              read_minutes: 3,
              is_placeholder: false
            },
            ...data.diary
          ]
          : data.diary;
        applyNextData({
          ...data,
          categories: nextCategories,
          posts: nextPosts,
          featuredPosts: nextPosts.filter((p) => p.featured_until && p.featured_until > nowIso),
          diary: nextDiary
        });
      } else {
        await refreshSiteData();
      }
      setShowComposer(false);
      await triggerSocialBroadcast({
        title_en: agentRec.title_en,
        title_kn: agentRec.title_kn,
        caption_en: agentRec.caption_en,
        caption_kn: agentRec.caption_kn,
        location: agentRec.location || 'Bengaluru',
        media_url: agentRec.media_url,
        media_type: agentRec.media_type || 'image'
      });
      setAgentRec(null);
      setRawNotes('');
      setMediaFile(null);
    } finally {
      setAgentBusy(false);
    }
  }

  async function handleReorderCategory(id: string, direction: 'up' | 'down') {
    const busyKey = `reorder-cat-${id}`;
    setActionBusyKey(busyKey);
    try {
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reorder_category', id, direction })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not reorder activity group.');
      if (!ok) return;

      const cats = [...data.categories];
      const idx = cats.findIndex((c) => c.id === id);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx >= 0 && swapIdx >= 0 && swapIdx < cats.length) {
        [cats[idx], cats[swapIdx]] = [cats[swapIdx], cats[idx]];
        applyNextData({
          ...data,
          categories: cats.map((c, orderIdx) => ({ ...c, sort_order: orderIdx + 1 }))
        });
      }
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
    } catch {
      setSyncNotice('Network error while reordering activity group.');
    } finally {
      setActionBusyKey(null);
    }
  }

  async function compressImageUnder1MB(rawFile: File): Promise<File> {
    const MAX_TARGET_BYTES = 980 * 1024; // Strictly under 1 MB
    if (
      typeof window === 'undefined' ||
      !rawFile.type.startsWith('image/') ||
      rawFile.type === 'image/gif' ||
      rawFile.size <= 1024 * 1024
    ) {
      return rawFile;
    }

    try {
      const imgUrl = URL.createObjectURL(rawFile);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = imgUrl;
      });
      URL.revokeObjectURL(imgUrl);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return rawFile;

      const maxEdgeSteps = [1920, 1600, 1280, 960, 760];
      const qualities = [0.84, 0.72, 0.60, 0.48, 0.36];
      const targetMime = rawFile.type === 'image/png' ? 'image/webp' : 'image/webp';
      const fallbackMime = 'image/jpeg';

      let bestBlob: Blob | null = null;
      let usedMime = targetMime;

      for (const maxEdge of maxEdgeSteps) {
        const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 1280) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 720) * scale));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        for (const q of qualities) {
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), targetMime, q)
          );
          const candidate =
            blob && blob.type === targetMime
              ? blob
              : await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), fallbackMime, q));

          if (candidate) {
            bestBlob = candidate;
            usedMime = candidate.type || fallbackMime;
            if (candidate.size <= MAX_TARGET_BYTES) {
              const ext = usedMime === 'image/webp' ? 'webp' : 'jpg';
              const cleanName = rawFile.name.replace(/\.[^.]+$/, '') || 'photo';
              return new File([candidate], `${cleanName}.${ext}`, {
                type: usedMime,
                lastModified: Date.now()
              });
            }
          }
        }
      }

      if (bestBlob && bestBlob.size < rawFile.size) {
        const ext = usedMime === 'image/webp' ? 'webp' : 'jpg';
        const cleanName = rawFile.name.replace(/\.[^.]+$/, '') || 'photo';
        return new File([bestBlob], `${cleanName}.${ext}`, {
          type: usedMime,
          lastModified: Date.now()
        });
      }
    } catch {
      // Fall back to original file if canvas decode fails
    }
    return rawFile;
  }

  async function uploadMediaOrPreview(file: File): Promise<{ url: string; type: 'image' | 'video' }> {
    const type: 'image' | 'video' = file.type.startsWith('video/') ? 'video' : 'image';
    const readyFile = type === 'image' ? await compressImageUnder1MB(file) : file;
    try {
      const signRes = await fetch('/api/cloudinary/sign', { method: 'POST' });
      const signData = await signRes.json();
      if (signData.configured) {
        const fd = new FormData();
        fd.append('file', readyFile);
        fd.append('api_key', signData.apiKey);
        fd.append('timestamp', String(signData.timestamp));
        fd.append('signature', signData.signature);
        fd.append('folder', signData.folder);
        const upRes = await fetch(
          `https://api.cloudinary.com/v1_1/${signData.cloudName}/${type}/upload`,
          { method: 'POST', body: fd }
        );
        const upJson = await upRes.json();
        if (upJson.secure_url) return { url: upJson.secure_url, type };
      }

      // Uploads to Supabase Storage ("trust-media" bucket) when configured, or local /public/uploads fallback
      const upFd = new FormData();
      upFd.append('file', readyFile);
      const upRes = await fetch('/api/upload', { method: 'POST', body: upFd });
      if (upRes.ok) {
        const upJson = await upRes.json();
        if (upJson.url) return { url: upJson.url, type };
      }
    } catch {
      // Fallback to object URL if offline
    }
    return { url: URL.createObjectURL(readyFile), type };
  }

  async function triggerSocialBroadcast(post: {
    title_en: string;
    title_kn: string;
    caption_en: string;
    caption_kn: string;
    location?: string;
    media_url?: string;
    media_type?: 'image' | 'video';
  }) {
    if (!socialPlatforms.length) return;
    try {
      setIgCopied(false);
      const res = await fetch('/api/social/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...post,
          platforms: socialPlatforms,
          site_url: typeof window !== 'undefined' ? window.location.origin : ''
        })
      });
      if (res.ok) {
        const json = await res.json();
        if (json.shareLinks) {
          setSocialBroadcastResult({
            title: post.title_en || post.title_kn,
            results: json.results || [],
            shareLinks: json.shareLinks
          });
        }
      }
    } catch {
      // Non-blocking broadcast error
    }
  }

  async function assistMissingFieldsClient(
    entityType: EditableTarget['kind'],
    fields: Record<string, string>,
    mode: 'missing' | 'polish' | 'en_to_kn' | 'kn_to_en' = 'missing'
  ): Promise<{ fields: Record<string, string>; generatedKeys: string[] }> {
    const res = await fetch('/api/agent/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entityType, fields, mode })
    });
    if (!res.ok) {
      return { fields, generatedKeys: [] };
    }
    const json = await res.json();
    return {
      fields: json.fields || fields,
      generatedKeys: Array.isArray(json.generatedKeys) ? json.generatedKeys : []
    };
  }

  function startEditing(kind: EditableTarget['kind'], id: string) {
    setEditError('');
    setEditAssistNote('');
    setStatOverrideAlert(null);
    setEditMediaFile(null);
    if (kind === 'hero') {
      setEditDraft({
        hero_title_en: data.settings.hero_title_en,
        hero_title_kn: data.settings.hero_title_kn,
        hero_desc_en: data.settings.hero_desc_en,
        hero_desc_kn: data.settings.hero_desc_kn,
        trust_address: data.settings.trust_address,
        trust_email: data.settings.trust_email,
        trust_phone: data.settings.trust_phone,
        upi_id: data.settings.upi_id
      });
    } else if (kind === 'stat') {
      const st = data.stats.find((s) => s.id === id);
      if (!st) return;
      setEditDraft({
        value_text: st.value_text,
        label_en: st.label_en,
        label_kn: st.label_kn
      });
    } else if (kind === 'category') {
      const cat = data.categories.find((c) => c.id === id);
      if (!cat) return;
      setEditDraft({
        name_en: cat.name_en,
        name_kn: cat.name_kn
      });
    } else if (kind === 'post') {
      const post = data.posts.find((p) => p.id === id);
      if (!post) return;
      setEditDraft({
        category_id: post.category_id,
        title_en: post.title_en,
        title_kn: post.title_kn,
        caption_en: post.caption_en,
        caption_kn: post.caption_kn,
        location: post.location,
        impact_count: post.impact_count != null ? String(post.impact_count) : '',
        media_url: post.media_url,
        media_type: post.media_type
      });
    } else if (kind === 'diary') {
      const entry = data.diary.find((d) => d.id === id);
      if (!entry) return;
      setEditDraft({
        title_en: entry.title_en,
        title_kn: entry.title_kn,
        excerpt_en: entry.excerpt_en,
        excerpt_kn: entry.excerpt_kn,
        body_en: entry.body_en,
        body_kn: entry.body_kn,
        entry_date: entry.entry_date
      });
    }
    setEditingTarget({ kind, id });
  }

  function jumpToAndEdit(item: EditableTarget) {
    startEditing(item.kind, item.id);
    setHighlightedId(item.elementId);
    window.setTimeout(() => {
      const el = document.getElementById(item.elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      }
    }, 60);
    window.setTimeout(() => {
      setHighlightedId((curr) => (curr === item.elementId ? null : curr));
    }, 2200);
  }

  async function handleAiFillInline(mode?: 'missing' | 'polish' | 'en_to_kn' | 'kn_to_en') {
    if (!editingTarget) return;
    const resolvedMode =
      mode || (inputLang === 'en' ? 'en_to_kn' : inputLang === 'kn' ? 'kn_to_en' : 'missing');
    setEditAssisting(true);
    setEditError('');
    setEditAssistNote('');
    try {
      const { fields, generatedKeys } = await assistMissingFieldsClient(editingTarget.kind, editDraft, resolvedMode);
      setEditDraft(fields);
      if (resolvedMode === 'en_to_kn' || resolvedMode === 'kn_to_en') {
        setInputLang('both');
      }
      setEditAssistNote(
        generatedKeys.length > 0
          ? resolvedMode === 'en_to_kn'
            ? 'AI translated into culturally natural Kannada — previewed below.'
            : resolvedMode === 'kn_to_en'
              ? 'AI translated into warm Trust English — previewed below.'
              : resolvedMode === 'polish'
                ? `AI polished & translated ${generatedKeys.length} field(s) in Kannada & English.`
                : `AI dynamically filled ${generatedKeys.length} missing field(s): ${generatedKeys.join(', ')}`
          : 'All fields are already filled.'
      );
    } catch {
      setEditError('AI assistant could not run right now.');
    } finally {
      setEditAssisting(false);
    }
  }

  async function persistStatWithMode(
    statId: string,
    draft: Record<string, string>,
    isManualOverride: boolean
  ) {
    setEditSaving(true);
    setEditError('');
    try {
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'replace_stat',
          id: statId,
          value_text: draft.value_text,
          label_en: draft.label_en,
          label_kn: draft.label_kn,
          is_manual_override: isManualOverride
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error || 'Could not save stat.');
        return;
      }

      applyNextData({
        ...data,
        stats: data.stats.map((s) =>
          s.id === statId
            ? {
              ...s,
              value_text: draft.value_text,
              label_en: draft.label_en,
              label_kn: draft.label_kn,
              is_manual_override: isManualOverride,
              is_placeholder: false
            }
            : s
        )
      });

      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setStatOverrideAlert(null);
      setEditingTarget(null);
      setEditAssistNote('');
      setSyncNotice(
        isManualOverride
          ? `Saved manual number "${draft.value_text}" — auto-sync disabled for this card.`
          : 'Saved and dynamically synced.'
      );
    } catch {
      setEditError('Network error while saving stat.');
    } finally {
      setEditSaving(false);
    }
  }

  async function handleResyncStat(statId: string) {
    const target = data.stats.find((s) => s.id === statId);
    if (!target) return;
    const busyKey = `resync-stat-${statId}`;
    setActionBusyKey(busyKey);
    try {
      const syncedVal = computeSyncedStatValue(target, data.posts, data.categories);
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resync_stat', id: statId })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not re-sync impact stat.');
      if (!ok) return;
      applyNextData({
        ...data,
        stats: data.stats.map((s) =>
          s.id === statId ? { ...s, value_text: syncedVal, is_manual_override: false } : s
        )
      });
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setSyncNotice(`Re-enabled dynamic sync for "${target.label_en}" (${syncedVal}).`);
    } catch {
      setSyncNotice('Network error while re-syncing impact stat.');
    } finally {
      setActionBusyKey(null);
    }
  }

  async function handleSyncAllEligible() {
    setActionBusyKey('sync-all-stats');
    try {
      const overrideCount = data.stats.filter((s) => s.is_manual_override).length;
      const syncedCount = data.stats.length - overrideCount;
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_all_stats' })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not sync live impact stats.');
      if (!ok) return;
      applyNextData({
        ...data,
        stats: syncAutoStats(data.stats, data.posts, data.categories)
      });
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setSyncNotice(
        `Synced ${syncedCount} live card(s). Skipped ${overrideCount} manual override(s) (not synced).`
      );
    } catch {
      setSyncNotice('Network error while syncing impact stats.');
    } finally {
      setActionBusyKey(null);
    }
  }

  async function saveInlineEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingTarget) return;
    setEditSaving(true);
    setEditError('');

    try {
      // Translate / fill dynamically based on the active trustee input language
      const optionalBlankAllowed = new Set(['media_url', 'media_type', 'category_id', 'impact_count']);
      const hasMissing = Object.entries(editDraft).some(
        ([k, v]) => !optionalBlankAllowed.has(k) && !String(v ?? '').trim()
      );
      let completedDraft = { ...editDraft };
      if (inputLang === 'en') {
        const assisted = await assistMissingFieldsClient(editingTarget.kind, completedDraft, 'en_to_kn');
        completedDraft = assisted.fields;
        setEditDraft(completedDraft);
      } else if (inputLang === 'kn') {
        const assisted = await assistMissingFieldsClient(editingTarget.kind, completedDraft, 'kn_to_en');
        completedDraft = assisted.fields;
        setEditDraft(completedDraft);
      } else if (hasMissing) {
        const assisted = await assistMissingFieldsClient(editingTarget.kind, completedDraft, 'missing');
        completedDraft = assisted.fields;
        setEditDraft(completedDraft);
      }

      if (editingTarget.kind === 'stat') {
        const statObj = data.stats.find((s) => s.id === editingTarget.id);
        const syncedVal = statObj
          ? computeSyncedStatValue(statObj, data.posts, data.categories)
          : completedDraft.value_text;
        const enteredVal = (completedDraft.value_text || '').trim();

        if (enteredVal !== syncedVal) {
          // Alert first before allowing a custom ("bluffed") number that won't sync
          setStatOverrideAlert({
            statId: editingTarget.id,
            customVal: enteredVal,
            syncedVal
          });
          setEditSaving(false);
          return;
        }
        await persistStatWithMode(editingTarget.id, completedDraft, false);
        return;
      }

      let action = '';
      let payload: Record<string, unknown> = {};

      if (editingTarget.kind === 'hero') {
        action = 'replace_settings';
        payload = { ...completedDraft };
      } else if (editingTarget.kind === 'category') {
        action = 'replace_category';
        payload = {
          id: editingTarget.id,
          name_en: completedDraft.name_en || completedDraft.name_kn,
          name_kn: completedDraft.name_kn || completedDraft.name_en
        };
      } else if (editingTarget.kind === 'post') {
        let mediaUrl = completedDraft.media_url;
        let mediaType = (completedDraft.media_type as 'image' | 'video') || 'image';

        if (editMediaFile) {
          const uploaded = await uploadMediaOrPreview(editMediaFile);
          mediaUrl = uploaded.url;
          mediaType = uploaded.type;
        }

        action = 'replace_post';
        const parsedCount =
          completedDraft.impact_count !== undefined && String(completedDraft.impact_count).trim() !== ''
            ? Number(completedDraft.impact_count)
            : null;
        payload = {
          id: editingTarget.id,
          category_id: completedDraft.category_id,
          title_en: completedDraft.title_en || completedDraft.title_kn,
          title_kn: completedDraft.title_kn || completedDraft.title_en,
          caption_en: completedDraft.caption_en || completedDraft.caption_kn,
          caption_kn: completedDraft.caption_kn || completedDraft.caption_en,
          location: completedDraft.location || 'Bengaluru',
          impact_count: parsedCount !== null && Number.isFinite(parsedCount) ? parsedCount : null,
          media_url: mediaUrl,
          media_type: mediaType
        };
      } else if (editingTarget.kind === 'diary') {
        action = 'replace_diary';
        payload = { id: editingTarget.id, ...completedDraft };
      }

      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload })
      });
      const json = await res.json();

      if (!res.ok) {
        setEditError(json.error || 'Could not save changes.');
        return;
      }

      const nowIso = new Date().toISOString();
      if (editingTarget.kind === 'hero') {
        applyNextData({
          ...data,
          settings: {
            ...data.settings,
            hero_title_en: completedDraft.hero_title_en,
            hero_title_kn: completedDraft.hero_title_kn,
            hero_desc_en: completedDraft.hero_desc_en,
            hero_desc_kn: completedDraft.hero_desc_kn,
            trust_address: completedDraft.trust_address,
            trust_email: completedDraft.trust_email,
            trust_phone: completedDraft.trust_phone,
            upi_id: completedDraft.upi_id,
            is_placeholder: false
          }
        });
      } else if (editingTarget.kind === 'category') {
        applyNextData({
          ...data,
          categories: data.categories.map((c) =>
            c.id === editingTarget.id
              ? {
                ...c,
                name_en: String(payload.name_en || c.name_en),
                name_kn: String(payload.name_kn || c.name_kn),
                is_placeholder: false
              }
              : c
          )
        });
      } else if (editingTarget.kind === 'post') {
        const nextPosts = data.posts.map((p) =>
          p.id === editingTarget.id
            ? {
              ...p,
              category_id: String(payload.category_id || p.category_id),
              title_en: String(payload.title_en || p.title_en),
              title_kn: String(payload.title_kn || p.title_kn),
              caption_en: String(payload.caption_en || p.caption_en),
              caption_kn: String(payload.caption_kn || p.caption_kn),
              location: String(payload.location || p.location),
              impact_count:
                payload.impact_count !== undefined ? (payload.impact_count as number | null) : p.impact_count,
              media_url: String(payload.media_url || p.media_url),
              media_type: (payload.media_type as 'image' | 'video') || p.media_type,
              is_placeholder: false
            }
            : p
        );
        applyNextData({
          ...data,
          posts: nextPosts,
          featuredPosts: nextPosts.filter((p) => p.featured_until && p.featured_until > nowIso)
        });
      } else if (editingTarget.kind === 'diary') {
        applyNextData({
          ...data,
          diary: data.diary.map((d) =>
            d.id === editingTarget.id
              ? {
                ...d,
                title_en: completedDraft.title_en,
                title_kn: completedDraft.title_kn,
                excerpt_en: completedDraft.excerpt_en,
                excerpt_kn: completedDraft.excerpt_kn,
                body_en: completedDraft.body_en,
                body_kn: completedDraft.body_kn,
                entry_date: completedDraft.entry_date,
                is_placeholder: false
              }
              : d
          )
        });
      }

      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setEditingTarget(null);
      setEditMediaFile(null);
      setEditAssistNote('');
    } catch {
      setEditError('Network error while saving changes.');
    } finally {
      setEditSaving(false);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatEn.trim() && !newCatKn.trim()) return;
    setCatBusy(true);
    setCatError('');
    try {
      const catMode = inputLang === 'en' ? 'en_to_kn' : inputLang === 'kn' ? 'kn_to_en' : 'missing';
      const assisted = await assistMissingFieldsClient(
        'category',
        {
          name_en: newCatEn.trim(),
          name_kn: newCatKn.trim()
        },
        catMode
      );
      const en = assisted.fields.name_en || newCatEn.trim() || newCatKn.trim();
      const kn = assisted.fields.name_kn || newCatKn.trim() || en;

      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create_category', name_en: en, name_kn: kn })
      });
      const json = await res.json();
      if (!res.ok) {
        setCatError(json.error || 'Could not create activity group.');
        return;
      }
      if (json.mode === 'demo' || isDemoMode) {
        const slug = `${en.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'cat'}-${Date.now().toString().slice(-4)}`;
        const created: CategoryItem = {
          id: `cat-${Date.now()}`,
          slug,
          name_en: en,
          name_kn: kn,
          motif: 'feather',
          sort_order: data.categories.length + 1,
          is_visible: true,
          is_placeholder: false
        };
        applyNextData({ ...data, categories: [...data.categories, created] });
        setQuickAddCatId(created.id);
      } else {
        if (json.data?.id) {
          setQuickAddCatId(json.data.id);
        }
        await refreshSiteData();
      }
      setSyncNotice(`Created activity group "${en}" — now available everywhere.`);
      setNewCatEn('');
      setNewCatKn('');
      setShowNewCatForm(false);
    } catch {
      setCatError('Network error while creating group.');
    } finally {
      setCatBusy(false);
    }
  }

  async function handleToggleCategoryVisibility(cat: CategoryItem) {
    const busyKey = `vis-cat-${cat.id}`;
    setActionBusyKey(busyKey);
    try {
      const nextVisible = !(cat.is_visible !== false);
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_category_visibility', id: cat.id, is_visible: nextVisible })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not update group visibility.');
      if (!ok) return;
      applyNextData({
        ...data,
        categories: data.categories.map((c) => (c.id === cat.id ? { ...c, is_visible: nextVisible } : c))
      });
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setSyncNotice(`"${cat.name_en}" is now ${nextVisible ? 'visible publicly' : 'hidden from public view'}.`);
    } catch {
      setSyncNotice('Network error while updating group visibility.');
    } finally {
      setActionBusyKey(null);
    }
  }

  async function handleDeleteCategory(id: string) {
    const target = data.categories.find((c) => c.id === id);
    const busyKey = `delete-cat-${id}`;
    setActionBusyKey(busyKey);
    try {
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_category', id })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not remove activity group.');
      if (!ok) return;
      const nowIso = new Date().toISOString();
      const nextPosts = data.posts.filter((p) => p.category_id !== id);
      applyNextData({
        ...data,
        categories: data.categories.filter((c) => c.id !== id),
        posts: nextPosts,
        featuredPosts: nextPosts.filter((p) => p.featured_until && p.featured_until > nowIso)
      });
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setConfirmDeleteCatId(null);
      setSyncNotice(`Deleted activity group "${target?.name_en || id}" and synchronized stats.`);
    } catch {
      setSyncNotice('Network error while removing activity group.');
    } finally {
      setActionBusyKey(null);
    }
  }

  function openQuickAddForCategory(catId: string) {
    setQuickAddCatId(catId);
    setQuickTitleEn('');
    setQuickTitleKn('');
    setQuickCaptionEn('');
    setQuickCaptionKn('');
    setQuickLocation('Bengaluru');
    setQuickImpactCount('');
    setQuickFeatureTop(true);
    setQuickMediaFile(null);
    setQuickMediaPreview('');
    setQuickMediaType('image');
    setQuickError('');
    setQuickAddOpen(true);
  }

  async function handleQuickAutoTranslate() {
    if (!quickTitleEn.trim() && !quickTitleKn.trim() && !quickCaptionEn.trim() && !quickCaptionKn.trim()) {
      setQuickError('Please enter at least a short title or description first.');
      return;
    }
    setQuickError('');
    setQuickBusy(true);
    try {
      const mode = inputLang === 'en' ? 'en_to_kn' : inputLang === 'kn' ? 'kn_to_en' : 'polish';
      const { fields } = await assistMissingFieldsClient(
        'post',
        {
          title_en: quickTitleEn,
          title_kn: quickTitleKn,
          caption_en: quickCaptionEn,
          caption_kn: quickCaptionKn,
          location: quickLocation
        },
        mode
      );
      setQuickTitleEn(fields.title_en || quickTitleEn);
      setQuickTitleKn(fields.title_kn || quickTitleKn);
      setQuickCaptionEn(fields.caption_en || quickCaptionEn);
      setQuickCaptionKn(fields.caption_kn || quickCaptionKn);
      setQuickLocation(fields.location || quickLocation);
      setInputLang('both');
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleQuickPublish(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTitleEn.trim() && !quickTitleKn.trim() && !quickCaptionEn.trim() && !quickCaptionKn.trim()) {
      setQuickError('Please add at least a title or short note (AI will fill the rest).');
      return;
    }
    setQuickBusy(true);
    setQuickError('');
    try {
      const mode = inputLang === 'en' ? 'en_to_kn' : inputLang === 'kn' ? 'kn_to_en' : 'missing';
      const assisted = await assistMissingFieldsClient(
        'post',
        {
          title_en: quickTitleEn,
          title_kn: quickTitleKn,
          caption_en: quickCaptionEn,
          caption_kn: quickCaptionKn,
          location: quickLocation
        },
        mode
      );
      const titleEn = assisted.fields.title_en || quickTitleEn.trim() || quickTitleKn.trim();
      const titleKn = assisted.fields.title_kn || quickTitleKn.trim() || titleEn;
      const captionEn = assisted.fields.caption_en || quickCaptionEn.trim() || titleEn;
      const captionKn = assisted.fields.caption_kn || quickCaptionKn.trim() || titleKn;
      const loc = assisted.fields.location || quickLocation.trim() || 'Bengaluru';

      let mediaUrl =
        quickMediaPreview ||
        'https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1200&q=85';
      let mediaType: 'image' | 'video' = quickMediaType;
      if (quickMediaFile) {
        const uploaded = await uploadMediaOrPreview(quickMediaFile);
        mediaUrl = uploaded.url;
        mediaType = uploaded.type;
      }

      const parsedQuickCount =
        quickImpactCount.trim() !== '' && Number.isFinite(Number(quickImpactCount))
          ? Number(quickImpactCount)
          : null;

      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_post',
          category_id: quickAddCatId,
          media_url: mediaUrl,
          media_type: mediaType,
          title_en: titleEn,
          title_kn: titleKn,
          caption_en: captionEn,
          caption_kn: captionKn,
          location: loc,
          impact_count: parsedQuickCount,
          feature_days: quickFeatureTop ? 10 : 0
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setQuickError(json.error || 'Could not publish activity.');
        return;
      }

      if (json.mode === 'demo' || isDemoMode) {
        const now = new Date();
        const nowIso = now.toISOString();
        const created: PostItem = {
          id: `post-${Date.now()}`,
          category_id: quickAddCatId,
          media_url: mediaUrl,
          media_type: mediaType,
          title_en: titleEn,
          title_kn: titleKn,
          caption_en: captionEn,
          caption_kn: captionKn,
          location: loc,
          author_kn: 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ತಂಡ',
          author_en: 'Shree Paanchajanya Team',
          event_date: nowIso,
          featured_until: quickFeatureTop
            ? new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString()
            : null,
          impact_count: parsedQuickCount,
          sort_order: data.posts.length + 1,
          likes_count: 0,
          is_placeholder: false
        };
        const nextPosts = [created, ...data.posts];
        applyNextData({
          ...data,
          posts: nextPosts,
          featuredPosts: nextPosts.filter((p) => p.featured_until && p.featured_until > nowIso)
        });
      } else {
        await refreshSiteData();
      }
      setQuickAddOpen(false);
      await triggerSocialBroadcast({
        title_en: titleEn,
        title_kn: titleKn,
        caption_en: captionEn,
        caption_kn: captionKn,
        location: loc,
        media_url: mediaUrl,
        media_type: mediaType
      });
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleReorderPost(post: PostItem, direction: 'prev' | 'next') {
    const busyKey = `reorder-post-${post.id}`;
    setActionBusyKey(busyKey);
    try {
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reorder_post',
          id: post.id,
          category_id: post.category_id,
          direction
        })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not reorder activity.');
      if (!ok) return;

      const catPosts = data.posts.filter((p) => p.category_id === post.category_id);
      const idx = catPosts.findIndex((p) => p.id === post.id);
      const swapIdx = direction === 'prev' ? idx - 1 : idx + 1;
      if (idx >= 0 && swapIdx >= 0 && swapIdx < catPosts.length) {
        [catPosts[idx], catPosts[swapIdx]] = [catPosts[swapIdx], catPosts[idx]];
        const otherPosts = data.posts.filter((p) => p.category_id !== post.category_id);
        const reorderedCatPosts = catPosts.map((p, i) => ({ ...p, sort_order: i + 1 }));
        applyNextData({ ...data, posts: [...reorderedCatPosts, ...otherPosts] });
      }
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
    } catch {
      setSyncNotice('Network error while reordering activity.');
    } finally {
      setActionBusyKey(null);
    }
  }

  async function handleTogglePostSpotlight(post: PostItem) {
    const busyKey = `pin-post-${post.id}`;
    setActionBusyKey(busyKey);
    try {
      const nowIso = new Date().toISOString();
      const currentlyPinned = Boolean(post.featured_until && post.featured_until > nowIso);
      const nextFeatured = !currentlyPinned;
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_post_spotlight', id: post.id, featured: nextFeatured })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not update spotlight pin.');
      if (!ok) return;

      const nextUntil = nextFeatured ? new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString() : null;
      const nextPosts = data.posts.map((p) => (p.id === post.id ? { ...p, featured_until: nextUntil } : p));
      applyNextData({
        ...data,
        posts: nextPosts,
        featuredPosts: nextPosts.filter((p) => p.featured_until && p.featured_until > nowIso)
      });
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setSyncNotice(
        nextFeatured ? 'Pinned to top featured spotlight.' : 'Removed from top featured spotlight.'
      );
    } catch {
      setSyncNotice('Network error while updating spotlight pin.');
    } finally {
      setActionBusyKey(null);
    }
  }

  async function handleDeletePost(id: string) {
    const target = data.posts.find((p) => p.id === id);
    const busyKey = `delete-post-${id}`;
    setActionBusyKey(busyKey);
    try {
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_post', id })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not delete activity post.');
      if (!ok) return;

      const nowIso = new Date().toISOString();
      const nextPosts = data.posts.filter((p) => p.id !== id);
      applyNextData({
        ...data,
        posts: nextPosts,
        featuredPosts: nextPosts.filter((p) => p.featured_until && p.featured_until > nowIso)
      });
      if (editingTarget?.kind === 'post' && editingTarget.id === id) {
        setEditingTarget(null);
      }
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setConfirmDeletePostId(null);
      setSyncNotice(`Deleted "${target?.title_en || 'activity'}" and synchronized live stats.`);
    } catch {
      setSyncNotice('Network error while deleting activity post.');
    } finally {
      setActionBusyKey(null);
    }
  }

  async function handleDeleteDiary(id: string) {
    const target = data.diary.find((d) => d.id === id);
    const busyKey = `delete-diary-${id}`;
    setActionBusyKey(busyKey);
    try {
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_diary', id })
      });
      const { ok, json } = await parseManageResponse(res, 'Could not delete diary entry.');
      if (!ok) return;

      applyNextData({
        ...data,
        diary: data.diary.filter((d) => d.id !== id)
      });
      if (editingTarget?.kind === 'diary' && editingTarget.id === id) {
        setEditingTarget(null);
      }
      if (activeDiary?.id === id) {
        setActiveDiary(null);
      }
      if (!isDemoMode && json.mode !== 'demo') {
        await refreshSiteData();
      }
      setConfirmDeleteDiaryId(null);
      setSyncNotice(`Deleted diary entry "${target?.title_en || 'entry'}" and synchronized updates.`);
    } catch {
      setSyncNotice('Network error while deleting diary entry.');
    } finally {
      setActionBusyKey(null);
    }
  }

  function syncCatFluteThumb(catId: string) {
    const el = trackRefs.current[catId];
    const track = catFluteTrackRefs.current[catId];
    const thumb = catFluteThumbRefs.current[catId];
    if (!el || !track || !thumb) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const pct = maxScroll > 2 ? Math.min(1, Math.max(0, el.scrollLeft / maxScroll)) : 0;
    const maxLeft = Math.max(0, track.clientWidth - (thumb.offsetWidth || 116));
    thumb.style.left = `${(pct * maxLeft).toFixed(1)}px`;
  }

  function handleHorizontalTrackPointerDown(catId: string, e: React.PointerEvent<HTMLDivElement>) {
    const track = catFluteTrackRefs.current[catId];
    const thumb = catFluteThumbRefs.current[catId];
    const el = trackRefs.current[catId];
    if (!track || !el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) return;
    e.preventDefault();
    pausedTracksRef.current[catId] = true;

    const scrubTo = (clientX: number) => {
      const rect = track.getBoundingClientRect();
      const thumbW = thumb?.offsetWidth || 116;
      const usableW = Math.max(1, rect.width - thumbW);
      const pct = Math.min(1, Math.max(0, (clientX - rect.left - thumbW / 2) / usableW));
      el.scrollLeft = pct * maxScroll;
      syncCatFluteThumb(catId);
    };

    scrubTo(e.clientX);
    const onMove = (ev: PointerEvent) => scrubTo(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      pausedTracksRef.current[catId] = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function scrollCategoryTrack(catId: string, dir: 'left' | 'right') {
    const el = trackRefs.current[catId];
    if (!el) return;
    el.scrollBy({ left: dir === 'left' ? -360 : 360, behavior: 'smooth' });
  }

  function persistDemoExpenses(rows: ExpenseRow[]) {
    if (!isTrusteeMode || !isDemoMode) return;
    try {
      window.localStorage.setItem(DEMO_EXPENSES_KEY, JSON.stringify(rows));
    } catch {
      // Ignore storage quota errors
    }
  }

  async function openExpenseSheet() {
    if (!isTrusteeMode) return;
    setShowExpenseSheet(true);
    setExpensesLoading(true);
    setExpenseStatusMsg('');
    try {
      const res = await fetch('/api/admin/expenses');
      if (res.ok) {
        const json = await res.json();
        if (json.mode === 'supabase') {
          setExpenses(json.expenses || []);
          return;
        }
      }
      // Demo mode (no Supabase yet)
      try {
        const saved = window.localStorage.getItem(DEMO_EXPENSES_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            setExpenses(parsed);
            return;
          }
        }
      } catch {
        // Ignore parse error
      }
      setExpenses(INITIAL_DEMO_EXPENSES);
      persistDemoExpenses(INITIAL_DEMO_EXPENSES);
    } finally {
      setExpensesLoading(false);
    }
  }

  function updateExpenseCell(id: string, patch: Partial<ExpenseRow>) {
    setExpenses((prev) => {
      const next = prev.map((row) => (row.id === id ? { ...row, ...patch } : row));
      persistDemoExpenses(next);
      return next;
    });
  }

  async function saveExpenseRow(row: ExpenseRow) {
    if (!isTrusteeMode) return;
    setExpenseStatusMsg('Saving...');
    try {
      const res = await fetch('/api/admin/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'upsert', row })
      });
      const json = await res.json();
      if (json.mode === 'demo' || isDemoMode) {
        persistDemoExpenses(expenses);
        setExpenseStatusMsg('Saved');
        return;
      }
      if (res.ok && json.data) {
        setExpenses((prev) => prev.map((r) => (r.id === row.id ? json.data : r)));
        setExpenseStatusMsg('Saved');
      } else {
        setExpenseStatusMsg(json.error || 'Error saving row');
      }
    } catch {
      setExpenseStatusMsg('Network error');
    }
  }

  async function addExpenseRow() {
    if (!isTrusteeMode) return;
    const defaultCat = data.categories[0];
    const newRow: ExpenseRow = {
      id: `exp-${Date.now()}`,
      activity_date: new Date().toISOString().slice(0, 10),
      category_id: defaultCat?.id || null,
      category_name: defaultCat?.name_en || 'General',
      activity_title: 'New Activity Expense',
      vendor_or_payee: '',
      amount_spent_inr: 0,
      payment_mode: 'UPI',
      notes: ''
    };
    const next = [newRow, ...expenses];
    setExpenses(next);
    persistDemoExpenses(next);
    await saveExpenseRow(newRow);
  }

  async function deleteExpenseRow(id: string) {
    if (!isTrusteeMode) return;
    const res = await fetch('/api/admin/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id })
    });
    const json = await res.json();
    const next = expenses.filter((r) => r.id !== id);
    setExpenses(next);
    if (json.mode === 'demo' || isDemoMode) {
      persistDemoExpenses(next);
    }
    setConfirmDeleteExpenseId(null);
    setExpenseStatusMsg('Row removed');
  }

  function exportExpensesCsv() {
    const headers = ['Date', 'Category', 'Activity / Purpose', 'Paid To / Vendor', 'Payment Mode', 'Amount Spent (INR)', 'Confidential Notes'];
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escapeCsv).join(','),
      ...expenses.map((r) =>
        [
          r.activity_date,
          r.category_name,
          r.activity_title,
          r.vendor_or_payee,
          r.payment_mode,
          r.amount_spent_inr,
          r.notes
        ]
          .map(escapeCsv)
          .join(',')
      )
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `panchajanya-confidential-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleExpenseAiParse(e: React.FormEvent) {
    e.preventDefault();
    if (!isTrusteeMode || !expenseAiNote.trim()) return;
    setExpenseAiBusy(true);
    setExpenseStatusMsg('AI parsing note...');
    try {
      const res = await fetch('/api/agent/expense-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'parse',
          note: expenseAiNote,
          categories: data.categories.map((c) => ({ id: c.id, name_en: c.name_en }))
        })
      });
      const json = await res.json();
      if (res.ok && json.row) {
        const newRow: ExpenseRow = {
          id: `exp-${Date.now()}`,
          activity_date: json.row.activity_date || new Date().toISOString().slice(0, 10),
          category_id: json.row.category_id || null,
          category_name: json.row.category_name || 'Trust Operations / Admin',
          activity_title: json.row.activity_title || expenseAiNote,
          vendor_or_payee: json.row.vendor_or_payee || '',
          amount_spent_inr: Number(json.row.amount_spent_inr || 0),
          payment_mode: json.row.payment_mode || 'UPI',
          notes: json.row.notes || ''
        };
        const next = [newRow, ...expenses];
        setExpenses(next);
        persistDemoExpenses(next);
        await saveExpenseRow(newRow);
        setExpenseAiNote('');
        setExpenseStatusMsg('AI added row');
      }
    } finally {
      setExpenseAiBusy(false);
    }
  }

  async function handleExpenseAiInsights() {
    if (!isTrusteeMode) return;
    setExpenseAiBusy(true);
    try {
      const res = await fetch('/api/agent/expense-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'insights', expenses })
      });
      const json = await res.json();
      if (res.ok && json.summary) {
        setExpenseAiInsight(json.summary);
      }
    } finally {
      setExpenseAiBusy(false);
    }
  }

  async function handleAiFillNewCategory() {
    if (!newCatEn.trim() && !newCatKn.trim()) return;
    setCatBusy(true);
    try {
      const mode = inputLang === 'en' ? 'en_to_kn' : inputLang === 'kn' ? 'kn_to_en' : 'missing';
      const assisted = await assistMissingFieldsClient(
        'category',
        {
          name_en: newCatEn.trim(),
          name_kn: newCatKn.trim()
        },
        mode
      );
      setNewCatEn(assisted.fields.name_en || newCatEn);
      setNewCatKn(assisted.fields.name_kn || newCatKn);
      setInputLang('both');
    } finally {
      setCatBusy(false);
    }
  }

  async function handleAiFillNewDiary() {
    setDiaryBusy(true);
    try {
      const mode = inputLang === 'en' ? 'en_to_kn' : inputLang === 'kn' ? 'kn_to_en' : 'polish';
      const assisted = await assistMissingFieldsClient(
        'diary',
        {
          title_en: newDiaryTitleEn,
          title_kn: newDiaryTitleKn,
          excerpt_en: newDiaryExcerptEn,
          excerpt_kn: newDiaryExcerptKn,
          body_en: newDiaryBodyEn,
          body_kn: newDiaryBodyKn,
          entry_date: newDiaryDate
        },
        mode
      );
      setNewDiaryTitleEn(assisted.fields.title_en || newDiaryTitleEn);
      setNewDiaryTitleKn(assisted.fields.title_kn || newDiaryTitleKn);
      setNewDiaryExcerptEn(assisted.fields.excerpt_en || newDiaryExcerptEn);
      setNewDiaryExcerptKn(assisted.fields.excerpt_kn || newDiaryExcerptKn);
      setNewDiaryBodyEn(assisted.fields.body_en || newDiaryBodyEn);
      setNewDiaryBodyKn(assisted.fields.body_kn || newDiaryBodyKn);
      setNewDiaryDate(assisted.fields.entry_date || newDiaryDate);
      setInputLang('both');
    } finally {
      setDiaryBusy(false);
    }
  }

  async function handleCreateDiary(e: React.FormEvent) {
    e.preventDefault();
    setDiaryBusy(true);
    try {
      const mode = inputLang === 'en' ? 'en_to_kn' : inputLang === 'kn' ? 'kn_to_en' : 'missing';
      const assisted = await assistMissingFieldsClient(
        'diary',
        {
          title_en: newDiaryTitleEn,
          title_kn: newDiaryTitleKn,
          excerpt_en: newDiaryExcerptEn,
          excerpt_kn: newDiaryExcerptKn,
          body_en: newDiaryBodyEn,
          body_kn: newDiaryBodyKn,
          entry_date: newDiaryDate
        },
        mode
      );
      const f = assisted.fields;
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create_diary', ...f })
      });
      const json = await res.json();
      if (json.mode === 'demo' || isDemoMode) {
        const created: DiaryItem = {
          id: `diary-${Date.now()}`,
          title_en: f.title_en,
          title_kn: f.title_kn,
          excerpt_en: f.excerpt_en,
          excerpt_kn: f.excerpt_kn,
          body_en: f.body_en,
          body_kn: f.body_kn,
          entry_date: f.entry_date,
          read_minutes: 3,
          is_placeholder: false
        };
        applyNextData({ ...data, diary: [created, ...data.diary] });
      } else {
        await refreshSiteData();
      }
      setShowNewDiaryForm(false);
      setNewDiaryTitleEn('');
      setNewDiaryTitleKn('');
      setNewDiaryExcerptEn('');
      setNewDiaryExcerptKn('');
      setNewDiaryBodyEn('');
      setNewDiaryBodyKn('');
    } finally {
      setDiaryBusy(false);
    }
  }

  const renderLockIcon = () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );

  const renderInputLangBar = (onTranslate?: () => void, busy?: boolean) => (
    <div className="input-lang-bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--gold-200)' }}>
          Type in:
        </span>
        <div className="input-lang-switch" role="group" aria-label="Form input language">
          <button
            type="button"
            className={`input-lang-pill ${inputLang === 'en' ? 'active' : ''}`}
            onClick={() => setInputLang('en')}
          >
            English
          </button>
          <button
            type="button"
            className={`input-lang-pill ${inputLang === 'kn' ? 'active' : ''}`}
            onClick={() => setInputLang('kn')}
          >
            ಕನ್ನಡ
          </button>
          <button
            type="button"
            className={`input-lang-pill ${inputLang === 'both' ? 'active' : ''}`}
            onClick={() => setInputLang('both')}
          >
            Both
          </button>
        </div>
      </div>
      {onTranslate && (
        <button
          type="button"
          disabled={busy}
          className="btn-secondary"
          style={{ padding: '5px 10px', fontSize: 13.5 }}
          onClick={onTranslate}
        >
          {busy ? (
            <>
              {renderChakraSpinner(14)}
              <span>AI Translating...</span>
            </>
          ) : inputLang === 'en' ? (
            'AI Translate → ಕನ್ನಡ'
          ) : inputLang === 'kn' ? (
            'AI Translate → English'
          ) : (
            'AI Polish Both'
          )}
        </button>
      )}
    </div>
  );

  const renderInlineEditActions = (saveLabel: string) => (
    <>
      {editAssistNote && (
        <div style={{ color: 'var(--gold-200)', fontSize: 13.5, lineHeight: 1.4 }}>{editAssistNote}</div>
      )}
      {editError && <div style={{ color: '#ffd2cc', fontSize: 14 }}>{editError}</div>}
      <div className="inline-edit-actions">
        <button
          type="button"
          disabled={editAssisting || editSaving}
          className="btn-secondary"
          style={{ padding: '8px 12px', fontSize: 14 }}
          onClick={() => handleAiFillInline('missing')}
        >
          {editAssisting ? (
            <>
              {renderChakraSpinner(14)}
              <span>AI Working...</span>
            </>
          ) : (
            'AI Fill Missing'
          )}
        </button>
        <button
          type="button"
          disabled={editAssisting || editSaving}
          className="btn-expand"
          style={{ padding: '8px 12px', fontSize: 14 }}
          onClick={() => handleAiFillInline('polish')}
        >
          {editAssisting ? (
            <>
              {renderChakraSpinner(14)}
              <span>AI Working...</span>
            </>
          ) : (
            'AI Polish & Translate All'
          )}
        </button>
        <button type="submit" disabled={editSaving || editAssisting} className="btn-nav-donate">
          {editSaving ? (
            <>
              {renderChakraSpinner(14)}
              <span>Saving...</span>
            </>
          ) : (
            saveLabel
          )}
        </button>
        <button type="button" className="btn-expand" onClick={() => setEditingTarget(null)}>
          Cancel
        </button>
      </div>
    </>
  );

  const DEMO_DONATIONS_KEY = 'panchajanya_demo_donations_v1';

  async function handleOpenAuditDrawer() {
    const [res, healthRes] = await Promise.all([
      fetch('/api/admin/manage'),
      fetch('/api/health').catch(() => null)
    ]);
    if (healthRes && healthRes.ok) {
      try {
        const hj = await healthRes.json();
        setServiceHealth(hj.services || null);
      } catch {
        // Ignore health parse error
      }
    }
    if (res.ok) {
      const json = await res.json();
      setAuditLogs(json.auditLogs || []);
      if (Array.isArray(json.donations) && json.donations.length > 0) {
        setDonations(json.donations);
      } else if (isDemoMode) {
        try {
          const saved = window.localStorage.getItem(DEMO_DONATIONS_KEY);
          const parsed = saved ? JSON.parse(saved) : [];
          setDonations(Array.isArray(parsed) ? parsed : []);
        } catch {
          setDonations([]);
        }
      } else {
        setDonations([]);
      }
    }
    setShowAuditModal(true);
  }

  function persistLocalDonation(donation: any) {
    try {
      const saved = window.localStorage.getItem(DEMO_DONATIONS_KEY);
      const list = saved ? JSON.parse(saved) : [];
      const next = [donation, ...(Array.isArray(list) ? list : [])];
      window.localStorage.setItem(DEMO_DONATIONS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  async function handleDonateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!donorName.trim() || !Number(donorAmount)) return;
    setDonateBusy(true);
    setDonateSuccess('');
    setDonateError('');
    try {
      const res = await fetch('/api/donations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donor_name: donorName,
          donor_contact: donorContact,
          donor_pan: donorPan,
          amount_inr: Number(donorAmount),
          utr_reference: donorUtr,
          payment_gateway: 'upi_manual'
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setDonateError(json.error || 'Could not submit donation.');
        return;
      }
      if (json.donation) {
        if (json.mode === 'demo' || isDemoMode) {
          persistLocalDonation(json.donation);
        }
        setDonateSuccess(
          lang === 'kn'
            ? 'ಧನ್ಯವಾದಗಳು! ನಿಮ್ಮ ದೇಣಿಗೆ ವಿವರಗಳನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ. ಟ್ರಸ್ಟಿಗಳ ಪರಿಶೀಲನೆಯ ನಂತರ 80G ರಸೀದಿ ನೀಡಲಾಗುತ್ತದೆ.'
            : 'Thank you! Your UPI transfer details are recorded. You can print your acknowledgement receipt below.'
        );
        setActiveReceipt(json.donation);
        setDonorName('');
        setDonorContact('');
        setDonorPan('');
        setDonorAmount('');
        setDonorUtr('');
      }
    } finally {
      setDonateBusy(false);
    }
  }

  async function handleOnlineGatewayPay() {
    setDonateError('');
    setDonateSuccess('');
    if (!donorName.trim() || !Number(donorAmount) || Number(donorAmount) < 1) {
      setDonateError(
        lang === 'kn'
          ? 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಹೆಸರು ಮತ್ತು ದೇಣಿಗೆ ಮೊತ್ತವನ್ನು ನಮೂದಿಸಿ.'
          : 'Please enter your name and a valid donation amount first.'
      );
      return;
    }
    setGatewayPaying(true);
    try {
      const orderRes = await fetch('/api/donations/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          donor_name: donorName,
          donor_contact: donorContact,
          donor_pan: donorPan,
          amount_inr: Number(donorAmount)
        })
      });
      const orderJson = await orderRes.json();
      if (!orderRes.ok) {
        setDonateError(orderJson.error || 'Unable to start online payment.');
        return;
      }
      if (!orderJson.gatewayConfigured) {
        setDonateError(
          lang === 'kn'
            ? 'ಆನ್‌ಲೈನ್ ಗೇಟ್‌ವೇ ಕೀಗಳು ಇನ್ನೂ ಹೊಂದಿಸಲಾಗಿಲ್ಲ — ಮೇಲಿನ UPI QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಅಥವಾ "Open UPI App" ಬಳಸಿ UTR ಸಲ್ಲಿಸಿ.'
            : 'Online Card/Netbanking gateway is ready once RAZORPAY_KEY_ID is added to .env.local. Meanwhile, scan the live UPI QR code or tap Open UPI App!'
        );
        return;
      }

      // Dynamically load Razorpay Checkout JS if not already loaded
      if (typeof window !== 'undefined' && !(window as any).Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://checkout.razorpay.com/v1/checkout.js';
          s.onload = () => resolve();
          s.onerror = () => reject(new Error('Failed to load Razorpay Checkout'));
          document.body.appendChild(s);
        });
      }

      const RazorpayCtor = (window as any).Razorpay;
      const rzp = new RazorpayCtor({
        key: orderJson.keyId,
        amount: orderJson.order.amount,
        currency: 'INR',
        name: 'Shree Paanchajanya Charitable Trust (R)',
        description: '80G Charitable Seva Donation',
        order_id: orderJson.order.id,
        prefill: {
          name: donorName,
          email: donorContact.includes('@') ? donorContact : undefined,
          contact: !donorContact.includes('@') ? donorContact : undefined
        },
        theme: { color: '#093d2c' },
        handler: async (response: any) => {
          const vRes = await fetch('/api/donations/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...response,
              donor_name: donorName,
              donor_contact: donorContact,
              donor_pan: donorPan,
              amount_inr: Number(donorAmount)
            })
          });
          const vJson = await vRes.json();
          if (vRes.ok && vJson.donation) {
            if (vJson.mode === 'demo' || isDemoMode) {
              persistLocalDonation(vJson.donation);
            }
            setDonateSuccess(
              lang === 'kn'
                ? `ಪಾವತಿ ಯಶಸ್ವಿಯಾಗಿದೆ! 80G ರಸೀದಿ ಸಂಖ್ಯೆ: ${vJson.donation.receipt_no}`
                : `Payment verified! Instant 80G Receipt No: ${vJson.donation.receipt_no}`
            );
            setActiveReceipt(vJson.donation);
            setDonorName('');
            setDonorContact('');
            setDonorPan('');
            setDonorAmount('');
            setDonorUtr('');
          } else {
            setDonateError(vJson.error || 'Payment verification failed.');
          }
        }
      });
      rzp.open();
    } catch {
      setDonateError('Could not launch online payment gateway.');
    } finally {
      setGatewayPaying(false);
    }
  }

  async function handleVerifyDonation(id: string) {
    const res = await fetch('/api/admin/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'verify_donation', id })
    });
    const json = await res.json();
    if (json.mode === 'demo' || isDemoMode) {
      const receiptNo = `SPCT-80G-${Date.now().toString().slice(-6)}`;
      const next = donations.map((d) =>
        d.id === id ? { ...d, status: 'verified', verified_by: trusteeEmail, receipt_no: receiptNo } : d
      );
      setDonations(next);
      try {
        window.localStorage.setItem(DEMO_DONATIONS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
    } else {
      await handleOpenAuditDrawer();
    }
  }

  function openDocWithPreset(
    presetType: typeof docType,
    presetNotes: string
  ) {
    setDocType(presetType);
    setDocNotes(presetNotes);
    setDocTitle('');
    setDocContent('');
    setDocCopied(false);
    setShowDocModal(true);
  }

  async function handleGenerateDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!docNotes.trim()) return;
    setDocBusy(true);
    setDocCopied(false);
    try {
      const res = await fetch('/api/agent/document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docType,
          notes: docNotes,
          langMode: docLangMode,
          address: data.settings.trust_address,
          phone: data.settings.trust_phone,
          email: data.settings.trust_email
        })
      });
      const json = await res.json();
      if (res.ok) {
        setDocTitle(json.title || 'Trust Document');
        setDocContent(json.content || '');
      }
    } finally {
      setDocBusy(false);
    }
  }

  async function handleChatSend(e: React.FormEvent) {
    e.preventDefault();
    if (!chatQuestion.trim()) return;
    const q = chatQuestion;
    setChatMessages((prev) => [...prev, { role: 'user', text: q }]);
    setChatQuestion('');
    setChatBusy(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          lang,
          siteContext: {
            settings: data.settings,
            stats: data.stats,
            categories: data.categories.filter((c) => c.is_visible !== false),
            posts: data.posts,
            diary: data.diary
          }
        })
      });
      const json = await res.json();
      setChatMessages((prev) => [...prev, { role: 'bot', text: json.answer || '' }]);
    } finally {
      setChatBusy(false);
    }
  }

  const placeholderItems: EditableTarget[] = [
    ...(data.settings.is_placeholder
      ? [
        {
          kind: 'hero' as const,
          id: 'main' as const,
          elementId: 'hero-section',
          label: lang === 'kn' ? 'ಮುಖಪುಟ ಶೀರ್ಷಿಕೆ ಮತ್ತು ವಿವರಣೆ' : 'Hero Title & Description'
        }
      ]
      : []),
    ...data.stats
      .filter((s) => s.is_placeholder)
      .map((s) => ({
        kind: 'stat' as const,
        id: s.id,
        elementId: `stat-${s.id}`,
        label: `Stat: ${lang === 'kn' ? s.label_kn : s.label_en}`
      })),
    ...data.categories
      .filter((c) => c.is_placeholder)
      .map((c) => ({
        kind: 'category' as const,
        id: c.id,
        elementId: `category-${c.id}`,
        label: `Category: ${lang === 'kn' ? c.name_kn : c.name_en}`
      })),
    ...data.posts
      .filter((p) => p.is_placeholder)
      .map((p) => ({
        kind: 'post' as const,
        id: p.id,
        categoryId: p.category_id,
        elementId: `post-${p.id}`,
        label: `Post: ${lang === 'kn' ? p.title_kn : p.title_en}`
      })),
    ...data.diary
      .filter((d) => d.is_placeholder)
      .map((d) => ({
        kind: 'diary' as const,
        id: d.id,
        elementId: `diary-${d.id}`,
        label: `Diary: ${lang === 'kn' ? d.title_kn : d.title_en}`
      }))
  ];

  const renderEditIcon = () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
    </svg>
  );

  const renderChakraSpinner = (size = 15) => (
    <img
      src="/images/chakra.png"
      alt=""
      aria-hidden="true"
      className="chakra-spinner"
      style={{ width: size, height: size }}
    />
  );

  return (
    <>
      <canvas ref={canvasRef} id="ambientCanvas" />

      <div className="container">
        {/* FLOATING NAVBAR */}
        <div className="nav-wrap">
          <nav className={`floating-nav ${scrolled ? 'is-scrolled' : ''}`}>
            <a href="#" className="brand">
              <img src="/images/logo.png" alt="Shree Paanchajanya Charitable Trust" className="brand-logo" />
              <div>
                <span className="brand-title">
                  {lang === 'kn' ? 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)' : 'Shree Paanchajanya Charitable Trust (R)'}
                </span>
                <span className="brand-sub">
                  {lang === 'kn' ? 'ಭರವಸೆಯ ಭವಿಷ್ಯಕ್ಕಾಗಿ' : 'For a Hopeful Future'}
                </span>
              </div>
            </a>

            <div className="nav-links">
              <a href="#activities">{lang === 'kn' ? 'ಚಟುವಟಿಕೆಗಳು' : 'Activities'}</a>
              <a href="#diary">{lang === 'kn' ? 'ದಿನಚರಿ' : 'Diary'}</a>
              <a href="#contact">{lang === 'kn' ? 'ಸಂಪರ್ಕಿಸಿ' : 'Contact'}</a>
              {isTrusteeMode ? (
                <>
                  <button onClick={() => setShowComposer(true)}>
                    {lang === 'kn' ? '+ ಹೊಸ ಪೋಸ್ಟ್ / ವೀಡಿಯೊ' : '+ New Post / Video'}
                  </button>
                  <button onClick={openExpenseSheet}>
                    {lang === 'kn' ? 'ಗೌಪ್ಯ ಖರ್ಚು ಪಟ್ಟಿ' : 'Expense Sheet'}
                  </button>
                  <button onClick={() => setShowDocModal(true)}>
                    {lang === 'kn' ? 'AI ದಾಖಲೆ ರಚನೆ' : 'AI Docs'}
                  </button>
                  <button onClick={handleOpenAuditDrawer}>
                    {lang === 'kn' ? 'ಲಾಗಿಂಗ್ & ದೇಣಿಗೆ' : 'Audit Log'}
                  </button>
                  <button onClick={handleLogout}>{lang === 'kn' ? 'ಲಾಗ್ ಔಟ್' : 'Logout'}</button>
                </>
              ) : (
                <button onClick={() => setShowLogin(true)}>
                  {lang === 'kn' ? 'ಟ್ರಸ್ಟಿ ಲಾಗಿನ್' : 'Trustee Login'}
                </button>
              )}
            </div>

            <div className="nav-actions">
              <div className="lang-switch">
                <button className={`lang-btn ${lang === 'kn' ? 'active' : ''}`} onClick={() => setLang('kn')}>
                  ಕನ್ನಡ
                </button>
                <button className={`lang-btn ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>
                  EN
                </button>
              </div>
              <a href="#contact" className="btn-nav-donate">
                {lang === 'kn' ? 'ಸಂಪರ್ಕಿಸಿ' : 'Contact Us'}
              </a>
              <button
                type="button"
                className="mobile-menu-btn"
                aria-label="Toggle Menu"
                onClick={() => setMobileMenuOpen((v) => !v)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>
            </div>
          </nav>

          {mobileMenuOpen && (
            <div className="mobile-nav-drawer">
              <a href="#activities" onClick={() => setMobileMenuOpen(false)}>
                {lang === 'kn' ? 'ಚಟುವಟಿಕೆಗಳು' : 'Activities'}
              </a>
              <a href="#diary" onClick={() => setMobileMenuOpen(false)}>
                {lang === 'kn' ? 'ದಿನಚರಿ' : 'Diary'}
              </a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)}>
                {lang === 'kn' ? 'ಸಂಪರ್ಕಿಸಿ' : 'Contact'}
              </a>
              {isTrusteeMode ? (
                <>
                  <button type="button" onClick={() => { setShowComposer(true); setMobileMenuOpen(false); }}>
                    {lang === 'kn' ? '+ ಹೊಸ ಪೋಸ್ಟ್ / ವೀಡಿಯೊ' : '+ New Post / Video (AI)'}
                  </button>
                  <button type="button" onClick={() => { openExpenseSheet(); setMobileMenuOpen(false); }}>
                    {lang === 'kn' ? 'ಗೌಪ್ಯ ಖರ್ಚು ಪಟ್ಟಿ' : 'Confidential Expense Sheet'}
                  </button>
                  <button type="button" onClick={() => { setShowDocModal(true); setMobileMenuOpen(false); }}>
                    {lang === 'kn' ? 'AI ದಾಖಲೆ ರಚನೆ' : 'AI Document Studio'}
                  </button>
                  <button type="button" onClick={() => { handleOpenAuditDrawer(); setMobileMenuOpen(false); }}>
                    {lang === 'kn' ? 'ಲಾಗಿಂಗ್ & ದೇಣಿಗೆ' : 'Audit Log & Donations'}
                  </button>
                  <button type="button" onClick={handleLogout}>
                    {lang === 'kn' ? 'ಲಾಗ್ ಔಟ್' : 'Logout'}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => { setShowLogin(true); setMobileMenuOpen(false); }}>
                  {lang === 'kn' ? 'ಟ್ರಸ್ಟಿ ಲಾಗಿನ್' : 'Trustee Login'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* TRUSTEE MODE: INITIAL PLACEHOLDER CHECKLIST */}
        {isTrusteeMode && (
          <section className="trustee-banner">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <strong>Trustee Workspace Active ({trusteeEmail})</strong>
                  <span className="sync-pill sync-pill--live">
                    Dynamic Sync Active · {data.stats.filter((s) => !s.is_manual_override).length} Live
                  </span>
                  {data.stats.some((s) => s.is_manual_override) && (
                    <span className="sync-pill sync-pill--override">
                      {data.stats.filter((s) => s.is_manual_override).length} Manual Override (Not Synced)
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 15, opacity: 0.9, marginTop: 4 }}>
                  {placeholderItems.length > 0
                    ? `${placeholderItems.length} placeholder items still need real data — click any item below to jump & resolve:`
                    : 'All initial placeholder items have been replaced with real trust data.'}
                </div>
                {syncNotice && (
                  <div
                    role="status"
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: '#fff6d8',
                      background: 'rgba(223, 180, 72, 0.16)',
                      border: '1px solid rgba(223, 180, 72, 0.4)',
                      borderRadius: 8,
                      padding: '6px 10px',
                      marginTop: 8
                    }}
                  >
                    {syncNotice}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-expand"
                  disabled={actionBusyKey === 'sync-all-stats'}
                  onClick={handleSyncAllEligible}
                >
                  {actionBusyKey === 'sync-all-stats' ? 'Syncing...' : 'Sync All Eligible'}
                </button>
                {isDemoMode && placeholderItems.length < 14 && (
                  <button type="button" className="btn-expand" onClick={resetDemoData}>
                    Reset Demo Data
                  </button>
                )}
                <button
                  type="button"
                  className="btn-expand"
                  onClick={() => {
                    setPwError('');
                    setCurPw('');
                    setNewPw('');
                    setConfirmPw('');
                    setShowPasswordModal(true);
                  }}
                >
                  <span>{lang === 'kn' ? 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಿಸಿ' : 'Change Password'}</span>
                </button>
                <button type="button" className="btn-expand" onClick={openExpenseSheet}>
                  {renderLockIcon()}
                  <span>{lang === 'kn' ? 'ಗೌಪ್ಯ ಖರ್ಚು ಪಟ್ಟಿ (Excel)' : 'Confidential Expense Sheet (Excel)'}</span>
                </button>
                <button type="button" className="btn-expand" onClick={() => setShowDocModal(true)}>
                  <span>{lang === 'kn' ? 'AI ದಾಖಲೆ ರಚನೆ' : 'AI Document Studio'}</span>
                </button>
                <button className="btn-nav-donate" onClick={() => setShowComposer(true)}>
                  + Upload Photo / Video with AI Agent
                </button>
              </div>
            </div>
            {placeholderItems.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                {placeholderItems.map((item) => (
                  <button
                    key={`${item.kind}-${item.id}`}
                    type="button"
                    className="placeholder-pill"
                    onClick={() => jumpToAndEdit(item)}
                    title="Jump to section and replace placeholder data"
                  >
                    {renderEditIcon()}
                    <span>Needs Real Data: {item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* HUGE 10-DAY FEATURED EVENT SWIPE-CARD MARQUEE */}
        {data.featuredPosts.length > 0 && (
          <section className="featured-marquee" aria-label="Featured Recent Events">
            <div className="swipe-viewport">
              <div
                className="swipe-track"
                style={{ transform: `translate3d(-${slideIdx * 100}%, 0, 0)` }}
              >
                {data.featuredPosts.map((post) => {
                  const cat = data.categories.find((c) => c.id === post.category_id);
                  const impactVal = extractPostImpactCount(post);
                  return (
                    <article className="swipe-slide" key={post.id}>
                      <div className="swipe-media">
                        {post.media_type === 'video' ? (
                          <video src={post.media_url} controls muted playsInline />
                        ) : (
                          <img src={post.media_url} alt={post.title_en} />
                        )}
                      </div>
                      <div className="swipe-content">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <span className="swipe-pill">
                            {cat ? `${lang === 'kn' ? cat.name_kn : cat.name_en} · ` : ''}
                            {lang === 'kn' ? 'ವಿಶೇಷ ಕಾರ್ಯಕ್ರಮ · 10 ದಿನ' : 'Featured Event · 10-Day Spotlight'}
                          </span>
                          {isTrusteeMode && (
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn-card-edit btn-card-edit--dark"
                                onClick={() =>
                                  jumpToAndEdit({
                                    kind: 'post',
                                    id: post.id,
                                    categoryId: post.category_id,
                                    elementId: `post-${post.id}`,
                                    label: post.title_en
                                  })
                                }
                              >
                                {renderEditIcon()}
                                <span>Edit Event</span>
                              </button>
                              <button
                                type="button"
                                className="btn-expand"
                                style={{ padding: '4px 10px', fontSize: 13.5 }}
                                onClick={() => handleTogglePostSpotlight(post)}
                              >
                                Unpin
                              </button>
                            </div>
                          )}
                        </div>
                        <h2 className="swipe-title">{lang === 'kn' ? post.title_kn : post.title_en}</h2>
                        <p className="swipe-desc">{lang === 'kn' ? post.caption_kn : post.caption_en}</p>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 14, color: 'var(--gold-200)', fontWeight: 600 }}>
                          <span>{post.location || 'Bengaluru'}</span>
                          <span>·</span>
                          <span>{String(post.event_date || '').slice(0, 10)}</span>
                          {impactVal > 0 && (
                            <>
                              <span>·</span>
                              <span>
                                {impactVal.toLocaleString('en-IN')} {lang === 'kn' ? 'ಜನರಿಗೆ ಸೇವೆ' : 'People Reached'}
                                {isTrusteeMode ? ' (Synced to Stats)' : ''}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="swipe-controls">
                          <div className="swipe-dots">
                            {data.featuredPosts.map((_, idx) => (
                              <button
                                key={idx}
                                className={`swipe-dot ${idx === slideIdx ? 'active' : ''}`}
                                onClick={() => setSlideIdx(idx)}
                                aria-label={`Slide ${idx + 1}`}
                              />
                            ))}
                          </div>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              className="swipe-arrow"
                              onClick={() =>
                                setSlideIdx((slideIdx - 1 + data.featuredPosts.length) % data.featuredPosts.length)
                              }
                            >
                              &lsaquo;
                            </button>
                            <button
                              className="swipe-arrow"
                              onClick={() => setSlideIdx((slideIdx + 1) % data.featuredPosts.length)}
                            >
                              &rsaquo;
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* HERO */}
        <section
          id="hero-section"
          className={`hero-card editable-anchor ${highlightedId === 'hero-section' ? 'edit-target-pulse' : ''}`}
        >
          <div className="logo-stage hero-crest-stage">
            <img src="/images/chakra.png" alt="" className="hero-chakra-spin" />
            <div className="logo-pedestal">
              <img
                src="/images/patron-crest.png"
                alt={lang === 'kn' ? 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಟ್ರಸ್ಟ್ ಮಾರ್ಗದರ್ಶಕರು' : 'Shree Paanchajanya Trust Patron'}
              />
            </div>
          </div>

          <div className="hero-center-copy">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div className="eyebrow">
                {lang === 'kn' ? 'ನೋಂದಾಯಿತ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್' : 'Registered Charitable Trust'}
              </div>
              {isTrusteeMode && (
                <button
                  type="button"
                  className="btn-card-edit"
                  onClick={() =>
                    editingTarget?.kind === 'hero' ? setEditingTarget(null) : startEditing('hero', 'main')
                  }
                >
                  {renderEditIcon()}
                  <span>{editingTarget?.kind === 'hero' ? 'Close' : 'Edit Hero & Info'}</span>
                </button>
              )}
            </div>
            <h1 className="hero-headline">
              {lang === 'kn' ? data.settings.hero_title_kn : data.settings.hero_title_en}
            </h1>
            <p className="hero-desc">
              {lang === 'kn' ? data.settings.hero_desc_kn : data.settings.hero_desc_en}
            </p>
            <div className="hero-cta-row">
              <a href="#activities" className="btn-primary">
                {lang === 'kn' ? 'ದೈನಂದಿನ ಚಟುವಟಿಕೆಗಳು' : 'Explore Activity Feed'}
              </a>
              <a href="#diary" className="btn-secondary">
                {lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ದಿನಚರಿ ಓದಿ' : 'Read Trust Diary'}
              </a>
            </div>

            {isTrusteeMode && editingTarget?.kind === 'hero' && (
              <form className="inline-edit-panel" onSubmit={saveInlineEdit}>
                <strong style={{ fontSize: 15 }}>Update Hero &amp; Trust Contact Settings</strong>
                {renderInputLangBar(() => handleAiFillInline(), editAssisting || editSaving)}
                <div className="inline-edit-grid">
                  {inputLang !== 'kn' && (
                    <label className="inline-field">
                      Hero Title (English)
                      <input
                        value={editDraft.hero_title_en || ''}
                        onChange={(e) => setEditDraft((prev) => ({ ...prev, hero_title_en: e.target.value }))}
                      />
                    </label>
                  )}
                  {inputLang !== 'en' && (
                    <label className="inline-field">
                      Hero Title (Kannada)
                      <input
                        value={editDraft.hero_title_kn || ''}
                        onChange={(e) => setEditDraft((prev) => ({ ...prev, hero_title_kn: e.target.value }))}
                      />
                    </label>
                  )}
                  {inputLang !== 'kn' && (
                    <label className="inline-field">
                      Hero Description (English)
                      <textarea
                        rows={3}
                        value={editDraft.hero_desc_en || ''}
                        onChange={(e) => setEditDraft((prev) => ({ ...prev, hero_desc_en: e.target.value }))}
                      />
                    </label>
                  )}
                  {inputLang !== 'en' && (
                    <label className="inline-field">
                      Hero Description (Kannada)
                      <textarea
                        rows={3}
                        value={editDraft.hero_desc_kn || ''}
                        onChange={(e) => setEditDraft((prev) => ({ ...prev, hero_desc_kn: e.target.value }))}
                      />
                    </label>
                  )}
                  <label className="inline-field">
                    Address
                    <input
                      value={editDraft.trust_address || ''}
                      onChange={(e) => setEditDraft((prev) => ({ ...prev, trust_address: e.target.value }))}
                    />
                  </label>
                  <label className="inline-field">
                    Phone
                    <input
                      value={editDraft.trust_phone || ''}
                      onChange={(e) => setEditDraft((prev) => ({ ...prev, trust_phone: e.target.value }))}
                    />
                  </label>
                </div>
                {renderInlineEditActions('Save & Mark Resolved')}
              </form>
            )}
          </div>
          <div className="logo-stage hero-crest-stage">
            <img src="/images/chakra.png" alt="" className="hero-chakra-spin" />
            <div className="logo-pedestal">
              <img src="/images/logo.png" alt="Shree Paanchajanya Logo" />
            </div>
          </div>
        </section>

        {/* 4-COLUMN GREEN IMPACT CARDS */}
        <section className="stats-grid">
          {data.stats.map((st, idx) => {
            const isEditingStat = editingTarget?.kind === 'stat' && editingTarget.id === st.id;
            const elId = `stat-${st.id}`;
            const liveSyncedVal = computeSyncedStatValue(st, data.posts, data.categories);
            const activeAlert = statOverrideAlert?.statId === st.id ? statOverrideAlert : null;
            return (
              <div
                id={elId}
                data-reveal="stat"
                className={`stat-card editable-anchor ${highlightedId === elId ? 'edit-target-pulse' : ''}`}
                style={{ flexDirection: 'column', alignItems: 'stretch', '--stagger': idx } as React.CSSProperties}
                key={st.id}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <div className="stat-val">{st.value_text}</div>
                    <div className="stat-lbl">{lang === 'kn' ? st.label_kn : st.label_en}</div>
                    {isTrusteeMode && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                        <span className={`sync-pill ${st.is_manual_override ? 'sync-pill--override' : 'sync-pill--live'}`}>
                          {st.is_manual_override ? 'Manual Override · Not Synced' : 'Live Synced'}
                        </span>
                        {st.is_manual_override && (
                          <button
                            type="button"
                            className="btn-card-edit btn-card-edit--dark"
                            style={{ padding: '2px 7px', fontSize: 13 }}
                            onClick={() => handleResyncStat(st.id)}
                          >
                            Re-Sync ({liveSyncedVal})
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {isTrusteeMode && (
                    <button
                      type="button"
                      className="btn-card-edit btn-card-edit--dark"
                      onClick={() => (isEditingStat ? setEditingTarget(null) : startEditing('stat', st.id))}
                    >
                      {renderEditIcon()}
                      <span>{isEditingStat ? 'Close' : 'Edit'}</span>
                    </button>
                  )}
                </div>

                {isTrusteeMode && isEditingStat && (
                  <form className="inline-edit-panel" onSubmit={saveInlineEdit}>
                    {renderInputLangBar(() => handleAiFillInline(), editAssisting || editSaving)}
                    <label className="inline-field">
                      <span>Value (Live Synced: {liveSyncedVal})</span>
                      <input
                        value={editDraft.value_text || ''}
                        onChange={(e) => {
                          setStatOverrideAlert(null);
                          setEditDraft((prev) => ({ ...prev, value_text: e.target.value }));
                        }}
                      />
                    </label>
                    {inputLang !== 'kn' && (
                      <label className="inline-field">
                        Label (English)
                        <input
                          value={editDraft.label_en || ''}
                          onChange={(e) => setEditDraft((prev) => ({ ...prev, label_en: e.target.value }))}
                        />
                      </label>
                    )}
                    {inputLang !== 'en' && (
                      <label className="inline-field">
                        Label (Kannada)
                        <input
                          value={editDraft.label_kn || ''}
                          onChange={(e) => setEditDraft((prev) => ({ ...prev, label_kn: e.target.value }))}
                        />
                      </label>
                    )}

                    {activeAlert && (
                      <div className="override-alert-box" role="alert">
                        <strong>Alert: Custom Number Differs from Live Sync</strong>
                        <span>
                          You entered <strong>{activeAlert.customVal}</strong>, while the live synced value is{' '}
                          <strong>{activeAlert.syncedVal}</strong>. Allowing this manual number will disable dynamic
                          sync for this card so it is never overwritten.
                        </span>
                        <div className="inline-edit-actions">
                          <button
                            type="button"
                            disabled={editSaving}
                            className="btn-nav-donate"
                            style={{ padding: '7px 11px', fontSize: 13.5 }}
                            onClick={() => persistStatWithMode(st.id, editDraft, true)}
                          >
                            Allow &amp; Do Not Sync
                          </button>
                          <button
                            type="button"
                            className="btn-expand"
                            style={{ padding: '7px 11px', fontSize: 13.5 }}
                            onClick={() => {
                              setStatOverrideAlert(null);
                              setEditDraft((prev) => ({ ...prev, value_text: activeAlert.syncedVal }));
                            }}
                          >
                            Use Live Synced ({activeAlert.syncedVal})
                          </button>
                        </div>
                      </div>
                    )}

                    {renderInlineEditActions('Save & Resolve')}
                  </form>
                )}
              </div>
            );
          })}
        </section>

        {/* CATEGORIES + HORIZONTAL AUTO-SCROLLING FEED */}
        <main className="main-stack">
          <section id="activities">
            <div className="section-head" data-reveal="heading">
              <h2 className="section-title">
                {lang === 'kn' ? 'ವಿಭಾಗವಾರು ಸೇವಾ ಕ್ಷಣಗಳು' : 'Activities by Category'}
              </h2>
              {isTrusteeMode && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setShowNewCatForm((v) => !v)}
                  >
                    {showNewCatForm
                      ? lang === 'kn'
                        ? 'ಮುಚ್ಚಿ'
                        : 'Close'
                      : lang === 'kn'
                        ? '+ ಹೊಸ ವಿಭಾಗ ಸೇರಿಸಿ'
                        : '+ Add New Activity Group'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={openExpenseSheet}
                  >
                    {renderLockIcon()}
                    <span>{lang === 'kn' ? 'ಗೌಪ್ಯ ಖರ್ಚು ಪಟ್ಟಿ' : 'Confidential Expense Sheet'}</span>
                  </button>
                  {data.categories[0] && (
                    <button
                      type="button"
                      className="btn-nav-donate"
                      onClick={() => openQuickAddForCategory(data.categories[0].id)}
                    >
                      {lang === 'kn' ? '+ ಫೋಟೋ / ವೀಡಿಯೊ ಸೇರಿಸಿ' : '+ Add Photo / Video'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {isTrusteeMode && (
              <div className="simple-helper-note">
                <span>
                  {lang === 'kn'
                    ? 'ಸುಲಭ ನಿರ್ವಹಣೆ: ಯಾವುದೇ ವಿಭಾಗದೊಳಗೆ "+ ಫೋಟೋ / ವೀಡಿಯೊ ಸೇರಿಸಿ" ಒತ್ತಿ ಪೋಸ್ಟ್ ಹಾಕಿ. "ಮರೆಮಾಡಿ" ಒತ್ತಿದರೆ ಸಾರ್ವಜನಿಕರಿಗೆ ಕಾಣುವುದಿಲ್ಲ.'
                    : 'Easy Controls: Tap "+ Add Photo / Video" inside any group to post, use arrows to reorder, or "Hide" to pause a group from visitors.'}
                </span>
              </div>
            )}

            {isTrusteeMode && showNewCatForm && (
              <form className="inline-edit-panel" style={{ marginBottom: 18 }} onSubmit={handleCreateCategory}>
                <strong style={{ fontSize: 16 }}>
                  {lang === 'kn' ? 'ಹೊಸ ಚಟುವಟಿಕೆ ವಿಭಾಗ ರಚಿಸಿ' : 'Create New Activity Category'}
                </strong>
                {renderInputLangBar(handleAiFillNewCategory, catBusy)}
                <div className="inline-edit-grid">
                  {inputLang !== 'kn' && (
                    <label className="inline-field">
                      Category Name (English)
                      <input
                        placeholder="e.g., Orphanage Support, Blanket Drive"
                        value={newCatEn}
                        onChange={(e) => setNewCatEn(e.target.value)}
                      />
                    </label>
                  )}
                  {inputLang !== 'en' && (
                    <label className="inline-field">
                      Category Name (Kannada)
                      <input
                        placeholder="ಉದಾ: ಅನಾಥಾಶ್ರಮ ಸೇವೆ"
                        value={newCatKn}
                        onChange={(e) => setNewCatKn(e.target.value)}
                      />
                    </label>
                  )}
                </div>
                {catError && (
                  <div style={{ color: '#b91c1c', fontWeight: 600, fontSize: 13.5, marginTop: 8 }}>{catError}</div>
                )}
                <div className="inline-edit-actions">
                  <button
                    type="button"
                    disabled={catBusy || (!newCatEn.trim() && !newCatKn.trim())}
                    className="btn-secondary"
                    style={{ padding: '8px 12px', fontSize: 14 }}
                    onClick={handleAiFillNewCategory}
                  >
                    {catBusy ? (
                      <>
                        {renderChakraSpinner(14)}
                        <span>AI Working...</span>
                      </>
                    ) : (
                      'AI Fill KN & EN'
                    )}
                  </button>
                  <button type="submit" disabled={catBusy || (!newCatEn.trim() && !newCatKn.trim())} className="btn-nav-donate">
                    {catBusy ? (
                      <>
                        {renderChakraSpinner(14)}
                        <span>Creating...</span>
                      </>
                    ) : (
                      'Create Group'
                    )}
                  </button>
                  <button type="button" className="btn-expand" onClick={() => setShowNewCatForm(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="category-sections">
              {(isTrusteeMode ? data.categories : data.categories.filter((c) => c.is_visible !== false)).map(
                (cat, idx, visibleCats) => {
                  const catPosts = data.posts.filter((p) => p.category_id === cat.id);
                  const isExpanded = Boolean(expandedCats[cat.id]);
                  const isEditingCat = editingTarget?.kind === 'category' && editingTarget.id === cat.id;
                  const catElId = `category-${cat.id}`;
                  const isHidden = cat.is_visible === false;
                  const nowIso = new Date().toISOString();
                  return (
                    <React.Fragment key={cat.id}>
                      <div
                        id={catElId}
                        data-reveal="category"
                        className={`category-block editable-anchor ${isHidden ? 'is-hidden-public' : ''} ${highlightedId === catElId ? 'edit-target-pulse' : ''
                          }`}
                      >
                        <div className="category-bar">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <h3 className="category-name">{lang === 'kn' ? cat.name_kn : cat.name_en}</h3>
                            <span className="category-count">{catPosts.length}</span>
                            {isTrusteeMode && isHidden && (
                              <span className="hidden-badge">
                                {lang === 'kn' ? 'ಸಾರ್ವಜನಿಕರಿಗೆ ಮರೆಮಾಡಲಾಗಿದೆ' : 'Hidden from Visitors'}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            {isTrusteeMode && (
                              <>
                                <button
                                  type="button"
                                  className="btn-nav-donate"
                                  style={{ padding: '7px 12px', fontSize: 14 }}
                                  onClick={() => openQuickAddForCategory(cat.id)}
                                >
                                  {lang === 'kn' ? '+ ಫೋಟೋ / ವೀಡಿಯೊ' : '+ Add Photo / Video'}
                                </button>
                                <button
                                  type="button"
                                  className="btn-card-edit btn-card-edit--dark"
                                  onClick={() =>
                                    isEditingCat ? setEditingTarget(null) : startEditing('category', cat.id)
                                  }
                                >
                                  {renderEditIcon()}
                                  <span>{isEditingCat ? 'Close' : 'Rename'}</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn-expand"
                                  onClick={() => handleToggleCategoryVisibility(cat)}
                                >
                                  {isHidden ? (lang === 'kn' ? 'ತೋರಿಸಿ' : 'Show') : lang === 'kn' ? 'ಮರೆಮಾಡಿ' : 'Hide'}
                                </button>
                                <button
                                  type="button"
                                  className="btn-expand"
                                  disabled={idx === 0}
                                  onClick={() => handleReorderCategory(cat.id, 'up')}
                                >
                                  Up
                                </button>
                                <button
                                  type="button"
                                  className="btn-expand"
                                  disabled={idx === visibleCats.length - 1}
                                  onClick={() => handleReorderCategory(cat.id, 'down')}
                                >
                                  Down
                                </button>
                                {confirmDeleteCatId === cat.id ? (
                                  <>
                                    <button
                                      type="button"
                                      className="btn-danger-soft"
                                      disabled={actionBusyKey === `delete-cat-${cat.id}`}
                                      onClick={() => handleDeleteCategory(cat.id)}
                                    >
                                      {actionBusyKey === `delete-cat-${cat.id}` ? 'Deleting...' : 'Confirm Delete'}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-expand"
                                      disabled={actionBusyKey === `delete-cat-${cat.id}`}
                                      onClick={() => setConfirmDeleteCatId(null)}
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn-danger-soft"
                                    onClick={() => setConfirmDeleteCatId(cat.id)}
                                  >
                                    Delete
                                  </button>
                                )}
                              </>
                            )}
                            {!isExpanded && catPosts.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  className="track-scroll-btn"
                                  aria-label="Scroll left"
                                  onClick={() => scrollCategoryTrack(cat.id, 'left')}
                                >
                                  &lsaquo;
                                </button>
                                <button
                                  type="button"
                                  className="track-scroll-btn"
                                  aria-label="Scroll right"
                                  onClick={() => scrollCategoryTrack(cat.id, 'right')}
                                >
                                  &rsaquo;
                                </button>
                              </>
                            )}
                            <button
                              className="btn-expand"
                              onClick={() => setExpandedCats((prev) => ({ ...prev, [cat.id]: !isExpanded }))}
                            >
                              {isExpanded
                                ? lang === 'kn'
                                  ? 'ಕುಗ್ಗಿಸಿ'
                                  : 'Collapse'
                                : lang === 'kn'
                                  ? 'ವಿಸ್ತರಿಸಿ'
                                  : 'Expand'}
                            </button>
                          </div>
                        </div>

                        {isTrusteeMode && isEditingCat && (
                          <form className="inline-edit-panel" style={{ marginBottom: 16 }} onSubmit={saveInlineEdit}>
                            {renderInputLangBar(() => handleAiFillInline(), editAssisting || editSaving)}
                            <div className="inline-edit-grid">
                              {inputLang !== 'kn' && (
                                <label className="inline-field">
                                  Category Name (English)
                                  <input
                                    value={editDraft.name_en || ''}
                                    onChange={(e) => setEditDraft((prev) => ({ ...prev, name_en: e.target.value }))}
                                  />
                                </label>
                              )}
                              {inputLang !== 'en' && (
                                <label className="inline-field">
                                  Category Name (Kannada)
                                  <input
                                    value={editDraft.name_kn || ''}
                                    onChange={(e) => setEditDraft((prev) => ({ ...prev, name_kn: e.target.value }))}
                                  />
                                </label>
                              )}
                            </div>
                            {renderInlineEditActions('Save & Resolve')}
                          </form>
                        )}

                        <div
                          ref={(el) => {
                            trackRefs.current[cat.id] = el;
                          }}
                          className={`category-track ${isExpanded ? 'is-expanded' : ''}`}
                          onScroll={() => syncCatFluteThumb(cat.id)}
                          onMouseEnter={() => {
                            pausedTracksRef.current[cat.id] = true;
                          }}
                          onMouseLeave={() => {
                            pausedTracksRef.current[cat.id] = false;
                          }}
                          onTouchStart={() => {
                            pausedTracksRef.current[cat.id] = true;
                          }}
                          onTouchEnd={() => {
                            pausedTracksRef.current[cat.id] = false;
                          }}
                        >
                          {catPosts.length === 0 ? (
                            <div
                              style={{
                                padding: 24,
                                borderRadius: 14,
                                background: 'rgba(255,255,255,0.08)',
                                color: 'var(--green-100)',
                                fontSize: 15.5
                              }}
                            >
                              {isTrusteeMode
                                ? 'No photos or videos here yet. Click "+ Add Photo / Video" above to add one.'
                                : 'Updates coming soon.'}
                            </div>
                          ) : (
                            catPosts.map((post, postIdx) => {
                              const isEditingPost = editingTarget?.kind === 'post' && editingTarget.id === post.id;
                              const postElId = `post-${post.id}`;
                              const isPinned = Boolean(post.featured_until && post.featured_until > nowIso);
                              return (
                                <article
                                  id={postElId}
                                  className={`post-card editable-anchor ${highlightedId === postElId ? 'edit-target-pulse' : ''}`}
                                  key={post.id}
                                >
                                  <div className="post-media">
                                    {post.media_type === 'video' ? (
                                      <video src={post.media_url} controls muted playsInline />
                                    ) : (
                                      <img src={post.media_url} alt={post.title_en} />
                                    )}
                                  </div>
                                  <div className="post-body">
                                    <div className="post-meta-row">
                                      <span>{post.location || 'Bengaluru'}</span>
                                      <span>·</span>
                                      <span>{String(post.event_date || '').slice(0, 10)}</span>
                                      {isTrusteeMode && extractPostImpactCount(post) > 0 && (
                                        <>
                                          <span>·</span>
                                          <span style={{ color: 'var(--green-700)', fontWeight: 700 }}>
                                            Synced Impact: {extractPostImpactCount(post).toLocaleString('en-IN')}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    <strong style={{ fontSize: 15.5, color: 'var(--green-950)' }}>
                                      {lang === 'kn' ? post.title_kn : post.title_en}
                                    </strong>
                                    <p className="post-caption">
                                      {lang === 'kn' ? post.caption_kn : post.caption_en}
                                    </p>

                                    {isTrusteeMode && (
                                      <div className="post-admin-bar">
                                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                          <button
                                            type="button"
                                            className={`btn-spotlight ${isPinned ? 'is-pinned' : ''}`}
                                            onClick={() => handleTogglePostSpotlight(post)}
                                            title="Show or remove from the big top marquee"
                                          >
                                            {isPinned ? 'Pinned Top' : 'Pin Top'}
                                          </button>
                                          <button
                                            type="button"
                                            className="btn-card-edit"
                                            disabled={postIdx === 0}
                                            onClick={() => handleReorderPost(post, 'prev')}
                                            title="Move left"
                                          >
                                            &larr;
                                          </button>
                                          <button
                                            type="button"
                                            className="btn-card-edit"
                                            disabled={postIdx === catPosts.length - 1}
                                            onClick={() => handleReorderPost(post, 'next')}
                                            title="Move right"
                                          >
                                            &rarr;
                                          </button>
                                        </div>

                                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                                          <button
                                            type="button"
                                            className="btn-card-edit"
                                            onClick={() =>
                                              isEditingPost ? setEditingTarget(null) : startEditing('post', post.id)
                                            }
                                          >
                                            {renderEditIcon()}
                                            <span>{isEditingPost ? 'Close' : 'Edit'}</span>
                                          </button>
                                          {confirmDeletePostId === post.id ? (
                                            <>
                                              <button
                                                type="button"
                                                className="btn-danger-soft btn-danger-soft--light"
                                                disabled={actionBusyKey === `delete-post-${post.id}`}
                                                onClick={() => handleDeletePost(post.id)}
                                              >
                                                {actionBusyKey === `delete-post-${post.id}` ? 'Deleting...' : 'Confirm'}
                                              </button>
                                              <button
                                                type="button"
                                                className="btn-card-edit"
                                                disabled={actionBusyKey === `delete-post-${post.id}`}
                                                onClick={() => setConfirmDeletePostId(null)}
                                              >
                                                No
                                              </button>
                                            </>
                                          ) : (
                                            <button
                                              type="button"
                                              className="btn-danger-soft btn-danger-soft--light"
                                              onClick={() => setConfirmDeletePostId(post.id)}
                                            >
                                              Delete
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    )}

                                    {isTrusteeMode && isEditingPost && (
                                      <form className="inline-edit-panel" onSubmit={saveInlineEdit}>
                                        {renderInputLangBar(() => handleAiFillInline(), editAssisting || editSaving)}
                                        <label className="inline-field">
                                          Group / Category
                                          <select
                                            value={editDraft.category_id || post.category_id}
                                            onChange={(e) =>
                                              setEditDraft((prev) => ({ ...prev, category_id: e.target.value }))
                                            }
                                          >
                                            {data.categories.map((opt) => (
                                              <option key={opt.id} value={opt.id}>
                                                {opt.name_en} ({opt.name_kn})
                                              </option>
                                            ))}
                                          </select>
                                        </label>
                                        <label className="inline-field">
                                          Change Photo / Video (Optional)
                                          <input
                                            type="file"
                                            accept="image/*,video/*"
                                            onChange={(e) => setEditMediaFile(e.target.files?.[0] || null)}
                                          />
                                        </label>
                                        {inputLang !== 'kn' && (
                                          <label className="inline-field">
                                            Title (English)
                                            <input
                                              value={editDraft.title_en || ''}
                                              onChange={(e) =>
                                                setEditDraft((prev) => ({ ...prev, title_en: e.target.value }))
                                              }
                                            />
                                          </label>
                                        )}
                                        {inputLang !== 'en' && (
                                          <label className="inline-field">
                                            Title (Kannada)
                                            <input
                                              value={editDraft.title_kn || ''}
                                              onChange={(e) =>
                                                setEditDraft((prev) => ({ ...prev, title_kn: e.target.value }))
                                              }
                                            />
                                          </label>
                                        )}
                                        {inputLang !== 'kn' && (
                                          <label className="inline-field">
                                            Description (English)
                                            <textarea
                                              rows={2}
                                              value={editDraft.caption_en || ''}
                                              onChange={(e) =>
                                                setEditDraft((prev) => ({ ...prev, caption_en: e.target.value }))
                                              }
                                            />
                                          </label>
                                        )}
                                        {inputLang !== 'en' && (
                                          <label className="inline-field">
                                            Description (Kannada)
                                            <textarea
                                              rows={2}
                                              value={editDraft.caption_kn || ''}
                                              onChange={(e) =>
                                                setEditDraft((prev) => ({ ...prev, caption_kn: e.target.value }))
                                              }
                                            />
                                          </label>
                                        )}
                                        <label className="inline-field">
                                          Place / Location
                                          <input
                                            value={editDraft.location || ''}
                                            onChange={(e) =>
                                              setEditDraft((prev) => ({ ...prev, location: e.target.value }))
                                            }
                                          />
                                        </label>
                                        <label className="inline-field">
                                          People Helped / Impact Count (Syncs to Stat Cards)
                                          <input
                                            type="number"
                                            min="0"
                                            placeholder={`Auto-detected: ${extractPostImpactCount(post)}`}
                                            value={editDraft.impact_count || ''}
                                            onChange={(e) =>
                                              setEditDraft((prev) => ({ ...prev, impact_count: e.target.value }))
                                            }
                                          />
                                        </label>
                                        {renderInlineEditActions('Save Changes')}
                                      </form>
                                    )}
                                  </div>
                                </article>
                              );
                            })
                          )}
                        </div>
                        {!isExpanded && catPosts.length > 0 && (
                          <div
                            ref={(el) => {
                              catFluteTrackRefs.current[cat.id] = el;
                            }}
                            className="flute-hscroll-track"
                            onPointerDown={(e) => handleHorizontalTrackPointerDown(cat.id, e)}
                            aria-hidden="true"
                            title="Drag flute to scroll horizontally"
                          >
                            <div className="flute-hscroll-rail" />
                            <div
                              ref={(el) => {
                                catFluteThumbRefs.current[cat.id] = el;
                              }}
                              className="flute-hscroll-thumb"
                            >
                              <img src="/images/flute.png" alt="" className="flute-hscroll-img" />
                            </div>
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                }
              )}
            </div>
          </section>

          {/* DIARY */}
          <section id="diary">
            <div className="section-head" data-reveal="heading">
              <h2 className="section-title">{lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ದಿನಚರಿ' : 'Trust Diary'}</h2>
              {isTrusteeMode && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setShowNewDiaryForm((v) => !v)}
                >
                  {showNewDiaryForm
                    ? 'Close'
                    : lang === 'kn'
                      ? '+ AI ಮೂಲಕ ದಿನಚರಿ ಬರೆಯಿರಿ'
                      : '+ Write Diary Entry with AI'}
                </button>
              )}
            </div>

            {isTrusteeMode && showNewDiaryForm && (
              <form className="inline-edit-panel" style={{ marginBottom: 18 }} onSubmit={handleCreateDiary}>
                <strong style={{ fontSize: 16 }}>Write Trust Diary Entry (Type in one language — AI culturally translates)</strong>
                {renderInputLangBar(handleAiFillNewDiary, diaryBusy)}
                <div className="inline-edit-grid">
                  {inputLang !== 'kn' && (
                    <label className="inline-field">
                      Title (English)
                      <input
                        placeholder="e.g., Winter Blanket Drive Reflections"
                        value={newDiaryTitleEn}
                        onChange={(e) => setNewDiaryTitleEn(e.target.value)}
                      />
                    </label>
                  )}
                  {inputLang !== 'en' && (
                    <label className="inline-field">
                      Title (Kannada)
                      <input
                        placeholder="ಉದಾ: ಚಳಿಗಾಲದ ಕಂಬಳಿ ವಿತರಣಾ ಸೇವೆಯ ಅನುಭವ"
                        value={newDiaryTitleKn}
                        onChange={(e) => setNewDiaryTitleKn(e.target.value)}
                      />
                    </label>
                  )}
                  {inputLang !== 'kn' && (
                    <label className="inline-field">
                      Short Excerpt (English)
                      <textarea
                        rows={2}
                        placeholder="Optional summary"
                        value={newDiaryExcerptEn}
                        onChange={(e) => setNewDiaryExcerptEn(e.target.value)}
                      />
                    </label>
                  )}
                  {inputLang !== 'en' && (
                    <label className="inline-field">
                      Short Excerpt (Kannada)
                      <textarea
                        rows={2}
                        placeholder="ಸಂಕ್ಷಿಪ್ತ ವಿವರಣೆ (ಐಚ್ಛಿಕ)"
                        value={newDiaryExcerptKn}
                        onChange={(e) => setNewDiaryExcerptKn(e.target.value)}
                      />
                    </label>
                  )}
                  {inputLang !== 'kn' && (
                    <label className="inline-field">
                      Full Story / Rough Notes (English)
                      <textarea
                        rows={3}
                        placeholder="Write rough field notes here..."
                        value={newDiaryBodyEn}
                        onChange={(e) => setNewDiaryBodyEn(e.target.value)}
                      />
                    </label>
                  )}
                  {inputLang !== 'en' && (
                    <label className="inline-field">
                      Full Story (Kannada)
                      <textarea
                        rows={3}
                        placeholder="ಪೂರ್ಣ ವಿವರಣೆ ಅಥವಾ ಕಚ್ಚಾ ಟಿಪ್ಪಣಿ ಬರೆಯಿರಿ..."
                        value={newDiaryBodyKn}
                        onChange={(e) => setNewDiaryBodyKn(e.target.value)}
                      />
                    </label>
                  )}
                </div>
                <label className="inline-field" style={{ maxWidth: 220 }}>
                  Entry Date
                  <input
                    type="date"
                    value={newDiaryDate}
                    onChange={(e) => setNewDiaryDate(e.target.value)}
                  />
                </label>
                <div className="inline-edit-actions">
                  <button
                    type="button"
                    disabled={diaryBusy}
                    className="btn-secondary"
                    style={{ padding: '8px 12px', fontSize: 14 }}
                    onClick={handleAiFillNewDiary}
                  >
                    {diaryBusy ? (
                      <>
                        {renderChakraSpinner(14)}
                        <span>AI Drafting...</span>
                      </>
                    ) : (
                      'AI Draft & Translate Full Story'
                    )}
                  </button>
                  <button type="submit" disabled={diaryBusy} className="btn-nav-donate">
                    {diaryBusy ? (
                      <>
                        {renderChakraSpinner(14)}
                        <span>Publishing...</span>
                      </>
                    ) : (
                      'Publish Diary Entry'
                    )}
                  </button>
                  <button type="button" className="btn-expand" onClick={() => setShowNewDiaryForm(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
            <div className="diary-grid">
              {data.diary.map((entry, idx) => {
                const isEditingDiary = editingTarget?.kind === 'diary' && editingTarget.id === entry.id;
                const diaryElId = `diary-${entry.id}`;
                return (
                  <article
                    id={diaryElId}
                    data-reveal={idx % 2 === 0 ? 'diary-left' : 'diary-right'}
                    style={{ '--stagger': idx % 4 } as React.CSSProperties}
                    className={`diary-card editable-anchor ${highlightedId === diaryElId ? 'edit-target-pulse' : ''}`}
                    key={entry.id}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--gold-700)' }}>
                        {entry.entry_date}
                      </span>
                      {isTrusteeMode && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn-card-edit"
                            onClick={() => (isEditingDiary ? setEditingTarget(null) : startEditing('diary', entry.id))}
                          >
                            {renderEditIcon()}
                            <span>{isEditingDiary ? 'Close' : 'Edit'}</span>
                          </button>
                          {confirmDeleteDiaryId === entry.id ? (
                            <>
                              <button
                                type="button"
                                className="btn-danger-soft btn-danger-soft--light"
                                disabled={actionBusyKey === `delete-diary-${entry.id}`}
                                onClick={() => handleDeleteDiary(entry.id)}
                              >
                                {actionBusyKey === `delete-diary-${entry.id}` ? 'Deleting...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                className="btn-card-edit"
                                disabled={actionBusyKey === `delete-diary-${entry.id}`}
                                onClick={() => setConfirmDeleteDiaryId(null)}
                              >
                                No
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="btn-danger-soft btn-danger-soft--light"
                              onClick={() => setConfirmDeleteDiaryId(entry.id)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <h3 style={{ fontSize: 19, color: 'var(--green-950)' }}>
                      {lang === 'kn' ? entry.title_kn : entry.title_en}
                    </h3>
                    <p style={{ fontSize: 15.5, lineHeight: 1.65, color: 'var(--ink-700)' }}>
                      {lang === 'kn' ? entry.excerpt_kn : entry.excerpt_en}
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 6 }}>
                      <span style={{ fontSize: 13.5, color: 'var(--ink-500)', fontWeight: 600 }}>
                        {entry.read_minutes || 3} min read
                      </span>
                      <button
                        type="button"
                        className="btn-card-edit"
                        onClick={() => setActiveDiary(entry)}
                      >
                        {lang === 'kn' ? 'ಪೂರ್ಣ ಓದಿ' : 'Read Full Story'}
                      </button>
                    </div>

                    {isTrusteeMode && isEditingDiary && (
                      <form className="inline-edit-panel" onSubmit={saveInlineEdit}>
                        {renderInputLangBar(() => handleAiFillInline(), editAssisting || editSaving)}
                        <div className="inline-edit-grid">
                          {inputLang !== 'kn' && (
                            <label className="inline-field">
                              Title (English)
                              <input
                                value={editDraft.title_en || ''}
                                onChange={(e) => setEditDraft((prev) => ({ ...prev, title_en: e.target.value }))}
                              />
                            </label>
                          )}
                          {inputLang !== 'en' && (
                            <label className="inline-field">
                              Title (Kannada)
                              <input
                                value={editDraft.title_kn || ''}
                                onChange={(e) => setEditDraft((prev) => ({ ...prev, title_kn: e.target.value }))}
                              />
                            </label>
                          )}
                          {inputLang !== 'kn' && (
                            <label className="inline-field">
                              Excerpt (English)
                              <textarea
                                rows={2}
                                value={editDraft.excerpt_en || ''}
                                onChange={(e) => setEditDraft((prev) => ({ ...prev, excerpt_en: e.target.value }))}
                              />
                            </label>
                          )}
                          {inputLang !== 'en' && (
                            <label className="inline-field">
                              Excerpt (Kannada)
                              <textarea
                                rows={2}
                                value={editDraft.excerpt_kn || ''}
                                onChange={(e) => setEditDraft((prev) => ({ ...prev, excerpt_kn: e.target.value }))}
                              />
                            </label>
                          )}
                          {inputLang !== 'kn' && (
                            <label className="inline-field">
                              Full Story (English)
                              <textarea
                                rows={3}
                                value={editDraft.body_en || ''}
                                onChange={(e) => setEditDraft((prev) => ({ ...prev, body_en: e.target.value }))}
                              />
                            </label>
                          )}
                          {inputLang !== 'en' && (
                            <label className="inline-field">
                              Full Story (Kannada)
                              <textarea
                                rows={3}
                                value={editDraft.body_kn || ''}
                                onChange={(e) => setEditDraft((prev) => ({ ...prev, body_kn: e.target.value }))}
                              />
                            </label>
                          )}
                        </div>
                        <label className="inline-field">
                          Entry Date
                          <input
                            type="date"
                            value={editDraft.entry_date || ''}
                            onChange={(e) => setEditDraft((prev) => ({ ...prev, entry_date: e.target.value }))}
                          />
                        </label>
                        {renderInlineEditActions('Save & Resolve')}
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {/* FOUNDING PRESIDENT SECTION */}
          <section id="president" className="president-card" data-reveal="section">
            <div className="logo-stage president-crest-stage">
              <img src="/images/chakra.png" alt="" className="hero-chakra-spin" />
              <div className="logo-pedestal">
                <img
                  src="/images/president-crest.png"
                  alt={
                    lang === 'kn'
                      ? 'ಶ್ರೀ ಜನಾರ್ಧನ ಮೂರ್ತಿ ಆರ್. ಜಿ. — ಸಂಸ್ಥಾಪಕ ಅಧ್ಯಕ್ಷರು'
                      : 'Janardhana Murthy R G — Founding President'
                  }
                />
              </div>
            </div>
            <div className="president-copy">
              <div className="eyebrow">
                {lang === 'kn' ? 'ಸಂಸ್ಥಾಪಕ ಅಧ್ಯಕ್ಷರು' : 'Founding President'}
              </div>
              <h2 className="president-name">
                {lang === 'kn' ? 'ಶ್ರೀ ಜನಾರ್ಧನ ಮೂರ್ತಿ ಆರ್. ಜಿ.' : 'Janardhana Murthy R G'}
              </h2>
              <p className="president-role">
                {lang === 'kn'
                  ? 'ಸಂಸ್ಥಾಪಕ ಅಧ್ಯಕ್ಷರು · ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)'
                  : 'Founding President · Shree Paanchajanya Charitable Trust (R)'}
              </p>
            </div>
          </section>

          {/* SEVA & CONTACT SECTION (Payments deferred for later implementation) */}
          <section className="donate-banner" id="contact" data-reveal="donate">
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12 }}>
              <h2 style={{ fontSize: 28, fontWeight: 800, margin: 0, lineHeight: 1.2 }}>
                {lang === 'kn' ? 'ಒಂದು ಚಿಕ್ಕ ನೆರವು, ಒಂದು ಹೊಸ ಭರವಸೆ' : 'Support Our Daily Mission'}
              </h2>
              <p style={{ fontSize: 15.5, lineHeight: 1.68, color: 'var(--green-200)', margin: 0 }}>
                {lang === 'kn'
                  ? 'ಅನ್ನದಾನ, ವಿದ್ಯಾದಾನ ಮತ್ತು ಗ್ರಾಮೀಣ ಆರೋಗ್ಯ ಶಿಬಿರಗಳಲ್ಲಿ ನಮ್ಮೊಂದಿಗೆ ಕೈಜೋಡಿಸಿ ಅಥವಾ ಸ್ವಯಂಸೇವಕರಾಗಿ ಸೇವೆ ಸಲ್ಲಿಸಿ.'
                  : 'Connect with Shree Paanchajanya Charitable Trust to volunteer, coordinate community food drives, or support local education & healthcare camps.'}
              </p>
            </div>

            <div
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: '1.5px solid rgba(223, 180, 72, 0.38)',
                borderRadius: 16,
                padding: '22px 24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 14
              }}
            >
              <div>
                <strong style={{ color: 'var(--gold-200)', fontSize: 17, display: 'block', marginBottom: 10 }}>
                  {lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ಸಂಪರ್ಕ ವಿವರಗಳು' : 'Trust Office & Contact'}
                </strong>
                <div style={{ fontSize: 15, lineHeight: 1.65, color: 'var(--cream-50)', marginBottom: 6 }}>
                  {data.settings.trust_address}
                </div>
                <div style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--gold-200)' }}>
                  {data.settings.trust_phone}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn-nav-donate"
                  onClick={() => setShowChat(true)}
                >
                  {lang === 'kn' ? 'ಸಹಾಯ ಚಾಟ್ ತೆರೆಯಿರಿ' : 'Ask Trust Assistant'}
                </button>
                <a href="#activities" className="btn-expand" style={{ textDecoration: 'none' }}>
                  {lang === 'kn' ? 'ಚಟುವಟಿಕೆಗಳು ನೋಡಿ' : 'View Activities'}
                </a>
              </div>
            </div>
          </section>

          <div className="motif-divider conch-divider" data-reveal="conch" aria-hidden="true">
            <img src="/images/conch.png" alt="" className="conch-divider-img" />
          </div>
        </main>

        {/* FOOTER */}
        <footer className="footer-glass" id="footer" data-reveal="footer">
          <div>
            <strong>
              {lang === 'kn' ? 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)' : 'Shree Paanchajanya Charitable Trust (R)'}
            </strong>
            <div style={{ fontSize: 14 }}>
              {data.settings.trust_address} · {data.settings.trust_phone}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 16 }}>
            <button
              onClick={() => setShowChat(true)}
              style={{
                background: 'rgba(223,180,72,0.2)',
                border: '1px solid var(--gold-400)',
                color: 'var(--cream-50)',
                padding: '8px 14px',
                borderRadius: 10,
                cursor: 'pointer'
              }}
            >
              {lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ಸಹಾಯ ಚಾಟ್' : 'Trust Assistant Chat'}
            </button>
          </div>
        </footer>
      </div>

      {/* SAME-PAGE PLAIN CREAM BACKGROUND + GREEN CARD TRUSTEE LOGIN OVERLAY */}
      {showLogin && (
        <div className="login-cream-overlay">
          <form className="login-green-card" onSubmit={handleTrusteeLogin}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h2 style={{ fontSize: 22, fontWeight: 800 }}>Trustee Login</h2>
              <button
                type="button"
                onClick={() => setShowLogin(false)}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#fff',
                  padding: '6px 10px',
                  borderRadius: 8,
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 14.5, fontWeight: 600 }}>Trustee Phone Number</label>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ fontSize: 14.5, fontWeight: 600 }}>Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>

            {loginError && (
              <div style={{ color: '#ffd2cc', fontSize: 14.5, marginBottom: 12 }}>{loginError}</div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="btn-nav-donate"
              style={{ width: '100%', justifyContent: 'center' }}
            >
              {loginLoading ? (
                <>
                  {renderChakraSpinner(15)}
                  <span>Verifying...</span>
                </>
              ) : (
                'Login'
              )}
            </button>
          </form>
        </div>
      )}

      {/* TRUSTEE FIRST-LOGIN / SELF-SERVICE PERSONAL PASSWORD MODAL */}
      {isTrusteeMode && showPasswordModal && (
        <div className="login-cream-overlay" style={{ zIndex: 1200 }}>
          <form className="login-green-card" onSubmit={handleChangePassword}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10 }}>
              <h3 style={{ fontSize: 20 }}>
                {forcePasswordChange ? 'Set Your Personal Password' : 'Change Trustee Password'}
              </h3>
              {!forcePasswordChange ? (
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: '#fff',
                    padding: '6px 10px',
                    borderRadius: 8,
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    border: 'none',
                    color: '#fff',
                    padding: '6px 10px',
                    borderRadius: 8,
                    cursor: 'pointer'
                  }}
                >
                  Logout
                </button>
              )}
            </div>

            <div
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: '1px solid rgba(255,255,255,0.2)',
                borderRadius: 10,
                padding: '10px 12px',
                fontSize: 13.5,
                marginBottom: 14,
                lineHeight: 1.4
              }}
            >
              {forcePasswordChange
                ? `Signed in as ${trusteeEmail}. Please replace the shared primary password with your personal password (8+ characters with letters & numbers) before editing trust records.`
                : `Update the personal password for ${trusteeEmail} (8+ characters with letters & numbers).`}
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 14, fontWeight: 600 }}>
                {forcePasswordChange ? 'Current / Shared Primary Password' : 'Current Password'}
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                placeholder="Enter current password"
              />
            </div>

            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 14, fontWeight: 600 }}>New Personal Password</label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="Min 8 chars, letters + numbers"
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 14, fontWeight: 600 }}>Confirm New Password</label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Re-enter new password"
              />
            </div>

            {pwError && (
              <div style={{ color: '#ffd2cc', fontSize: 14, marginBottom: 12 }}>{pwError}</div>
            )}

            <button
              type="submit"
              disabled={pwSaving}
              className="btn-nav-donate"
              style={{ width: '100%', justifyContent: 'center' }}
            >
              {pwSaving ? (
                <>
                  {renderChakraSpinner(15)}
                  <span>Updating Password...</span>
                </>
              ) : (
                'Save Personal Password'
              )}
            </button>
          </form>
        </div>
      )}

      {/* AI AGENT ONE-STEP PHOTO/VIDEO COMPOSER */}
      {showComposer && (
        <div className="login-cream-overlay" style={{ background: 'rgba(9, 61, 44, 0.56)', backdropFilter: 'blur(8px)' }}>
          <div className="login-green-card" style={{ maxWidth: 540 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ fontSize: 21 }}>New Photo / Video Post (AI Agent)</h3>
              <button
                onClick={() => setShowComposer(false)}
                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>

            <input
              type="file"
              accept="image/*,video/*"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setMediaFile(f);
                if (f) {
                  setMediaType(f.type.startsWith('video/') ? 'video' : 'image');
                  setMediaPreview(URL.createObjectURL(f));
                }
              }}
              style={{ marginBottom: 12 }}
            />

            <textarea
              rows={3}
              value={rawNotes}
              onChange={(e) => setRawNotes(e.target.value)}
              placeholder="Describe the event in Kannada or English..."
              style={{ width: '100%', padding: 12, borderRadius: 10, marginBottom: 12, color: '#093d2c' }}
            />

            <button
              type="button"
              onClick={handleAnalyzeWithAgent}
              disabled={agentBusy}
              className="btn-secondary"
              style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}
            >
              {agentBusy ? (
                <>
                  {renderChakraSpinner(15)}
                  <span>AI Agent Analyzing...</span>
                </>
              ) : (
                'Analyze & Recommend with AI Agent'
              )}
            </button>

            {agentError && (
              <div style={{ color: '#ffd2cc', fontSize: 13.5, marginBottom: 10 }}>{agentError}</div>
            )}

            {agentRec && (
              <div style={{ background: 'rgba(255,255,255,0.12)', padding: 14, borderRadius: 12, fontSize: 14.5, marginBottom: 12 }}>
                <label className="inline-field" style={{ marginBottom: 8 }}>
                  <strong>Category:</strong>
                  <select
                    value={agentRec.recommended_category_id || '__new__'}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__new__') {
                        setAgentRec((prev: any) => ({ ...prev, recommended_category_id: null }));
                      } else {
                        setAgentRec((prev: any) => ({
                          ...prev,
                          recommended_category_id: val,
                          create_new_category: null
                        }));
                      }
                    }}
                  >
                    {data.categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name_en} ({cat.name_kn})
                      </option>
                    ))}
                    {agentRec.create_new_category && (
                      <option value="__new__">
                        + Create New: {agentRec.create_new_category.name_en}
                      </option>
                    )}
                  </select>
                </label>
                <div><strong>Title (EN):</strong> {agentRec.title_en}</div>
                <div><strong>Title (KN):</strong> {agentRec.title_kn}</div>
                <div><strong>Top Swipe Marquee:</strong> 10 days</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--gold-200)', fontWeight: 700 }}>Broadcast to:</span>
                  {(
                    [
                      ['wa', 'WhatsApp'],
                      ['fb', 'Facebook'],
                      ['ig', 'Instagram'],
                      ['x', 'X'],
                      ['yt', 'YouTube']
                    ] as const
                  ).map(([code, label]) => (
                    <label key={code} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={socialPlatforms.includes(code)}
                        onChange={(e) =>
                          setSocialPlatforms((prev) =>
                            e.target.checked ? [...prev, code] : prev.filter((x) => x !== code)
                          )
                        }
                        style={{ width: 'auto', marginTop: 0 }}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleApprovePublish}
                  disabled={agentBusy}
                  className="btn-nav-donate"
                  style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
                >
                  {agentBusy ? (
                    <>
                      {renderChakraSpinner(15)}
                      <span>Publishing Everywhere...</span>
                    </>
                  ) : (
                    'Approve & Auto-Publish Everywhere'
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AUDIT LOG & DONATIONS MODAL */}
      {showAuditModal && (
        <div className="login-cream-overlay" style={{ background: 'rgba(9, 61, 44, 0.56)', backdropFilter: 'blur(8px)' }}>
          <div className="login-green-card" style={{ maxWidth: 680, maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3>Trustee Audit Log &amp; Donations Ledger</h3>
              <button
                onClick={() => setShowAuditModal(false)}
                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
            {serviceHealth && (
              <div style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 12, padding: 12, marginBottom: 14, display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
                <span className="sync-pill sync-pill--live">Gemini AI: {serviceHealth.geminiAi ? 'Connected' : 'Fallback'}</span>
                <span className={`sync-pill ${serviceHealth.databaseSupabase ? 'sync-pill--live' : 'sync-pill--override'}`}>
                  DB: {serviceHealth.databaseSupabase ? 'Supabase Live' : 'Local Preview'}
                </span>
                <span className="sync-pill sync-pill--live">
                  Media:{' '}
                  {serviceHealth.mediaCloudinary
                    ? 'Cloudinary'
                    : serviceHealth.mediaSupabaseStorage
                      ? 'Supabase Storage'
                      : 'Local Disk (/uploads)'}
                </span>
                <span className="sync-pill sync-pill--live">
                  Payments: {serviceHealth.paymentRazorpay ? 'Razorpay + UPI QR' : 'UPI QR + UTR'}
                </span>
                <span className="sync-pill sync-pill--override">
                  Trustees Allowed: {serviceHealth.trusteeAllowlistCount}
                </span>
              </div>
            )}
            <h4 style={{ color: 'var(--gold-200)', marginBottom: 8 }}>Recent Audit Logs ({auditLogs.length})</h4>
            {auditLogs.map((log) => (
              <div key={log.id} style={{ fontSize: 14, padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                <strong>{log.actor_email}</strong> · {log.action} · {log.summary}
              </div>
            ))}
            <h4 style={{ color: 'var(--gold-200)', margin: '16px 0 8px' }}>Manual Donations ({donations.length})</h4>
            {donations.length === 0 ? (
              <div style={{ fontSize: 14.5, opacity: 0.85 }}>No donation submissions recorded yet.</div>
            ) : (
              donations.map((d) => (
                <div
                  key={d.id}
                  style={{
                    fontSize: 14,
                    padding: '10px 0',
                    borderBottom: '1px solid rgba(255,255,255,0.12)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <strong>{d.donor_name}</strong> · Rs.{d.amount_inr} ·{' '}
                    <span style={{ color: d.status === 'verified' ? '#9cf2c5' : 'var(--gold-200)' }}>
                      {d.status}
                    </span>
                    {d.utr_reference && ` · UTR: ${d.utr_reference}`}
                    {d.receipt_no && ` · Receipt: ${d.receipt_no}`}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {d.status !== 'verified' && (
                      <button
                        type="button"
                        className="btn-nav-donate"
                        style={{ padding: '5px 10px', fontSize: 13.5 }}
                        onClick={() => handleVerifyDonation(d.id)}
                      >
                        Verify &amp; Issue 80G
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-expand"
                      style={{ padding: '5px 10px', fontSize: 13.5 }}
                      onClick={() => setActiveReceipt(d)}
                    >
                      View 80G Receipt
                    </button>
                    <button
                      type="button"
                      className="btn-expand"
                      style={{ padding: '5px 10px', fontSize: 13.5 }}
                      onClick={() => {
                        setShowAuditModal(false);
                        openDocWithPreset(
                          '80g_receipt_letter',
                          `Donor: ${d.donor_name}, Contact: ${d.donor_contact || 'N/A'}, PAN: ${d.donor_pan || 'N/A'}, Amount: Rs. ${d.amount_inr}, UTR: ${d.utr_reference || 'N/A'}, Receipt No: ${d.receipt_no || 'Pending Verification'}`
                        );
                      }}
                    >
                      AI Draft 80G Letter
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* FULL DIARY READER MODAL */}
      {activeDiary && (
        <div className="login-cream-overlay" style={{ background: 'rgba(9, 61, 44, 0.58)', backdropFilter: 'blur(8px)' }}>
          <div className="login-green-card" style={{ maxWidth: 640, maxHeight: '86vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--gold-200)' }}>
                {activeDiary.entry_date} · {activeDiary.read_minutes || 3} min read
              </span>
              <button
                type="button"
                onClick={() => setActiveDiary(null)}
                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
            <h3 style={{ fontSize: 22, marginBottom: 12, color: '#fff' }}>
              {lang === 'kn' ? activeDiary.title_kn : activeDiary.title_en}
            </h3>
            <p style={{ fontSize: 17, lineHeight: 1.8, color: 'var(--green-100)', whiteSpace: 'pre-wrap' }}>
              {lang === 'kn' ? activeDiary.body_kn : activeDiary.body_en}
            </p>
          </div>
        </div>
      )}

      {/* TRUSTEE AI DOCUMENT & REPORT STUDIO */}
      {isTrusteeMode && showDocModal && (
        <div className="login-cream-overlay" style={{ background: 'rgba(9, 61, 44, 0.62)', backdropFilter: 'blur(8px)' }}>
          <div className="login-green-card" style={{ maxWidth: 740, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 21 }}>
                {lang === 'kn' ? 'AI ಅಧಿಕೃತ ದಾಖಲೆ ಮತ್ತು ವರದಿ ರಚನೆ' : 'AI Trust Document & Report Studio'}
              </h3>
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>

            <form onSubmit={handleGenerateDocument} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="inline-edit-grid">
                <label className="inline-field">
                  Document Type
                  <select value={docType} onChange={(e) => setDocType(e.target.value as typeof docType)}>
                    <option value="event_report">Official Event &amp; Seva Report</option>
                    <option value="80g_receipt_letter">80G Donation Acknowledgement Letter</option>
                    <option value="circular_invitation">Event Circular / Invitation Letter</option>
                    <option value="volunteer_appreciation">Volunteer / Doctor Appreciation Letter</option>
                  </select>
                </label>
                <label className="inline-field">
                  Output Language
                  <select value={docLangMode} onChange={(e) => setDocLangMode(e.target.value as typeof docLangMode)}>
                    <option value="both">Bilingual (Kannada + English)</option>
                    <option value="kn">Kannada Only (ಕನ್ನಡ)</option>
                    <option value="en">English Only</option>
                  </select>
                </label>
              </div>

              <label className="inline-field">
                Rough Details / Points for AI to Draft
                <textarea
                  rows={3}
                  placeholder="e.g., Sunday Annadana in Rajajinagar, 450 meals served with 12 volunteers..."
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                />
              </label>

              <div className="inline-edit-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '8px 12px', fontSize: 14 }}
                  onClick={() => {
                    const p = data.posts[0];
                    if (p) {
                      setDocNotes(`${p.title_en} (${p.location}, ${String(p.event_date).slice(0, 10)}): ${p.caption_en}`);
                    }
                  }}
                >
                  Use Latest Activity
                </button>
                <button type="submit" disabled={docBusy || !docNotes.trim()} className="btn-nav-donate">
                  {docBusy ? (
                    <>
                      {renderChakraSpinner(15)}
                      <span>AI Drafting Document...</span>
                    </>
                  ) : (
                    'Draft Document with AI'
                  )}
                </button>
              </div>
            </form>

            {docContent && (
              <div style={{ marginTop: 14 }}>
                <div className="printable-doc-area" style={{ background: '#fffdf7', color: '#093d2c', padding: 18, borderRadius: 12, fontSize: 15, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>
                  {docTitle && <strong style={{ display: 'block', fontSize: 17, marginBottom: 8 }}>{docTitle}</strong>}
                  {docContent}
                </div>
                <div className="inline-edit-actions" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn-nav-donate"
                    onClick={() => {
                      navigator.clipboard?.writeText(docContent);
                      setDocCopied(true);
                    }}
                  >
                    {docCopied ? 'Copied to Clipboard' : 'Copy Document Text'}
                  </button>
                  <button type="button" className="btn-expand" onClick={() => window.print()}>
                    Print / Save PDF
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SIMPLE QUICK-ADD PHOTO / VIDEO MODAL FOR NON-TECH TRUSTEES */}
      {quickAddOpen && (
        <div className="login-cream-overlay" style={{ background: 'rgba(9, 61, 44, 0.56)', backdropFilter: 'blur(8px)' }}>
          <form
            className="login-green-card"
            style={{ maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}
            onSubmit={handleQuickPublish}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: 21 }}>
                {lang === 'kn' ? 'ಹೊಸ ಫೋಟೋ / ವೀಡಿಯೊ ಸೇರಿಸಿ' : 'Add Photo or Video Activity'}
              </h3>
              <button
                type="button"
                onClick={() => setQuickAddOpen(false)}
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: 'none',
                  color: '#fff',
                  padding: '5px 10px',
                  borderRadius: 8,
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>

            <label className="inline-field" style={{ marginBottom: 10 }}>
              1. Which Activity Group?
              <select value={quickAddCatId} onChange={(e) => setQuickAddCatId(e.target.value)}>
                {data.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name_en} ({cat.name_kn})
                  </option>
                ))}
              </select>
            </label>

            <label className="dropzone-box">
              <strong style={{ fontSize: 15 }}>
                {quickMediaFile
                  ? `Selected: ${quickMediaFile.name}`
                  : '2. Tap here to choose a Photo or Video'}
              </strong>
              <span style={{ fontSize: 13.5, color: 'var(--green-200)' }}>
                Supports JPG, PNG, MP4 from phone or computer
              </span>
              <input
                type="file"
                accept="image/*,video/*"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setQuickMediaFile(f);
                  if (f) {
                    setQuickMediaType(f.type.startsWith('video/') ? 'video' : 'image');
                    setQuickMediaPreview(URL.createObjectURL(f));
                  }
                }}
              />
            </label>

            {quickMediaPreview &&
              (quickMediaType === 'video' ? (
                <video src={quickMediaPreview} controls muted className="media-preview-thumb" />
              ) : (
                <img src={quickMediaPreview} alt="Preview" className="media-preview-thumb" />
              ))}

            <div style={{ marginBottom: 10 }}>
              {renderInputLangBar(handleQuickAutoTranslate, quickBusy)}
            </div>

            <div className="inline-edit-grid" style={{ marginBottom: 10 }}>
              {inputLang !== 'kn' && (
                <label className="inline-field">
                  3. Title (English)
                  <input
                    placeholder="e.g., Sunday Annadana at School"
                    value={quickTitleEn}
                    onChange={(e) => setQuickTitleEn(e.target.value)}
                  />
                </label>
              )}
              {inputLang !== 'en' && (
                <label className="inline-field">
                  3. Title (Kannada)
                  <input
                    placeholder="ಉದಾ: ಭಾನುವಾರ ಅನ್ನದಾನ ಸೇವೆ"
                    value={quickTitleKn}
                    onChange={(e) => setQuickTitleKn(e.target.value)}
                  />
                </label>
              )}
              {inputLang !== 'kn' && (
                <label className="inline-field">
                  Short Story (English)
                  <textarea
                    rows={2}
                    placeholder="What happened in 1-2 lines?"
                    value={quickCaptionEn}
                    onChange={(e) => setQuickCaptionEn(e.target.value)}
                  />
                </label>
              )}
              {inputLang !== 'en' && (
                <label className="inline-field">
                  Short Story (Kannada)
                  <textarea
                    rows={2}
                    placeholder="೧-೨ ಸಾಲುಗಳಲ್ಲಿ ವಿವರಿಸಿ"
                    value={quickCaptionKn}
                    onChange={(e) => setQuickCaptionKn(e.target.value)}
                  />
                </label>
              )}
            </div>

            <div className="inline-edit-grid" style={{ marginBottom: 12, alignItems: 'end' }}>
              <label className="inline-field">
                Place / Village
                <input
                  value={quickLocation}
                  onChange={(e) => setQuickLocation(e.target.value)}
                  placeholder="e.g., Rajajinagar, Tumakuru"
                />
              </label>
              <label className="inline-field">
                People Helped / Count (Syncs to Stats)
                <input
                  type="number"
                  min="0"
                  value={quickImpactCount}
                  onChange={(e) => setQuickImpactCount(e.target.value)}
                  placeholder="Optional (auto-reads from title)"
                />
              </label>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 14.5,
                marginBottom: 10,
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={quickFeatureTop}
                onChange={(e) => setQuickFeatureTop(e.target.checked)}
                style={{ width: 'auto', marginTop: 0 }}
              />
              <span>Show in Big Top Spotlight Banner for 10 days</span>
            </label>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14, alignItems: 'center' }}>
              <span style={{ fontSize: 13, color: 'var(--gold-200)', fontWeight: 700 }}>Auto-Broadcast:</span>
              {(
                [
                  ['wa', 'WhatsApp'],
                  ['fb', 'Facebook'],
                  ['ig', 'Instagram'],
                  ['x', 'X'],
                  ['yt', 'YouTube']
                ] as const
              ).map(([code, label]) => (
                <label key={code} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={socialPlatforms.includes(code)}
                    onChange={(e) =>
                      setSocialPlatforms((prev) =>
                        e.target.checked ? [...prev, code] : prev.filter((x) => x !== code)
                      )
                    }
                    style={{ width: 'auto', marginTop: 0 }}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {quickError && <div style={{ color: '#ffd2cc', fontSize: 14, marginBottom: 10 }}>{quickError}</div>}

            <div className="inline-edit-actions">
              <button
                type="submit"
                disabled={quickBusy}
                className="btn-nav-donate"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                {quickBusy ? (
                  <>
                    {renderChakraSpinner(15)}
                    <span>Publishing...</span>
                  </>
                ) : (
                  'Publish Activity'
                )}
              </button>
              <button type="button" className="btn-expand" onClick={() => setQuickAddOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TRUSTEE-ONLY CONFIDENTIAL EXCEL SPREADSHEET WINDOW */}
      {isTrusteeMode && showExpenseSheet && (() => {
        const searchLower = expenseSearch.trim().toLowerCase();
        const filteredExpenses = expenses.filter((r) => {
          const matchesCat =
            expenseCatFilter === 'ALL' ||
            r.category_name === expenseCatFilter ||
            r.category_id === expenseCatFilter;
          const matchesSearch =
            !searchLower ||
            r.activity_title.toLowerCase().includes(searchLower) ||
            r.vendor_or_payee.toLowerCase().includes(searchLower) ||
            r.category_name.toLowerCase().includes(searchLower) ||
            r.notes.toLowerCase().includes(searchLower);
          return matchesCat && matchesSearch;
        });

        const grandTotal = expenses.reduce((sum, r) => sum + (Number(r.amount_spent_inr) || 0), 0);
        const filteredTotal = filteredExpenses.reduce((sum, r) => sum + (Number(r.amount_spent_inr) || 0), 0);

        const byCategoryMap = new Map<string, number>();
        for (const r of expenses) {
          const key = r.category_name || 'General';
          byCategoryMap.set(key, (byCategoryMap.get(key) || 0) + (Number(r.amount_spent_inr) || 0));
        }

        return (
          <div className="excel-window-overlay">
            <div className="excel-window" role="dialog" aria-label="Confidential Trustee Activity Expense Sheet">
              <div className="excel-titlebar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <h3 style={{ fontSize: 19, fontWeight: 800 }}>
                    {lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ಚಟುವಟಿಕೆ ಮತ್ತು ಖರ್ಚು ಪಟ್ಟಿ (Excel)' : 'Confidential Activity & Spending Sheet'}
                  </h3>
                  <span className="confidential-badge">
                    {renderLockIcon()}
                    <span>Trustee Eyes Only · Not Visible to Public</span>
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-expand"
                  onClick={() => setShowExpenseSheet(false)}
                >
                  Close Window
                </button>
              </div>

              <div className="excel-summary-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                  <div>
                    <span style={{ fontSize: 13, color: '#52685d', fontWeight: 700, display: 'block' }}>
                      TOTAL SPENT (ALL ACTIVITIES)
                    </span>
                    <strong style={{ fontSize: 22, color: 'var(--green-950)' }}>
                      Rs. {grandTotal.toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`excel-cat-chip ${expenseCatFilter === 'ALL' ? 'active' : ''}`}
                      onClick={() => setExpenseCatFilter('ALL')}
                    >
                      All ({expenses.length})
                    </button>
                    {Array.from(byCategoryMap.entries()).map(([catName, amt]) => (
                      <button
                        key={catName}
                        type="button"
                        className={`excel-cat-chip ${expenseCatFilter === catName ? 'active' : ''}`}
                        onClick={() => setExpenseCatFilter(expenseCatFilter === catName ? 'ALL' : catName)}
                      >
                        {catName}: Rs. {amt.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>
                {expenseStatusMsg && (
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--green-700)' }}>
                    {expenseStatusMsg}
                  </span>
                )}
              </div>

              <div className="excel-toolbar" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <form
                  onSubmit={handleExpenseAiParse}
                  style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
                >
                  <input
                    type="text"
                    placeholder='AI Smart Entry: e.g. "Paid 4500 by UPI to Annapurna Caterers for Sunday meals"'
                    value={expenseAiNote}
                    onChange={(e) => setExpenseAiNote(e.target.value)}
                    style={{ flex: 1, minWidth: 260, background: '#f5fbf7', borderColor: '#8fb5a1' }}
                  />
                  <button
                    type="submit"
                    disabled={expenseAiBusy || !expenseAiNote.trim()}
                    className="btn-primary"
                    style={{ padding: '7px 14px', fontSize: 14.5 }}
                  >
                    {expenseAiBusy ? (
                      <>
                        {renderChakraSpinner(14)}
                        <span>AI Parsing...</span>
                      </>
                    ) : (
                      'AI Parse & Add Row'
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={expenseAiBusy}
                    className="btn-secondary"
                    style={{ padding: '7px 12px', fontSize: 14.5, borderColor: '#c2ccc6' }}
                    onClick={handleExpenseAiInsights}
                  >
                    AI Spending Insights
                  </button>
                </form>

                {expenseAiInsight && (
                  <div
                    style={{
                      background: 'rgba(9, 61, 44, 0.08)',
                      border: '1px solid rgba(9, 61, 44, 0.25)',
                      borderRadius: 9,
                      padding: '8px 12px',
                      fontSize: 14.5,
                      color: '#093d2c',
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10
                    }}
                  >
                    <span>
                      <strong>AI Financial Summary:</strong> {expenseAiInsight}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpenseAiInsight('')}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: '#093d2c' }}
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <button type="button" className="btn-nav-donate" style={{ padding: '7px 14px', fontSize: 14.5 }} onClick={addExpenseRow}>
                      + Add Blank Row
                    </button>
                    <input
                      type="search"
                      placeholder="Search activity, payee, notes..."
                      value={expenseSearch}
                      onChange={(e) => setExpenseSearch(e.target.value)}
                      style={{ minWidth: 220 }}
                    />
                    <select
                      value={expenseCatFilter}
                      onChange={(e) => setExpenseCatFilter(e.target.value)}
                    >
                      <option value="ALL">All Categories</option>
                      {data.categories.map((c) => (
                        <option key={c.id} value={c.name_en}>
                          {c.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="button" className="btn-primary" style={{ padding: '8px 14px', fontSize: 14.5 }} onClick={exportExpensesCsv}>
                    Download Excel (.csv)
                  </button>
                </div>
              </div>

              <div className="excel-grid-wrap">
                {expensesLoading ? (
                  <div style={{ padding: 36, textAlign: 'center', color: '#093d2c', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    {renderChakraSpinner(44)}
                    <span style={{ fontWeight: 600 }}>Loading confidential ledger...</span>
                  </div>
                ) : (
                  <table className="excel-table">
                    <thead>
                      <tr>
                        <th style={{ textAlign: 'center', width: 40 }}>#</th>
                        <th style={{ width: 132 }}>Date</th>
                        <th style={{ width: 200 }}>Category</th>
                        <th style={{ minWidth: 220 }}>Activity / Purpose</th>
                        <th style={{ width: 180 }}>Paid To / Vendor</th>
                        <th style={{ width: 125 }}>Mode</th>
                        <th style={{ width: 130, textAlign: 'right' }}>Amount Spent (Rs.)</th>
                        <th style={{ minWidth: 180 }}>Confidential Notes</th>
                        <th style={{ width: 115, textAlign: 'center' }}>Row Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredExpenses.length === 0 ? (
                        <tr>
                          <td colSpan={9} style={{ padding: 28, textAlign: 'center', color: '#556b60' }}>
                            No matching expense rows. Click &quot;+ Add Row&quot; to record spending.
                          </td>
                        </tr>
                      ) : (
                        filteredExpenses.map((row, idx) => (
                          <tr key={row.id}>
                            <td className="excel-row-num">{idx + 1}</td>
                            <td>
                              <input
                                type="date"
                                className="excel-cell-input"
                                value={row.activity_date || ''}
                                onChange={(e) => updateExpenseCell(row.id, { activity_date: e.target.value })}
                                onBlur={(e) => saveExpenseRow({ ...row, activity_date: e.target.value })}
                              />
                            </td>
                            <td>
                              <select
                                className="excel-cell-input"
                                value={row.category_name}
                                onChange={(e) => {
                                  const matched = data.categories.find((c) => c.name_en === e.target.value);
                                  const patch = {
                                    category_id: matched?.id || null,
                                    category_name: e.target.value
                                  };
                                  updateExpenseCell(row.id, patch);
                                  saveExpenseRow({ ...row, ...patch });
                                }}
                              >
                                {data.categories.map((c) => (
                                  <option key={c.id} value={c.name_en}>
                                    {c.name_en}
                                  </option>
                                ))}
                                {!data.categories.some((c) => c.name_en === row.category_name) && (
                                  <option value={row.category_name}>{row.category_name}</option>
                                )}
                                <option value="Trust Operations / Admin">Trust Operations / Admin</option>
                              </select>
                            </td>
                            <td>
                              <input
                                type="text"
                                className="excel-cell-input"
                                value={row.activity_title}
                                onChange={(e) => updateExpenseCell(row.id, { activity_title: e.target.value })}
                                onBlur={(e) => saveExpenseRow({ ...row, activity_title: e.target.value })}
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="excel-cell-input"
                                placeholder="Vendor / Payee"
                                value={row.vendor_or_payee}
                                onChange={(e) => updateExpenseCell(row.id, { vendor_or_payee: e.target.value })}
                                onBlur={(e) => saveExpenseRow({ ...row, vendor_or_payee: e.target.value })}
                              />
                            </td>
                            <td>
                              <select
                                className="excel-cell-input"
                                value={row.payment_mode}
                                onChange={(e) => {
                                  updateExpenseCell(row.id, { payment_mode: e.target.value });
                                  saveExpenseRow({ ...row, payment_mode: e.target.value });
                                }}
                              >
                                <option value="UPI">UPI</option>
                                <option value="Bank Transfer">Bank Transfer</option>
                                <option value="Cash">Cash</option>
                                <option value="Cheque">Cheque</option>
                              </select>
                            </td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                className="excel-cell-input excel-cell-amount"
                                value={row.amount_spent_inr}
                                onChange={(e) =>
                                  updateExpenseCell(row.id, { amount_spent_inr: Number(e.target.value || 0) })
                                }
                                onBlur={(e) =>
                                  saveExpenseRow({ ...row, amount_spent_inr: Number(e.target.value || 0) })
                                }
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                className="excel-cell-input"
                                placeholder="Bill no, remarks..."
                                value={row.notes}
                                onChange={(e) => updateExpenseCell(row.id, { notes: e.target.value })}
                                onBlur={(e) => saveExpenseRow({ ...row, notes: e.target.value })}
                              />
                            </td>
                            <td style={{ padding: '4px 6px', textAlign: 'center' }}>
                              {confirmDeleteExpenseId === row.id ? (
                                <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                                  <button
                                    type="button"
                                    className="btn-danger-soft btn-danger-soft--light"
                                    style={{ padding: '4px 7px', fontSize: 13 }}
                                    onClick={() => deleteExpenseRow(row.id)}
                                  >
                                    Yes
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-card-edit"
                                    style={{ padding: '4px 7px', fontSize: 13 }}
                                    onClick={() => setConfirmDeleteExpenseId(null)}
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-danger-soft btn-danger-soft--light"
                                  style={{ padding: '4px 9px', fontSize: 13 }}
                                  onClick={() => setConfirmDeleteExpenseId(row.id)}
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'right' }}>
                          TOTAL SPENT ({filteredExpenses.length} {filteredExpenses.length === 1 ? 'row' : 'rows'})
                        </td>
                        <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                          Rs. {filteredTotal.toLocaleString('en-IN')}
                        </td>
                        <td colSpan={2} style={{ fontSize: 13.5, fontWeight: 600, color: '#4d6156' }}>
                          Click any cell to edit · Auto-saves on leaving cell
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* IN-PAGE EXPANDABLE DONOR ASSISTANT CHATBOT */}
      <div className="chat-dock">
        {showChat ? (
          <div className={`chat-window-card ${chatExpanded ? 'is-expanded' : ''}`} role="dialog" aria-label="Trust Donor Assistant">
            <div className="chat-window-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <img src="/images/logo.png" alt="" style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'contain' }} />
                <div>
                  <strong style={{ display: 'block', fontSize: 16, color: 'var(--cream-50)' }}>
                    {lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ಸಹಾಯ ಚಾಟ್' : 'Trust Seva Assistant'}
                  </strong>
                  <span style={{ fontSize: 13, color: 'var(--green-200)' }}>
                    {lang === 'kn' ? 'ಸೇವಾ ಚಟುವಟಿಕೆಗಳು ಮತ್ತು ಮಾಹಿತಿ' : 'Trust Activities & Volunteer Info'}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="chat-icon-btn"
                  onClick={() => setChatExpanded((v) => !v)}
                  title={chatExpanded ? 'Compact Window' : 'Expand Window'}
                >
                  {chatExpanded ? 'Compact' : 'Expand'}
                </button>
                <button
                  type="button"
                  className="chat-icon-btn"
                  onClick={() => setShowChat(false)}
                  title="Minimize"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="chat-window-body">
              {chatMessages.length === 0 && (
                <div className="chat-bubble chat-bubble--bot">
                  {lang === 'kn'
                    ? 'ನಮಸ್ಕಾರ! ಟ್ರಸ್ಟ್ ಸೇವಾ ಕಾರ್ಯಕ್ರಮಗಳು, ದಿನಚರಿ ಅಥವಾ ಸಂಪರ್ಕ ಮಾಹಿತಿ ಬಗ್ಗೆ ಕೇಳಿ.'
                    : 'Namaskara! Ask about Trust activities, volunteer drives, or our trust diary.'}
                </div>
              )}
              {chatMessages.map((m, i) => (
                <div
                  key={i}
                  className={`chat-bubble ${m.role === 'user' ? 'chat-bubble--user' : 'chat-bubble--bot'}`}
                >
                  {m.text}
                </div>
              ))}
              {chatBusy && (
                <div className="chat-bubble chat-bubble--bot" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {renderChakraSpinner(15)}
                  <span>{lang === 'kn' ? 'ಉತ್ತರ ಸಿದ್ಧವಾಗುತ್ತಿದೆ...' : 'Thinking...'}</span>
                </div>
              )}
            </div>

            <form onSubmit={handleChatSend} className="chat-window-form">
              <input
                value={chatQuestion}
                onChange={(e) => setChatQuestion(e.target.value)}
                placeholder={lang === 'kn' ? 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಕೇಳಿ...' : 'Ask about activities, events, or trust info...'}
              />
              <button type="submit" disabled={chatBusy} className="btn-nav-donate">
                {chatBusy ? renderChakraSpinner(15) : 'Send'}
              </button>
            </form>
          </div>
        ) : (
          <button
            type="button"
            className="chat-launcher-btn"
            onClick={() => setShowChat(true)}
            aria-label={lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ಸಹಾಯ ಚಾಟ್ ತೆರೆಯಿರಿ' : 'Open Donor Assistant Chat'}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>{lang === 'kn' ? 'ಸಹಾಯ ಚಾಟ್' : 'Trust Assistant'}</span>
          </button>
        )}
      </div>

      {/* OFFICIAL PRINTABLE SPCT-80G DONATION RECEIPT MODAL */}
      {activeReceipt && (
        <div className="login-cream-overlay" style={{ background: 'rgba(4, 36, 25, 0.62)', backdropFilter: 'blur(8px)' }}>
          <div className="login-green-card" style={{ maxWidth: 620 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ fontSize: 15.5 }}>Official Donation &amp; 80G Receipt</h3>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
            <div
              className="printable-doc-area"
              style={{
                background: '#fffdf7',
                color: '#042419',
                padding: 22,
                borderRadius: 14,
                border: '1.5px solid #dfb448',
                fontSize: 13,
                lineHeight: 1.65
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1.5px solid #e5d8b8', paddingBottom: 10, marginBottom: 12 }}>
                <div>
                  <strong style={{ display: 'block', fontSize: 15 }}>Shree Paanchajanya Charitable Trust (R)</strong>
                  <span style={{ fontSize: 12.5, color: '#17523e' }}>
                    {data.settings.trust_address} · {data.settings.trust_phone}
                  </span>
                </div>
                <img src="/images/logo.png" alt="Logo" style={{ width: 52, height: 52, objectFit: 'contain' }} />
              </div>
              <div><strong>Receipt No.:</strong> {activeReceipt.receipt_no || 'PENDING VERIFICATION'}</div>
              <div><strong>Status:</strong> {activeReceipt.status === 'verified' ? 'Verified (80G Eligible)' : 'Pending Trustee Verification'}</div>
              <div><strong>Date:</strong> {String(activeReceipt.created_at || new Date().toISOString()).slice(0, 10)}</div>
              <div><strong>Donor Name:</strong> {activeReceipt.donor_name}</div>
              {activeReceipt.donor_contact && <div><strong>Contact:</strong> {activeReceipt.donor_contact}</div>}
              {activeReceipt.donor_pan && <div><strong>PAN:</strong> {activeReceipt.donor_pan}</div>}
              <div><strong>Amount Contributed:</strong> Rs. {Number(activeReceipt.amount_inr || 0).toLocaleString('en-IN')}/-</div>
              <div><strong>Reference / UTR / Payment ID:</strong> {activeReceipt.utr_reference || 'N/A'}</div>
              {activeReceipt.verified_by && <div><strong>Verified By:</strong> {activeReceipt.verified_by}</div>}
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px dashed #c7b892', fontSize: 12, color: '#2b6652' }}>
                Registered under Section 80G &amp; 12A of the Income Tax Act. With heartfelt gratitude for supporting Annadana, Education &amp; Healthcare Seva.
              </div>
            </div>
            <div className="inline-edit-actions" style={{ marginTop: 14 }}>
              <button type="button" className="btn-nav-donate" onClick={() => window.print()}>
                Print / Save 80G PDF
              </button>
              <button type="button" className="btn-expand" onClick={() => setActiveReceipt(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MULTI-PLATFORM SOCIAL BROADCAST & 1-CLICK SHARE MODAL */}
      {socialBroadcastResult && (
        <div className="login-cream-overlay" style={{ background: 'rgba(4, 36, 25, 0.58)', backdropFilter: 'blur(8px)' }}>
          <div className="login-green-card" style={{ maxWidth: 600 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: 15.5 }}>Published &amp; Ready Across Social Media</h3>
              <button
                type="button"
                onClick={() => setSocialBroadcastResult(null)}
                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
            <div style={{ fontSize: 13, color: 'var(--green-100)', marginBottom: 12 }}>
              Activity <strong>{socialBroadcastResult.title}</strong> broadcast summary:
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
              {socialBroadcastResult.results.map((r) => (
                <div
                  key={r.platform}
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    borderRadius: 10,
                    padding: '8px 12px',
                    fontSize: 12.5,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10
                  }}
                >
                  <strong style={{ textTransform: 'uppercase', color: 'var(--gold-200)' }}>{r.platform}</strong>
                  <span>{r.detail}</span>
                </div>
              ))}
            </div>
            <div className="inline-edit-actions">
              <a href={socialBroadcastResult.shareLinks.wa} target="_blank" rel="noreferrer" className="btn-nav-donate" style={{ fontSize: 13, textDecoration: 'none' }}>
                Share to WhatsApp
              </a>
              <a href={socialBroadcastResult.shareLinks.x} target="_blank" rel="noreferrer" className="btn-secondary" style={{ padding: '10px 14px', fontSize: 13, textDecoration: 'none' }}>
                Post on X
              </a>
              <a href={socialBroadcastResult.shareLinks.fb} target="_blank" rel="noreferrer" className="btn-expand" style={{ padding: '10px 14px', fontSize: 13, textDecoration: 'none' }}>
                Share Facebook
              </a>
              <button
                type="button"
                className="btn-expand"
                style={{ padding: '10px 14px', fontSize: 13 }}
                onClick={() => {
                  navigator.clipboard?.writeText(socialBroadcastResult.shareLinks.igCaption);
                  setIgCopied(true);
                }}
              >
                {igCopied ? 'Copied IG / YT Caption!' : 'Copy IG / YT Caption'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
