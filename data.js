// Default seed data & agency constants for Lynx Agency (Jimma, Ethiopia)

export const AGENCY_INFO = {
  name: 'Lynx Agency',
  founder: 'Natanim (Nati)',
  city: 'Jimma, Ethiopia',
  phone: '+251 958 841 531',
  email: 'lenxagency1@gmail.com',
  tagline: 'Social media systems that turn local attention into measurable revenue.',
};

export const LEAD_STATUSES = ['New Lead', 'Contacted', 'Proposal Sent', 'Won'];

export const DEFAULT_TIMELINE_PHASES = [
  {
    key: 'onboarding',
    label: 'Days 1–3',
    title: 'Onboarding',
    subtitle: 'Access, brand assets & kickoff alignment',
    milestones: [
      'Collect brand guide, logo & photo assets',
      'Secure Instagram / TikTok / Telegram access',
      'Run 30-minute discovery & kickoff call',
      'Send welcome brief & communication schedule',
    ],
  },
  {
    key: 'strategy',
    label: 'Days 4–7',
    title: 'Strategy',
    subtitle: 'Research, content pillars & 30-day calendar',
    milestones: [
      'Local audience & competitor audit',
      'Lock 3 content pillars & brand voice',
      'Draft full 30-day content calendar',
      'Client sign-off on creative direction & KPIs',
    ],
  },
  {
    key: 'deliver',
    label: 'Weeks 2–4',
    title: 'Deliver',
    subtitle: 'Production, publishing & community growth',
    milestones: [
      'Week 2 shoot, edit & publishing batch live',
      'Week 3 reels, stories & carousels shipped',
      'Daily DM triage & comment engagement',
      'Week 4 hooks & boost optimization pass',
    ],
  },
  {
    key: 'report',
    label: 'Day 30',
    title: 'Report',
    subtitle: 'Performance review & next-month plan',
    milestones: [
      'Compile reach, saves, leads & follower metrics',
      'Assemble Monthly Performance Report PDF',
      'Host Day 30 review & insights call',
      'Present next-cycle renewal roadmap',
    ],
  },
];

export const DEFAULT_VAULT_DOCS = [
  {
    id: 'doc-timeline',
    title: 'Delivery Timeline',
    subtitle: '30-day client onboarding to reporting SOP',
    url: '',
    fileName: '',
    dataUrl: '',
    updatedAt: null,
  },
  {
    id: 'doc-leads',
    title: 'Lead Tracker',
    subtitle: 'Master CRM sheet & outreach pipeline PDF',
    url: '',
    fileName: '',
    dataUrl: '',
    updatedAt: null,
  },
  {
    id: 'doc-service-agreement',
    title: 'Service Agreement',
    subtitle: 'Client retainer scope, payment & terms',
    url: '',
    fileName: '',
    dataUrl: '',
    updatedAt: null,
  },
  {
    id: 'doc-contractor-agreement',
    title: 'Contractor Agreement',
    subtitle: 'Videographer, editor & designer terms',
    url: '',
    fileName: '',
    dataUrl: '',
    updatedAt: null,
  },
  {
    id: 'doc-monthly-report',
    title: 'Monthly Report',
    subtitle: 'Day 30 analytics & ROI report template',
    url: '',
    fileName: '',
    dataUrl: '',
    updatedAt: null,
  },
  {
    id: 'doc-packages',
    title: 'Packaged Services',
    subtitle: 'Starter, Growth & Authority rate card',
    url: '',
    fileName: '',
    dataUrl: '',
    updatedAt: null,
  },
];

export const DEFAULT_PORTFOLIO_CASES = [
  {
    id: 'case-1',
    tag: 'Hospitality · Coffee',
    title: 'Specialty Coffee Launch',
    description: 'High-contrast product reels, roast-story carousels, and localized TikTok hooks built to drive weekend foot traffic.',
    result: '+184% Profile Reach',
    period: '30-Day Launch',
    image: 'assets/case-coffee.jpg',
  },
  {
    id: 'case-2',
    tag: 'Creative · Production',
    title: 'Brand Content System',
    description: 'Repeatable monthly shoot direction, edited vertical video batches, and visual grid consistency across Instagram & Telegram.',
    result: '3.2x Save Rate',
    period: 'Content Retainer',
    image: 'assets/case-retail.jpg',
  },
  {
    id: 'case-3',
    tag: 'Venue · Lifestyle',
    title: 'Lounge & Café Growth',
    description: 'Twilight venue storytelling, reservation DM funnels, and creator highlight coverage turning views into booked tables.',
    result: '64 DM Inquiries',
    period: 'Monthly Campaign',
    image: 'assets/case-hospitality.jpg',
  },
];

export const DEFAULT_PACKAGES = [
  {
    id: 'pkg-starter',
    name: 'Starter',
    tagline: 'Consistent presence & foundation',
    price: 'Custom Quote',
    featured: false,
    features: [
      '12 planned social posts / month (carousels & reels)',
      'Monthly content calendar & caption writing',
      'Profile optimization & visual grid direction',
      'Day 30 summary performance snapshot',
    ],
  },
  {
    id: 'pkg-growth',
    name: 'Growth',
    tagline: 'Full-funnel content & lead generation',
    price: 'Custom Quote',
    featured: true,
    features: [
      '20 posts / month including edited short-form reels',
      'Dedicated monthly shoot direction in Jimma',
      'DM & comment engagement playbook for inquiries',
      'Bi-weekly check-ins + full Day 30 analytics report',
    ],
  },
  {
    id: 'pkg-authority',
    name: 'Authority',
    tagline: 'Category leadership & multi-channel scale',
    price: 'Custom Quote',
    featured: false,
    features: [
      '30+ multi-format assets (Instagram, TikTok & Telegram)',
      'Campaign strategy, paid boost direction & scripts',
      'Priority editing turnaround & launch coverage',
      'Executive monthly ROI deck & growth roadmap',
    ],
  },
];

