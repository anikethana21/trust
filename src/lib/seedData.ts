export interface SiteSettings {
  id: string;
  hero_title_kn: string;
  hero_title_en: string;
  hero_desc_kn: string;
  hero_desc_en: string;
  trust_address: string;
  trust_email: string;
  trust_phone: string;
  upi_id: string;
  is_placeholder: boolean;
}

export interface ImpactStat {
  id: string;
  value_text: string;
  label_kn: string;
  label_en: string;
  motif: string;
  sort_order: number;
  is_manual_override?: boolean;
  is_placeholder: boolean;
}

export interface CategoryItem {
  id: string;
  slug: string;
  name_kn: string;
  name_en: string;
  motif: string;
  sort_order: number;
  is_visible: boolean;
  is_placeholder: boolean;
}

export interface PostItem {
  id: string;
  category_id: string;
  media_url: string;
  media_type: 'image' | 'video';
  title_kn: string;
  title_en: string;
  caption_kn: string;
  caption_en: string;
  location: string;
  author_kn: string;
  author_en: string;
  event_date: string;
  featured_until: string | null;
  impact_count?: number | null;
  sort_order: number;
  likes_count: number;
  is_placeholder: boolean;
}

export interface DiaryItem {
  id: string;
  title_kn: string;
  title_en: string;
  excerpt_kn: string;
  excerpt_en: string;
  body_kn: string;
  body_en: string;
  entry_date: string;
  read_minutes: number;
  is_placeholder: boolean;
}

const now = Date.now();
const tenDaysFromNow = new Date(now + 10 * 24 * 60 * 60 * 1000).toISOString();

