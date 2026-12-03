/* STEADY — single source of truth for funding opportunities, budget and timeline.
   Every fact here was checked against the official page listed in `sources`
   on the review date below. Do not add grants, amounts or dates that are not
   on an official source page. Status is computed from the dates at runtime
   (see STEADY_DATA.statusOf) so cards never show a passed deadline as open. */
(function (global) {
  'use strict';

  var REVIEWED = 'December 3, 2026';

  var sources = {
    sfsProgram: { label: 'Society for Science — STEM Research Grants (program page)', url: 'https://www.societyforscience.org/stem-outreach-programs/stem-research-grants/', checked: true },
    sfsPortal: { label: 'Society for Science — STEM Research Grants application portal', url: 'https://srg.societyforscience.org/', checked: true },
    isas: { label: 'Illinois State Academy of Science — Student Research Grant', url: 'https://myisas.org/student-research-grant/', checked: true },
    ipef: { label: 'Indian Prairie Educational Foundation — Teacher Innovation Grants and Spring Grants', url: 'https://ipef204.org/teacher-grants/', checked: true },
    ijasContests: { label: 'Illinois Junior Academy of Science — Additional Contests (President’s Research Grant)', url: 'https://www.ijas.org/additional-contests', checked: true },
    ijasIsef: { label: 'Illinois Junior Academy of Science — ISEF (SRC deadlines)', url: 'https://www.ijas.org/isef', checked: true },
    ijasState: { label: 'Illinois Junior Academy of Science — State Exposition 2027', url: 'https://www.ijas.org/state', checked: true },
    ijasHome: { label: 'Illinois Junior Academy of Science — home (regional fairs)', url: 'https://www.ijas.org/', checked: true }
  };

  var grants = [
    {
      id: 'sfs',
      name: '2027 STEM Research Grants',
      org: 'Society for Science',
      amount: 'Up to $5,000 for specialized equipment, or $1,000 in pre-selected research kits',
      amountShort: 'Up to $5,000',
      deadlineText: 'Dec 4, 2026 · noon Eastern / 11 a.m. Central',
      opens: null,
      closes: '2026-12-04T12:00:00-05:00',
      applicationAvailable: true,
      applicant: 'Teacher-led. The teacher completes the application.',
      eligibility: [
        'Teachers employed full time by a school that includes at least one grade from 6 to 12, in the United States or US territories. Proof of employment is requested.',
        'The program supports authentic, inquiry-driven student research: independent investigation involving experimentation, engineering design or invention.',
        'It is not intended for whole-class sets of materials for traditional classroom instruction.'
      ],
      conditions: [
        'Funds must be accepted by the school or a nonprofit associated with the school (for example, a parent-teacher association).',
        'The institution must sign a Memorandum of Understanding with the Society (school agreement required).',
        'A school can receive up to $5,000 in any combination of kits or funds every 3 years.',
        'The application must be completed by the teacher of their own accord. The portal states the grant is not intended as a way to fund an individual project at the request of a student, so confirm STEADY fits the program’s broader research-program criteria.'
      ],
      flags: [
        { kind: 'ai', text: 'The official program says AI tools should not be used to generate responses to application questions. This site summarizes the opportunity only. It does not draft, generate or auto-fill application answers.' },
        { kind: 'fit', text: 'Confirm fit: the program funds a teacher’s research program, not a single student project on request.' }
      ],
      links: [sources.sfsProgram, sources.sfsPortal]
    },
    {
      id: 'isas',
      name: '2027 Student Research Grant',
      org: 'Illinois State Academy of Science (ISAS)',
      amount: '$200 stated in description; confirm discrepancy with ISAS.',
      amountShort: '$200 stated · confirm cap',
      deadlineText: 'Dec 11, 2026 · time of day not stated',
      opens: '2026-10-19T00:00:00-05:00',
      closes: '2026-12-11T23:59:59-06:00',
      applicationAvailable: true,
      applicant: 'Student applicant (Illinois high school student), with a research mentor.',
      eligibility: [
        'Illinois high school, undergraduate and graduate students.',
        'ISAS membership is required. Proposals are considered only from members.'
      ],
      conditions: [
        'Application: a brief online form (name, contact information, school, research mentor, category, amount requested, abstract) plus a two-page, single-spaced, 12-point proposal with an itemized budget and references.',
        'The proposal must not identify the student, the school or the research advisor (blind review).',
        'Funds cannot cover salary, standard equipment (for example glassware, pH meters, measuring tapes), tuition, travel to meetings, manuscript preparation, publication costs or indirect costs.',
        'If selected, funds are mailed to the research supervisor’s address.'
      ],
      flags: [
        { kind: 'discrepancy', text: 'Award cap discrepancy: the official description states a $200 maximum for high school students, while the embedded application form states $250. Confirm with ISAS before budgeting.' }
      ],
      links: [sources.isas]
    },
    {
      id: 'ipef-spring',
      name: 'Spring Teacher Grant',
      org: 'Indian Prairie Educational Foundation (IPEF)',
      amount: '$500',
      amountShort: '$500',
      deadlineText: 'Applications Apr 5–19, 2027',
      opens: '2027-04-05T00:00:00-05:00',
      closes: '2027-04-19T23:59:59-05:00',
      applicationAvailable: true,
      applicant: 'District 204 teacher.',
      eligibility: [
        'A simplified $500 grant for smaller end-of-year projects by Indian Prairie School District 204 teachers.',
        'Proposals should align with District 204 curricula and the mission of IPEF.'
      ],
      conditions: [
        'Notifications and checks are sent no later than April 30, 2027.',
        'Recipients submit a summary of impact by May 28, 2027.',
        'IPEF’s grants page states an application is not considered without building principal or department chair approval, and lists exclusions such as food, transportation, athletic equipment and projects that have already occurred. Confirm which rules apply to Spring Grants.'
      ],
      flags: [],
      links: [sources.ipef]
    },
    {
      id: 'ijas',
      name: 'President’s Research Grant',
      org: 'Illinois Junior Academy of Science (IJAS)',
      amount: 'Up to $250 per year per project',
      amountShort: 'Up to $250',
      deadlineText: '2027 deadline not confirmed (see note)',
      opens: null,
      closes: '2027-04-15T23:59:00-05:00',
      applicationAvailable: false,
      applicant: 'Student applicant, with school sponsor support.',
      eligibility: [
        'Students of IJAS member schools, or individual members, who intend to participate in the IJAS State Exposition in Illinois.',
        'Any student with sponsor support can apply for reimbursement of purchased materials.'
      ],
      conditions: [
        'Projects with reusable equipment receive more consideration.',
        'Reusable equipment purchased under the grant becomes the property of the school and the school sponsor.',
        'The 2026 cycle is closed.'
      ],
      flags: [
        { kind: 'unconfirmed', text: 'The team dossier lists the 2027 deadline as not announced. When reviewed on December 3, 2026, the official IJAS page showed “APPLICATION DEADLINE: April 15th, 2027 at 11:59 PM CST”, but its application link (labeled “2026”) led to a “coming soon” page. Treat the date as unconfirmed and check with IJAS.' }
      ],
      links: [sources.ijasContests]
    },
    {
      id: 'ipef-tig',
      name: '2026–27 Teacher Innovation Grant',
      org: 'Indian Prairie Educational Foundation (IPEF)',
      amount: 'Awards ranged from $500 to $5,000',
      amountShort: '$500–$5,000',
      deadlineText: 'Closed Oct 19, 2026',
      opens: '2026-09-08T00:00:00-05:00',
      closes: '2026-10-19T23:59:59-05:00',
      applicationAvailable: false,
      applicant: 'District 204 teacher.',
      eligibility: [
        'District 204 teachers; proposals align with District 204 curricula and the mission of IPEF.'
      ],
      conditions: [
        'Applications were accepted Sept 8 – Oct 19, 2026. Awards are announced in early December; project period Jan 1 – May 28, 2027.',
        'This window is closed. The next opportunity from IPEF this school year is the Spring Teacher Grant.'
      ],
      flags: [],
      links: [sources.ipef]
    }
  ];

  var budget = {
    target: 650,
    rangeLow: 600,
    rangeHigh: 700,
    raised: 0,
    items: [
      { id: 'print', label: 'School 3D-print materials / service', amount: 170 },
      { id: 'struct', label: 'Structural prototype materials', amount: 145 },
      { id: 'motion', label: 'Supervised motion-demonstration components', amount: 120 },
      { id: 'fixture', label: 'Measurement / test-fixture supplies', amount: 95 },
      { id: 'fasten', label: 'Fasteners / consumables', amount: 70 },
      { id: 'contingency', label: 'Contingency (if permitted)', amount: 50 }
    ]
  };

  /* date: ISO day (local display); end: optional range end; confirmed: seen on an official page */
  var timeline = [
    { date: '2026-12-03', label: 'Teacher review of the STEADY funding plan', detail: 'Ms. Mezo reviews this portal, the research plan and the budget.', confirmed: true, internal: true },
    { date: '2026-12-04', label: 'Society for Science STEM Research Grant deadline', detail: 'Noon Eastern / 11 a.m. Central. Teacher-led application.', confirmed: true, source: sources.sfsPortal },
    { date: '2026-12-11', label: 'ISAS Student Research Grant deadline', detail: 'Membership required. Time of day not stated.', confirmed: true, source: sources.isas },
    { date: '2027-02-01', label: 'IJAS initial ISEF SRC deadline', detail: '11:59 PM CST, as posted on the IJAS ISEF page.', confirmed: true, source: sources.ijasIsef },
    { date: '2027-02-15', label: 'IJAS registration', detail: 'From the team dossier. Not yet shown on an official IJAS page; confirm with your regional chair.', confirmed: false, source: sources.ijasHome },
    { date: '2027-02-01', end: '2027-03-31', label: 'IJAS regional fairs', detail: 'February–March. Exact dates vary by region.', confirmed: false, source: sources.ijasHome, fuzzy: true },
    { date: '2027-04-05', end: '2027-04-19', label: 'IPEF Spring Teacher Grant window', detail: '$500 grants. Checks by April 30, 2027.', confirmed: true, source: sources.ipef },
    { date: '2027-04-15', label: 'IJAS President’s Research Grant (posted, unconfirmed)', detail: 'Shown on the IJAS page, but the application link still says “coming soon”.', confirmed: false, source: sources.ijasContests },
    { date: '2027-04-30', end: '2027-05-01', label: 'IJAS State Exposition', detail: 'Renaissance Coliseum, Bradley University, Peoria, Illinois.', confirmed: true, source: sources.ijasState }
  ];

  function statusOf(g, now) {
    now = now || new Date();
    if (g.closes && now > new Date(g.closes)) return 'closed';
    if (g.opens && now < new Date(g.opens)) return 'upcoming';
    if (g.applicationAvailable === false) return 'upcoming';
    return 'open';
  }

  function daysUntil(iso, now) {
    now = now || new Date();
    return Math.ceil((new Date(iso) - now) / 86400000);
  }

  global.STEADY_DATA = {
    reviewed: REVIEWED,
    sources: sources,
    grants: grants,
    budget: budget,
    timeline: timeline,
    statusOf: statusOf,
    daysUntil: daysUntil
  };
})(window);
