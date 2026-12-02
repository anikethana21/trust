'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type {
  CategoryItem,
  DiaryItem,
  ImpactStat,
  PostItem,
  SiteSettings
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
}

export default function TrustExperience({
  initialData,
  isTrusteeMode = false,
  trusteeEmail
}: TrustExperienceProps) {
  const router = useRouter();
  const [data, setData] = useState<SitePayload>(initialData);
  const [lang, setLang] = useState<'kn' | 'en'>('kn');
  const [scrolled, setScrolled] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  // Same-Page Plain Cream + Green Card Login Overlay
  const [showLogin, setShowLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Trustee AI Agent Composer
  const [showComposer, setShowComposer] = useState(false);
  const [rawNotes, setRawNotes] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreview, setMediaPreview] = useState<string>('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [agentRec, setAgentRec] = useState<any>(null);
  const [agentBusy, setAgentBusy] = useState(false);

  // Trustee Audit Log & Donations Drawer
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [donations, setDonations] = useState<any[]>([]);

  // Public RAG Donor Chatbot
  const [showChat, setShowChat] = useState(false);
  const [chatQuestion, setChatQuestion] = useState('');
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'bot'; text: string }[]>([]);
  const [chatBusy, setChatBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Hand-drawn organic background canvas (lightweight offscreen pre-render)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const lotusCanvas = document.createElement('canvas');
    lotusCanvas.width = 560;
    lotusCanvas.height = 560;
    const lCtx = lotusCanvas.getContext('2d');
    if (lCtx) {
      lCtx.lineCap = 'round';
      lCtx.lineJoin = 'round';
      for (let i = 0; i < 7; i++) {
        const wobble = (i % 2 === 0 ? 1 : -1) * 8;
        lCtx.save();
        lCtx.translate(280, 280);
        lCtx.rotate((Math.PI * 2 / 7) * i + 0.12);
        lCtx.beginPath();
        lCtx.moveTo(0, -34);
        lCtx.bezierCurveTo(48 + wobble, -78, 56, -158, 4 + wobble * 0.4, -172);
        lCtx.bezierCurveTo(-48, -162, -46 - wobble, -76, 0, -34);
        lCtx.strokeStyle = 'rgba(138, 96, 52, 0.22)';
        lCtx.lineWidth = 1.6;
        lCtx.stroke();
        lCtx.restore();
      }
      lCtx.beginPath();
      lCtx.arc(280, 280, 24, 0, Math.PI * 2);
      lCtx.strokeStyle = 'rgba(138, 96, 52, 0.22)';
      lCtx.lineWidth = 1.5;
      lCtx.stroke();
    }

    let w = 0;
    let h = 0;
    let grad: CanvasGradient;
    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#f5e6ca');
      grad.addColorStop(0.5, '#ecd2a4');
      grad.addColorStop(1, '#dfc088');
    };
    resize();
    window.addEventListener('resize', resize);

    let t = 0;
    let raf = 0;
    const render = () => {
      t += 1;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const s1 = Math.min(w, h) * 0.8;
      ctx.save();
      ctx.translate(w * 0.85, h * 0.25);
      ctx.rotate(t * 0.0007);
      ctx.drawImage(lotusCanvas, -s1 / 2, -s1 / 2, s1, s1);
      ctx.restore();
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (data.featuredPosts.length <= 1) return;
    const id = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % data.featuredPosts.length);
    }, 5500);
    return () => clearInterval(id);
  }, [data.featuredPosts.length]);

  async function refreshSiteData() {
    const res = await fetch('/api/site-data');
    if (res.ok) {
      setData(await res.json());
    }
  }

  async function handleTrusteeLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword })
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
    await fetch('/api/auth/me', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  async function handleAnalyzeWithAgent() {
    if (!rawNotes.trim()) return;
    setAgentBusy(true);
    try {
      let uploadedUrl = mediaPreview || 'https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1200&q=85';

      // Upload to Cloudinary if configured
      if (mediaFile) {
        const signRes = await fetch('/api/cloudinary/sign', { method: 'POST' });
        const signData = await signRes.json();
        if (signData.configured) {
          const fd = new FormData();
          fd.append('file', mediaFile);
          fd.append('api_key', signData.apiKey);
          fd.append('timestamp', String(signData.timestamp));
          fd.append('signature', signData.signature);
          fd.append('folder', signData.folder);
          const resourceType = mediaType === 'video' ? 'video' : 'image';
          const upRes = await fetch(
            `https://api.cloudinary.com/v1_1/${signData.cloudName}/${resourceType}/upload`,
            { method: 'POST', body: fd }
          );
          const upJson = await upRes.json();
          if (upJson.secure_url) uploadedUrl = upJson.secure_url;
        }
      }

      const res = await fetch('/api/agent/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawNotes, mediaUrl: uploadedUrl, mediaType })
      });
      const json = await res.json();
      if (json.recommendation) {
        setAgentRec({ ...json.recommendation, media_url: uploadedUrl, media_type: mediaType });
      }
    } finally {
      setAgentBusy(false);
    }
  }

  async function handleApprovePublish() {
    if (!agentRec) return;
    setAgentBusy(true);
    try {
      await fetch('/api/agent/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(agentRec)
      });
      setShowComposer(false);
      setAgentRec(null);
      setRawNotes('');
      setMediaFile(null);
      await refreshSiteData();
    } finally {
      setAgentBusy(false);
    }
  }

  async function handleReorderCategory(id: string, direction: 'up' | 'down') {
    await fetch('/api/admin/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reorder_category', id, direction })
    });
    await refreshSiteData();
  }

  async function handleOpenAuditDrawer() {
    const res = await fetch('/api/admin/manage');
    if (res.ok) {
      const json = await res.json();
      setAuditLogs(json.auditLogs || []);
      setDonations(json.donations || []);
    }
    setShowAuditModal(true);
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
        body: JSON.stringify({ question: q, lang })
      });
      const json = await res.json();
      setChatMessages((prev) => [...prev, { role: 'bot', text: json.answer || '' }]);
    } finally {
      setChatBusy(false);
    }
  }

  const placeholderItems = [
    ...(data.settings.is_placeholder ? ['Hero Title & Description'] : []),
    ...data.stats.filter((s) => s.is_placeholder).map((s) => `Stat: ${s.label_en}`),
    ...data.categories.filter((c) => c.is_placeholder).map((c) => `Category: ${c.name_en}`),
    ...data.posts.filter((p) => p.is_placeholder).map((p) => `Post: ${p.title_en}`),
    ...data.diary.filter((d) => d.is_placeholder).map((d) => `Diary: ${d.title_en}`)
  ];

  return (
    <>
      <canvas ref={canvasRef} id="ambientCanvas" />

      <div className="container">
        {/* FLOATING NAVBAR */}
        <div className="nav-wrap">
          <nav className={`floating-nav ${scrolled ? 'is-scrolled' : ''}`}>
            <a href="#" className="brand">
              <img src="/images/logo.png" alt="Sri Panchajanya Charitable Trust" className="brand-logo" />
              <div>
                <span className="brand-title">
                  {lang === 'kn' ? 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)' : 'Sri Panchajanya Charitable Trust (R)'}
                </span>
                <span className="brand-sub">
                  {lang === 'kn' ? 'ಭರವಸೆಯ ಭವಿಷ್ಯಕ್ಕಾಗಿ' : 'For a Hopeful Future'}
                </span>
              </div>
            </a>

            <div className="nav-links">
              <a href="#activities">{lang === 'kn' ? 'ಚಟುವಟಿಕೆಗಳು' : 'Activities'}</a>
              <a href="#diary">{lang === 'kn' ? 'ದಿನಚರಿ' : 'Diary'}</a>
              <a href="#donate">{lang === 'kn' ? 'ದಾನ ಮಾಡಿ' : 'Donate'}</a>
              {isTrusteeMode ? (
                <>
                  <button onClick={() => setShowComposer(true)}>
                    {lang === 'kn' ? '+ ಹೊಸ ಪೋಸ್ಟ್ / ವೀಡಿಯೊ' : '+ New Post / Video'}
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
              <a href="#donate" className="btn-nav-donate">
                {lang === 'kn' ? 'ದಾನ ಮಾಡಿ' : 'Donate'}
              </a>
            </div>
          </nav>
        </div>

        {/* TRUSTEE MODE: INITIAL PLACEHOLDER CHECKLIST */}
        {isTrusteeMode && (
          <section className="trustee-banner">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <strong>Trustee Workspace Active ({trusteeEmail})</strong>
                <div style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>
                  {placeholderItems.length > 0
                    ? `${placeholderItems.length} placeholder items still need real data:`
                    : 'All initial placeholder items have been replaced with real trust data.'}
                </div>
              </div>
              <button className="btn-nav-donate" onClick={() => setShowComposer(true)}>
                + Upload Photo / Video with AI Agent
              </button>
            </div>
            {placeholderItems.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                {placeholderItems.slice(0, 8).map((item, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: 11.5,
                      padding: '4px 10px',
                      borderRadius: 999,
                      background: 'rgba(223,180,72,0.2)',
                      border: '1px solid rgba(223,180,72,0.45)'
                    }}
                  >
                    Needs Real Data: {item}
                  </span>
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
                {data.featuredPosts.map((post) => (
                  <article className="swipe-slide" key={post.id}>
                    <div className="swipe-media">
                      {post.media_type === 'video' ? (
                        <video src={post.media_url} controls muted playsInline />
                      ) : (
                        <img src={post.media_url} alt={post.title_en} />
                      )}
                    </div>
                    <div className="swipe-content">
                      <span className="swipe-pill">
                        {lang === 'kn' ? 'ವಿಶೇಷ ಕಾರ್ಯಕ್ರಮ · 10 ದಿನ' : 'Featured Event · 10-Day Spotlight'}
                      </span>
                      <h2 className="swipe-title">{lang === 'kn' ? post.title_kn : post.title_en}</h2>
                      <p className="swipe-desc">{lang === 'kn' ? post.caption_kn : post.caption_en}</p>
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
                ))}
              </div>
            </div>
          </section>
        )}

        {/* HERO */}
        <section className="hero-card">
          <div>
            <div className="eyebrow">
              {lang === 'kn' ? 'ನೋಂದಾಯಿತ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ · 80G & 12A' : 'Registered Charitable Trust · 80G & 12A'}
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
          </div>
          <div className="logo-stage">
            <img src="/images/chakra.png" alt="" className="hero-chakra-spin" />
            <div className="logo-pedestal">
              <img src="/images/logo.png" alt="Sri Panchajanya Logo" />
            </div>
          </div>
        </section>

        {/* 4-COLUMN GREEN IMPACT CARDS */}
        <section className="stats-grid">
          {data.stats.map((st) => (
            <div className="stat-card" key={st.id}>
              <div>
                <div className="stat-val">{st.value_text}</div>
                <div className="stat-lbl">{lang === 'kn' ? st.label_kn : st.label_en}</div>
              </div>
            </div>
          ))}
        </section>

        {/* CATEGORIES + HORIZONTAL AUTO-SCROLLING FEED */}
        <main className="main-stack">
          <section id="activities">
            <div className="section-head">
              <h2 className="section-title">
                {lang === 'kn' ? 'ವಿಭಾಗವಾರು ಸೇವಾ ಕ್ಷಣಗಳು' : 'Activities by Category'}
              </h2>
            </div>

            <div className="category-sections">
              {data.categories.map((cat, idx) => {
                const catPosts = data.posts.filter((p) => p.category_id === cat.id);
                const isExpanded = Boolean(expandedCats[cat.id]);
                return (
                  <React.Fragment key={cat.id}>
                    <div className="category-block">
                      <div className="category-bar">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <h3 className="category-name">{lang === 'kn' ? cat.name_kn : cat.name_en}</h3>
                          <span className="category-count">{catPosts.length}</span>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          {isTrusteeMode && (
                            <>
                              <button className="btn-expand" onClick={() => handleReorderCategory(cat.id, 'up')}>
                                Up
                              </button>
                              <button className="btn-expand" onClick={() => handleReorderCategory(cat.id, 'down')}>
                                Down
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

                      <div className={`category-track ${isExpanded ? 'is-expanded' : ''}`}>
                        {catPosts.map((post) => (
                          <article className="post-card" key={post.id}>
                            <div className="post-media">
                              {post.media_type === 'video' ? (
                                <video src={post.media_url} controls muted playsInline />
                              ) : (
                                <img src={post.media_url} alt={post.title_en} />
                              )}
                            </div>
                            <div className="post-body">
                              <strong style={{ fontSize: 13.5, color: 'var(--green-950)' }}>
                                {lang === 'kn' ? post.title_kn : post.title_en}
                              </strong>
                              <p className="post-caption">
                                {lang === 'kn' ? post.caption_kn : post.caption_en}
                              </p>
                            </div>
                          </article>
                        ))}
                      </div>
                    </div>

                    {idx < data.categories.length - 1 && (
                      <div className="motif-divider" aria-hidden="true">
                        <img src="/images/flute.png" alt="" className="flute-divider-img" />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </section>

          {/* DIARY */}
          <section id="diary">
            <div className="section-head">
              <h2 className="section-title">{lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ದಿನಚರಿ' : 'Trust Diary'}</h2>
            </div>
            <div className="diary-grid">
              {data.diary.map((entry) => (
                <article className="diary-card" key={entry.id}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-700)' }}>
                    {entry.entry_date}
                  </span>
                  <h3 style={{ fontSize: 17, color: 'var(--green-950)' }}>
                    {lang === 'kn' ? entry.title_kn : entry.title_en}
                  </h3>
                  <p style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--ink-700)' }}>
                    {lang === 'kn' ? entry.excerpt_kn : entry.excerpt_en}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* DONATE */}
          <section className="donate-banner" id="donate">
            <div>
              <h2 style={{ fontSize: 26, fontWeight: 800, marginBottom: 10 }}>
                {lang === 'kn' ? 'ಒಂದು ಚಿಕ್ಕ ನೆರವು, ಒಂದು ಹೊಸ ಭರವಸೆ' : 'Support Our Daily Mission'}
              </h2>
              <p style={{ fontSize: 14, lineHeight: 1.7, color: 'var(--green-200)' }}>
                {lang === 'kn'
                  ? `UPI ID: ${data.settings.upi_id} · 80G ತೆರಿಗೆ ವಿನಾಯಿತಿ ಲಭ್ಯವಿದೆ.`
                  : `Donate via UPI (${data.settings.upi_id}) · Verified by trustees with 80G tax receipt.`}
              </p>
            </div>
            <div>
              <div style={{ fontSize: 14, color: 'var(--gold-200)', fontWeight: 700 }}>
                {data.settings.trust_address} · {data.settings.trust_phone}
              </div>
            </div>
          </section>
        </main>

        {/* FOOTER */}
        <footer className="footer-glass" id="footer">
          <div>
            <strong>
              {lang === 'kn' ? 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್ (ರಿ)' : 'Sri Panchajanya Charitable Trust (R)'}
            </strong>
            <div style={{ fontSize: 12 }}>
              {data.settings.trust_address} · {data.settings.trust_email}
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
              {lang === 'kn' ? 'ದಾನಿಗಳ ಸಹಾಯ ಚಾಟ್' : 'Donor Assistant Chat'}
            </button>
          </div>
        </footer>
      </div>

      {/* SAME-PAGE PLAIN CREAM BACKGROUND + GREEN CARD TRUSTEE LOGIN OVERLAY */}
      {showLogin && (
        <div className="login-cream-overlay">
          <form className="login-green-card" onSubmit={handleTrusteeLogin}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h2 style={{ fontSize: 20, fontWeight: 800 }}>Trustee Login</h2>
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
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Trustee Username / Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="trustee1@panchajanya.org.in"
              />
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ fontSize: 12.5, fontWeight: 600 }}>Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>

            {loginError && (
              <div style={{ color: '#ffd2cc', fontSize: 12.5, marginBottom: 12 }}>{loginError}</div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="btn-nav-donate"
              style={{ width: '100%', justifyContent: 'center' }}
            >
              {loginLoading ? 'Verifying...' : 'Login'}
            </button>
          </form>
        </div>
      )}

      {/* AI AGENT ONE-STEP PHOTO/VIDEO COMPOSER */}
      {showComposer && (
        <div className="login-cream-overlay" style={{ background: 'rgba(3,28,20,0.6)', backdropFilter: 'blur(8px)' }}>
          <div className="login-green-card" style={{ maxWidth: 540 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ fontSize: 18 }}>New Photo / Video Post (AI Agent)</h3>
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
              style={{ width: '100%', padding: 12, borderRadius: 10, marginBottom: 12, color: '#081e16' }}
            />

            <button
              type="button"
              onClick={handleAnalyzeWithAgent}
              disabled={agentBusy}
              className="btn-secondary"
              style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }}
            >
              {agentBusy ? 'AI Agent Analyzing...' : 'Analyze & Recommend with AI Agent'}
            </button>

            {agentRec && (
              <div style={{ background: 'rgba(255,255,255,0.12)', padding: 14, borderRadius: 12, fontSize: 12.5, marginBottom: 12 }}>
                <div>
                  <strong>Category:</strong>{' '}
                  {agentRec.create_new_category
                    ? `${agentRec.create_new_category.name_en} (New Category)`
                    : 'Matched Existing Category'}
                </div>
                <div><strong>Title (EN):</strong> {agentRec.title_en}</div>
                <div><strong>Title (KN):</strong> {agentRec.title_kn}</div>
                <div><strong>Top Swipe Marquee:</strong> 10 days</div>
                <button
                  type="button"
                  onClick={handleApprovePublish}
                  disabled={agentBusy}
                  className="btn-nav-donate"
                  style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
                >
                  Approve &amp; Auto-Publish Everywhere
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AUDIT LOG & DONATIONS MODAL */}
      {showAuditModal && (
        <div className="login-cream-overlay" style={{ background: 'rgba(3,28,20,0.6)', backdropFilter: 'blur(8px)' }}>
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
            <h4 style={{ color: 'var(--gold-200)', marginBottom: 8 }}>Recent Audit Logs ({auditLogs.length})</h4>
            {auditLogs.map((log) => (
              <div key={log.id} style={{ fontSize: 12, padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                <strong>{log.actor_email}</strong> · {log.action} · {log.summary}
              </div>
            ))}
            <h4 style={{ color: 'var(--gold-200)', margin: '16px 0 8px' }}>Manual Donations ({donations.length})</h4>
            {donations.map((d) => (
              <div key={d.id} style={{ fontSize: 12, padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                {d.donor_name} · Rs.{d.amount_inr} · {d.status}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RAG DONOR CHATBOT */}
      {showChat && (
        <div className="login-cream-overlay" style={{ background: 'rgba(3,28,20,0.55)', backdropFilter: 'blur(8px)' }}>
          <div className="login-green-card" style={{ maxWidth: 460 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3>{lang === 'kn' ? 'ಟ್ರಸ್ಟ್ ಸಹಾಯ ಚಾಟ್' : 'Trust Donor Assistant'}</h3>
              <button
                onClick={() => setShowChat(false)}
                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff', padding: '5px 10px', borderRadius: 8, cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
            <div style={{ maxHeight: 240, overflowY: 'auto', marginBottom: 12, fontSize: 13 }}>
              {chatMessages.map((m, i) => (
                <div key={i} style={{ marginBottom: 8, opacity: m.role === 'user' ? 0.85 : 1 }}>
                  <strong>{m.role === 'user' ? 'You:' : 'Assistant:'}</strong> {m.text}
                </div>
              ))}
            </div>
            <form onSubmit={handleChatSend} style={{ display: 'flex', gap: 8 }}>
              <input
                value={chatQuestion}
                onChange={(e) => setChatQuestion(e.target.value)}
                placeholder={lang === 'kn' ? 'ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಕೇಳಿ...' : 'Ask about donations, 80G, events...'}
                style={{ marginTop: 0 }}
              />
              <button type="submit" disabled={chatBusy} className="btn-nav-donate">
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