export const INITIAL_SITE_DATA = {
  settings: {
    id: 'main',
    hero_title_kn: 'ಭರವಸೆಯ ಭವಿಷ್ಯಕ್ಕಾಗಿ ನಮ್ಮ ಸೇವಾ ಯಾತ್ರೆ',
    hero_title_en: 'Building a Hopeful Future Together',
    hero_desc_kn:
      'ಬಡ ಮಕ್ಕಳಿಗೆ ಶಿಕ್ಷಣ, ಹಸಿದವರಿಗೆ ಅನ್ನದಾನ ಮತ್ತು ಸಮುದಾಯದ ಆರೋಗ್ಯ ಸೇವೆಗಾಗಿ ಶ್ರಮಿಸುತ್ತಿರುವ ನಮ್ಮ ಟ್ರಸ್ಟ್‌ನ ದೈನಂದಿನ ಚಟುವಟಿಕೆಗಳು ಮತ್ತು ಅನುಭವಗಳ ದಿನಚರಿಯನ್ನು ಇಲ್ಲಿ ವೀಕ್ಷಿಸಿ.',
    hero_desc_en:
      'Follow the daily activities, community outreach, and field diary of Shree Paanchajanya Charitable Trust—dedicated to food security, education, and rural healthcare across Karnataka.',
    trust_address: 'Gauribidanur, Karnataka - 561208',
    trust_email: 'info@panchajanya.org.in',
    trust_phone: '+91 99007 34370',
    upi_id: 'panchajanya@upi',
    is_placeholder: true
  } as SiteSettings,

  stats: [
    { id: 'st-1', value_text: '450+', label_kn: 'ಅನ್ನದಾನ ಸೇವೆ', label_en: 'Meals Served', motif: 'crown', sort_order: 1, is_manual_override: false, is_placeholder: true },
    { id: 'st-2', value_text: '35', label_kn: 'ವಿದ್ಯಾರ್ಥಿ ನೆರವು', label_en: 'Students Supported', motif: 'feather', sort_order: 2, is_manual_override: false, is_placeholder: true },
    { id: 'st-3', value_text: '120+', label_kn: 'ಆರೋಗ್ಯ ತಪಾಸಣೆ', label_en: 'Health Checkups', motif: 'flute', sort_order: 3, is_manual_override: false, is_placeholder: true },
    { id: 'st-4', value_text: '605+', label_kn: 'ಒಟ್ಟು ಫಲಾನುಭವಿಗಳು', label_en: 'Total Lives Impacted', motif: 'crown', sort_order: 4, is_manual_override: false, is_placeholder: true }
  ] as ImpactStat[],

  categories: [
    { id: 'cat-food', slug: 'annadana', name_kn: 'ಅನ್ನದಾನ ಸೇವೆ', name_en: 'Food Drives (Annadana)', motif: 'feather', sort_order: 1, is_visible: true, is_placeholder: true },
    { id: 'cat-edu', slug: 'education', name_kn: 'ವಿದ್ಯಾದಾನ ಮತ್ತು ಶಿಕ್ಷಣ', name_en: 'Education Support', motif: 'crown', sort_order: 2, is_visible: true, is_placeholder: true },
    { id: 'cat-health', slug: 'healthcare', name_kn: 'ಆರೋಗ್ಯ ಸೇವೆ', name_en: 'Healthcare Camps', motif: 'feather', sort_order: 3, is_visible: true, is_placeholder: true }
  ] as CategoryItem[],

  posts: [
    {
      id: 'post-1',
      category_id: 'cat-food',
      media_url: 'https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1200&q=85',
      media_type: 'image',
      title_kn: 'ರಾಜಾಜಿನಗರದಲ್ಲಿ ಬೃಹತ್ ಭಾನುವಾರ ಅನ್ನದಾನ — 450+ ಮಂದಿಗೆ ಬಿಸಿ ಊಟ',
      title_en: 'Mega Sunday Annadana in Rajajinagar — 450+ Meals Served',
      caption_kn: 'ಭಾನುವಾರದ ಅನ್ನದಾನ ಸೇವೆಯಲ್ಲಿ 450 ಕ್ಕೂ ಹೆಚ್ಚು ಮಂದಿಗೆ ಬಿಸಿ ಊಟ ವಿತರಿಸಲಾಯಿತು.',
      caption_en: 'Served warm meals to over 450 community members during our Sunday Annadana drive.',
      location: 'Rajajinagar',
      author_kn: 'ಶ್ರೀ ಪಾಂಚಜನ್ಯ ತಂಡ',
      author_en: 'Shree Paanchajanya Team',
      event_date: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
      featured_until: tenDaysFromNow,
      impact_count: 450,
      sort_order: 1,
      likes_count: 142,
      is_placeholder: true
    },
    {
      id: 'post-2',
      category_id: 'cat-food',
      media_url: 'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=800&q=80',
      media_type: 'image',
      title_kn: 'ಆಸ್ಪತ್ರೆ ಹೊರಗೆ ಮಧ್ಯಾಹ್ನದ ಊಟದ ವ್ಯವಸ್ಥೆ',
      title_en: 'Hospital Afternoon Meal Service',
      caption_kn: 'ಸರ್ಕಾರಿ ಆಸ್ಪತ್ರೆಯ ಹೊರಗೆ ರೋಗಿಗಳ ಕುಟುಂಬಸ್ಥರಿಗೆ ಮಧ್ಯಾಹ್ನದ ಊಟದ ವ್ಯವಸ್ಥೆ ಮಾಡಲಾಯಿತು.',
      caption_en: 'Provided afternoon meals for patient families outside the government hospital.',
      location: 'Malleshwaram',
      author_kn: 'ಅನ್ನದಾನ ಘಟಕ',
      author_en: 'Annadana Unit',
      event_date: new Date(now - 15 * 24 * 60 * 60 * 1000).toISOString(),
      featured_until: null,
      impact_count: 0,
      sort_order: 2,
      likes_count: 118,
      is_placeholder: true
    },
    {
      id: 'post-3',
      category_id: 'cat-edu',
      media_url: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85',
      media_type: 'image',
      title_kn: 'ತುಮಕೂರು ಗ್ರಾಮೀಣ ಶಾಲಾ ಮಕ್ಕಳಿಗೆ 35 ಶೈಕ್ಷಣಿಕ ಕಿಟ್ ವಿತರಣೆ',
      title_en: '35 Rural Students Equipped with Complete Learning Kits in Tumakuru',
      caption_kn: 'ಸರ್ಕಾರಿ ಶಾಲೆಯ 35 ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ನೋಟ್ ಪುಸ್ತಕ, ಬ್ಯಾಗ್ ಮತ್ತು ಲೇಖನ ಸಾಮಗ್ರಿಗಳನ್ನು ವಿತರಿಸಲಾಯಿತು.',
      caption_en: 'Distributed notebooks, school bags, and learning kits to 35 government school students.',
      location: 'Tumakuru',
      author_kn: 'ವಿದ್ಯಾ ವಿಭಾಗ',
      author_en: 'Education Wing',
      event_date: new Date(now - 4 * 24 * 60 * 60 * 1000).toISOString(),
      featured_until: tenDaysFromNow,
      impact_count: 35,
      sort_order: 1,
      likes_count: 98,
      is_placeholder: true
    },
    {
      id: 'post-4',
      category_id: 'cat-health',
      media_url: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1200&q=85',
      media_type: 'image',
      title_kn: 'ಉಚಿತ ನೇತ್ರ ಮತ್ತು ಆರೋಗ್ಯ ತಪಾಸಣಾ ಶಿಬಿರ — 120 ಹಿರಿಯರಿಗೆ ಸೇವೆ',
      title_en: 'Free Eye Screening & Health Camp — 120 Seniors Examined',
      caption_kn: 'ಉಚಿತ ನೇತ್ರ ಹಾಗೂ ಸಾಮಾನ್ಯ ಆರೋಗ್ಯ ತಪಾಸಣಾ ಶಿಬಿರದಲ್ಲಿ 120 ಹಿರಿಯ ನಾಗರಿಕರಿಗೆ ಉಚಿತ ಔಷಧ ನೀಡಲಾಯಿತು.',
      caption_en: 'Free eye screening and general health camp served 120 senior citizens with complimentary medicines.',
      location: 'Bengaluru',
      author_kn: 'ಆರೋಗ್ಯ ತಂಡ',
      author_en: 'Medical Team',
      event_date: new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString(),
      featured_until: tenDaysFromNow,
      impact_count: 120,
      sort_order: 1,
      likes_count: 203,
      is_placeholder: true
    }
  ] as PostItem[],

  diary: [
    {
      id: 'diary-1',
      title_kn: 'ಅನ್ನದಾನದ ಸಂತೃಪ್ತಿ: ರಾಜಾಜಿನಗರದ ಮುಂಜಾನೆ',
      title_en: 'Reflections from Sunday Annadana in Rajajinagar',
      excerpt_kn: 'ಬೆಳಿಗ್ಗೆ 7 ಗಂಟೆಗೆ ಪ್ರಾರಂಭವಾದ ಅಡುಗೆ ಸಿದ್ಧತೆ, ಸ್ವಯಂಸೇವಕರ ಉತ್ಸಾಹ ಮತ್ತು 450 ಮಂದಿಯ ಮುಖದಲ್ಲಿ ಕಂಡ ನಗು ನಮ್ಮ ದಿನವನ್ನು ಸಾರ್ಥಕಗೊಳಿಸಿತು.',
      excerpt_en: 'Morning preparations began at 7 AM. Seeing 450 community members share a warm meal reminded us why consistency matters.',
      body_kn: 'ಬೆಳಿಗ್ಗೆ 7 ಗಂಟೆಗೆ ಪ್ರಾರಂಭವಾದ ಅಡುಗೆ ಸಿದ್ಧತೆ, ಸ್ವಯಂಸೇವಕರ ಉತ್ಸಾಹ ಮತ್ತು 450 ಮಂದಿಯ ಮುಖದಲ್ಲಿ ಕಂಡ ನಗು ನಮ್ಮ ದಿನವನ್ನು ಸಾರ್ಥಕಗೊಳಿಸಿತು.',
      body_en: 'Morning preparations began at 7 AM. Seeing 450 community members share a warm meal reminded us why consistency matters.',
      entry_date: '2026-11-28',
      read_minutes: 3,
      is_placeholder: true
    },
    {
      id: 'diary-2',
      title_kn: 'ಗ್ರಾಮೀಣ ಆರೋಗ್ಯ ಶಿಬಿರದ ಅನುಭವಗಳು',
      title_en: 'Field Notes: Rural Eye & Health Screening Camp',
      excerpt_kn: 'ತಜ್ಞ ವೈದ್ಯರ ತಂಡದೊಂದಿಗೆ 120 ಹಿರಿಯರ ತಪಾಸಣೆ ನಡೆಸಿದಾಗ, ಸಮಯಕ್ಕೆ ಸರಿಯಾದ ಚಿಕಿತ್ಸೆ ಎಷ್ಟು ಮುಖ್ಯವೆಂಬುದು ಮತ್ತೊಮ್ಮೆ ಅರಿವಾಯಿತು.',
      excerpt_en: 'Partnering with volunteer doctors to screen 120 seniors reinforced how vital accessible primary care is in semi-urban areas.',
      body_kn: 'ತಜ್ಞ ವೈದ್ಯರ ತಂಡದೊಂದಿಗೆ 120 ಹಿರಿಯರ ತಪಾಸಣೆ ನಡೆಸಿದಾಗ, ಸಮಯಕ್ಕೆ ಸರಿಯಾದ ಚಿಕಿತ್ಸೆ ಎಷ್ಟು ಮುಖ್ಯವೆಂಬುದು ಮತ್ತೊಮ್ಮೆ ಅರಿವಾಯಿತು.',
      body_en: 'Partnering with volunteer doctors to screen 120 seniors reinforced how vital accessible primary care is in semi-urban areas.',
      entry_date: '2026-11-23',
      read_minutes: 4,
      is_placeholder: true
    }
  ] as DiaryItem[]
};