function offsetIso(minutesOffset) {
  const d = new Date(Date.now() + minutesOffset * 60000);
  return d.toISOString();
}

function offsetDateOnly(daysOffset) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createClientTimeline(name, startDate = offsetDateOnly(0), seedDone = {}) {
  const phases = DEFAULT_TIMELINE_PHASES.map((phase) => ({
    key: phase.key,
    label: phase.label,
    title: phase.title,
    subtitle: phase.subtitle,
    milestones: phase.milestones.map((text, idx) => ({
      id: `${phase.key}-${idx}`,
      text,
      done: Boolean(seedDone[phase.key]?.[idx]),
    })),
  }));
  return {
    id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    clientName: name,
    startDate,
    phases,
  };
}

export function getSeedState() {
  return {
    version: 1,
    settings: {
      clock24h: false,
      pinEnabled: false,
      pinHash: '',
      activeTimelineId: 'tl-seed-1',
    },
    tasks: [
      {
        id: 't-seed-1',
        title: 'Shoot espresso pour reels for Kaffa Roast',
        dueAt: offsetIso(42),
        tag: 'Production',
        priority: 'Deadline',
        done: false,
      },
      {
        id: 't-seed-2',
        title: 'Send Growth package proposal to Biftu Clinic',
        dueAt: offsetIso(185),
        tag: 'Sales',
        priority: 'Priority',
        done: false,
      },
      {
        id: 't-seed-3',
        title: 'Review Day 30 analytics PDF metrics',
        dueAt: offsetIso(310),
        tag: 'Reporting',
        priority: 'Standard',
        done: false,
      },
      {
        id: 't-seed-4',
        title: 'Tomorrow: Content calendar sign-off call',
        dueAt: offsetIso(1440),
        tag: 'Client Call',
        priority: 'Priority',
        done: false,
      },
      {
        id: 't-seed-5',
        title: 'Confirm client kickoff assets & brand kit',
        dueAt: offsetIso(-150),
        tag: 'Onboarding',
        priority: 'Standard',
        done: true,
      },
    ],
    leads: [
      {
        id: 'l-seed-1',
        name: 'Kaffa Roast Coffee House',
        businessType: 'Specialty Café',
        contact: '+251 917 440 218',
        status: 'Won',
        packageTier: 'Growth',
        note: 'Kickoff completed. Focused on weekend reel hooks & foot traffic.',
        createdAt: offsetIso(-12000),
      },
      {
        id: 'l-seed-2',
        name: 'Biftu Dental Clinic',
        businessType: 'Healthcare Clinic',
        contact: '@biftudental',
        status: 'Proposal Sent',
        packageTier: 'Growth',
        note: 'Requested trust-building doctor Q&A videos and booking DM script.',
        createdAt: offsetIso(-5200),
      },
      {
        id: 'l-seed-3',
        name: 'Sora Fashion Boutique',
        businessType: 'Retail & Apparel',
        contact: '+251 933 218 904',
        status: 'Contacted',
        packageTier: 'Starter',
        note: 'Interested in monthly product drop shoots and TikTok edits.',
        createdAt: offsetIso(-2100),
      },
      {
        id: 'l-seed-4',
        name: 'Gibe View Lounge',
        businessType: 'Hospitality & Events',
        contact: '@gibeviewlounge',
        status: 'New Lead',
        packageTier: 'Authority',
        note: 'Referred via Instagram DM — needs weekend event hype reels.',
        createdAt: offsetIso(-480),
      },
    ],
    timelines: [
      {
        id: 'tl-seed-1',
        clientName: 'Kaffa Roast Coffee House',
        startDate: offsetDateOnly(-8),
        phases: DEFAULT_TIMELINE_PHASES.map((phase) => ({
          key: phase.key,
          label: phase.label,
          title: phase.title,
          subtitle: phase.subtitle,
          milestones: phase.milestones.map((text, idx) => {
            const doneMap = {
              onboarding: [true, true, true, true],
              strategy: [true, true, true, false],
              deliver: [true, false, false, false],
              report: [false, false, false, false],
            };
            return {
              id: `${phase.key}-${idx}`,
              text,
              done: Boolean(doneMap[phase.key]?.[idx]),
            };
          }),
        })),
      },
    ],
    vaultDocs: structuredClone(DEFAULT_VAULT_DOCS),
    packages: structuredClone(DEFAULT_PACKAGES),
    scratchpad: 'Hook ideas for Jimma café shoots:\n- Morning roast sound design (first 2 seconds)\n- Behind-the-bar latte art speed ramp\n- "One table, two stories" weekend reel series',
    noteSnippets: [
      {
        id: 'n-seed-1',
        text: 'Always confirm lighting & tripod battery 2 hours before afternoon venue shoots.',
        createdAt: offsetIso(-1440),
      },
    ],
  };
}

export function getEmptyState() {
  return {
    version: 1,
    settings: {
      clock24h: false,
      pinEnabled: false,
      pinHash: '',
      activeTimelineId: null,
    },
    tasks: [],
    leads: [],
    timelines: [],
    vaultDocs: structuredClone(DEFAULT_VAULT_DOCS),
    packages: structuredClone(DEFAULT_PACKAGES),
    scratchpad: '',
    noteSnippets: [],
  };
}