export function extractPostImpactCount(
  post: Pick<PostItem, 'title_en' | 'caption_en' | 'impact_count'>
): number {
  if (typeof post.impact_count === 'number' && Number.isFinite(post.impact_count) && post.impact_count >= 0) {
    return post.impact_count;
  }
  const combined = `${post.title_en || ''} ${post.caption_en || ''}`;
  const unitMatch = combined.match(
    /(\d[\d,]*)\s*\+?\s*(?:meals?|students?|rural students?|kids|children|seniors?|patients?|people|families|kits?|checkups?|beneficiaries|members)/i
  );
  if (unitMatch) {
    const num = Number(unitMatch[1].replace(/,/g, ''));
    if (Number.isFinite(num) && num < 1000000) return num;
  }
  const tokens = combined.match(/\b\d[\d,]*\b/g) || [];
  for (const tok of tokens) {
    const num = Number(tok.replace(/,/g, ''));
    if (Number.isFinite(num) && num > 0 && num < 1000000 && !(num >= 2020 && num <= 2035)) {
      return num;
    }
  }
  return 0;
}

export function computeSyncedStatValue(
  stat: Pick<ImpactStat, 'id' | 'label_en' | 'sort_order'>,
  posts: Pick<PostItem, 'category_id' | 'title_en' | 'caption_en' | 'impact_count'>[],
  categories: Pick<CategoryItem, 'id' | 'slug' | 'name_en'>[]
): string {
  const lbl = (stat.label_en || '').toLowerCase();
  const sumCategoryImpact = (slugHint: string, nameHint: string) => {
    const matchedIds = new Set(
      categories
        .filter((c) => c.slug.includes(slugHint) || c.name_en.toLowerCase().includes(nameHint))
        .map((c) => c.id)
    );
    return posts
      .filter((p) => matchedIds.has(p.category_id))
      .reduce((sum, p) => sum + extractPostImpactCount(p), 0);
  };

  if (stat.id === 'st-1' || lbl.includes('meal') || lbl.includes('food') || lbl.includes('annadana')) {
    const total = sumCategoryImpact('annadana', 'food');
    return `${total.toLocaleString('en-US')}+`;
  }
  if (stat.id === 'st-2' || lbl.includes('student') || lbl.includes('edu') || lbl.includes('school')) {
    const total = sumCategoryImpact('education', 'edu');
    return `${total.toLocaleString('en-US')}`;
  }
  if (stat.id === 'st-3' || lbl.includes('health') || lbl.includes('checkup') || lbl.includes('eye')) {
    const total = sumCategoryImpact('healthcare', 'health');
    return `${total.toLocaleString('en-US')}+`;
  }
  const grandTotal = posts.reduce((sum, p) => sum + extractPostImpactCount(p), 0);
  return `${grandTotal.toLocaleString('en-US')}+`;
}

export function syncAutoStats(
  stats: ImpactStat[],
  posts: PostItem[],
  categories: CategoryItem[]
): ImpactStat[] {
  return stats.map((st) => {
    if (st.is_manual_override) return st;
    return {
      ...st,
      value_text: computeSyncedStatValue(st, posts, categories)
    };
  });
}
