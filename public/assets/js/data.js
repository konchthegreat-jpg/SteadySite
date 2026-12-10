/* STEADY — single source of truth for funding opportunities, budget and timeline.
   Every fact here was checked against the official page listed in `sources`
   on the review date below. Do not add grants, amounts or dates that are not
   on an official source page. Status is computed from the dates at runtime
   (see STEADY_DATA.statusOf) so cards never show a passed deadline as open. */
(function (global) {
  'use strict';

  var REVIEWED = 'December 10, 2026';

  var sources = {
    sfsProgram: { label: 'Society for Science — STEM Research Grants (program page)', url: 'https://www.societyforscience.org/stem-outreach-programs/stem-research-grants/', checked: true },
    sfsPortal: { label: 'Society for Science — STEM Research Grants application portal', url: 'https://srg.societyforscience.org/', checked: true },
    isas: { label: 'Illinois State Academy of Science — Student Research Grant', url: 'https://myisas.org/student-research-grant/', checked: true },
    ipef: { label: 'Indian Prairie Educational Foundation — Teacher Innovation Grants and Spring Grants', url: 'https://ipef204.org/teacher-grants/', checked: true },
    ijasContests: { label: 'Illinois Junior Academy of Science — Additional Contests (President’s Research Grant)', url: 'https://www.ijas.org/additional-contests', checked: true },
    ijasIsef: { label: 'Illinois Junior Academy of Science — ISEF (SRC deadlines)', url: 'https://www.ijas.org/isef', checked: true },
    ijasState: { label: 'Illinois Junior Academy of Science — State Exposition 2027', url: 'https://www.ijas.org/state', checked: true },
    ijasHome: { label: 'Illinois Junior Academy of Science — home (regional fairs)', url: 'https://www.ijas.org/', checked: true },
    taf612: { label: 'Toshiba America Foundation — Grants for Grades 6–12', url: 'https://toshiba.com/taf/612-2/', checked: true },
    tafNews: { label: 'Toshiba America Foundation — 2026 grant announcement (decision deadlines)', url: 'https://news.toshiba.com/press-releases/press-release-details/2026/Toshiba-Announces-119704-in-Grants-for-27-Innovative-STEM-Classroom-Projects/default.aspx', checked: true },
    exploravision: { label: 'Toshiba/NSTA ExploraVision — Rules & Requirements', url: 'https://www.exploravision.org/rules-requirements/', checked: true },
    exploravisionNsta: { label: 'NSTA — Toshiba/NSTA kick off 35th annual ExploraVision competition', url: 'https://www.nsta.org/press-release/toshiba-nsta-kickoff-35th-annual-exploravision-competition', checked: true },
    ecybermission: { label: 'eCYBERMISSION — competition home (AEOP / NSTA)', url: 'https://www.ecybermission.com/', checked: true },
    ecybermissionDates: { label: 'eCYBERMISSION — Important Dates', url: 'https://ecybermission.com/ImportantDates', checked: true },
    samsungSft: { label: 'Samsung — Solve for Tomorrow (official page)', url: 'https://www.samsung.com/us/solvefortomorrow/', checked: true },
    samsungNews: { label: 'Samsung Newsroom — 17th annual Solve for Tomorrow opens', url: 'https://news.samsung.com/us/samsung-opens-applications-17th-annual-solve-for-tomorrow-competition/', checked: true }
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
    },
    {
      id: 'taf',
      name: 'Grants for Grades 6–12',
      org: 'Toshiba America Foundation (TAF)',
      amount: 'Up to $5,000 for a grades 6–12 classroom project',
      amountShort: 'Up to $5,000',
      deadlineText: 'Rolling — decision dates Mar 1, Jun 1, Sep 1, Dec 1 for $5,000-or-less requests',
      opens: null,
      closes: '2027-03-01T23:59:59-06:00',
      applicationAvailable: true,
      applicant: 'Classroom teacher (grades 6–12 STEM), online application.',
      eligibility: [
        'Classroom teachers in grades 6–12 at U.S. schools apply online for a project they will run with their own students.',
        'Funds hands-on, project-based STEM learning; grants are paid to the school.',
        'A school may not hold more than one TAF grant at a time, and previous grantees must finish final reports before reapplying.'
      ],
      conditions: [
        'The 2026 press release lists decision deadlines of March 1, June 1, September 1 and December 1 for requests of $5,000 or less; larger requests have separate deadlines. Confirm the current schedule on the official page before applying.',
        'The guidelines exclude general computer hardware, salaries, textbooks, conferences and capital projects — the request must be a teacher-designed classroom project.',
        'A strong fit for STEADY: Ms. Mezo would apply as the teacher, with STEADY materials as the classroom project.'
      ],
      flags: [
        { kind: 'fit', text: 'Teacher-led: the classroom teacher applies; students do not apply directly.' }
      ],
      links: [sources.taf612, sources.tafNews]
    },
    {
      id: 'exploravision',
      name: 'ExploraVision (35th annual)',
      org: 'Toshiba / NSTA',
      amount: '$10,000 U.S. EE savings bond at maturity per first-place national winner; $5,000 per second-place winner',
      amountShort: 'Bonds up to $10,000',
      deadlineText: 'Jan 27, 2027 · 8 p.m. Eastern (coach submits)',
      opens: null,
      closes: '2027-01-27T20:00:00-05:00',
      applicationAvailable: true,
      applicant: 'Coach or mentor submits the team project online.',
      eligibility: [
        'Teams of 2–4 students in grades K–12; the team competes in the grade band of its oldest member (grades 10–12 = high school band).',
        'Students must be U.S. or Canadian citizens, full-time enrolled, and living in the U.S., U.S. territories or Canada.',
        'Free to enter; every team that submits receives an entry certificate, a gift and judge feedback.'
      ],
      conditions: [
        'The entry is a paper project: title, 150-word abstract, project description (up to 11 pages), bibliography and five sample webpages, submitted by the coach before the deadline.',
        'The competition asks teams to envision an existing technology as it could exist in 10+ years — STEADY would be entered as a future morphing-wing rescue UAV concept.',
        'It is a prize competition, not a grant: winnings are savings bonds and technology prizes, not project funding.'
      ],
      flags: [
        { kind: 'fit', text: 'Prize competition: rewards the concept write-up, not materials funding. Dates have differed between sources in past cycles — confirm at exploravision.org before scheduling.' }
      ],
      links: [sources.exploravision, sources.exploravisionNsta]
    },
    {
      id: 'ecybermission',
      name: 'eCYBERMISSION (25th annual)',
      org: 'U.S. Army Educational Outreach Program / NSTA',
      amount: 'U.S. EE savings bonds; value varies by award level (state, regional, national)',
      amountShort: 'Savings bonds',
      deadlineText: 'Registration closes Feb 24, 2027 · Mission Folder due Mar 3, 2027',
      opens: null,
      closes: '2027-02-24T23:59:59-06:00',
      applicationAvailable: true,
      applicant: 'Adult Team Advisor registers and leads a team of 2–4 students.',
      eligibility: [
        'Students in grades 6–9 attending U.S. or DoDEA schools; teams of 2–4 in the same grade, led by an adult Team Advisor.',
        'Team members must be U.S. citizens or legal permanent residents.',
        'Free, web-based competition: teams pick a community problem, investigate it, and submit a Mission Folder.'
      ],
      conditions: [
        'Registration closes Feb 24, 2027 and Mission Folders are due Mar 3, 2027, per the official Important Dates page.',
        'An advisor Mini-Grant program can add project-supply funds; the 2026–27 $250 kickstarter bonus required registration by Sept 20, 2026 (passed). Confirm current mini-grant terms on the official page.',
        'Winning teams must pass validation, including a review of team make-up, Mission Folder contents and citizenship status.'
      ],
      flags: [
        { kind: 'fit', text: 'Grade limit: open to grades 6–9 only. STEADY is eligible only if every team member is in grade 9 or below — check before registering.' }
      ],
      links: [sources.ecybermission, sources.ecybermissionDates]
    },
    {
      id: 'samsung-sft',
      name: 'Solve for Tomorrow (17th annual)',
      org: 'Samsung',
      amount: 'Prize packages up to $50,000 for the school (technology and classroom prizes)',
      amountShort: 'Up to $50,000 (school prizes)',
      deadlineText: 'Closed Dec 7, 2026 (extended deadline)',
      opens: null,
      closes: '2026-12-07T12:00:00-05:00',
      applicationAvailable: false,
      applicant: 'Teacher applies on behalf of a student team (grades 6–12).',
      eligibility: [
        'U.S. public school students in grades 6–12, working with their teacher, propose a STEM solution to a problem in their community.',
        'Prizes are awarded to the school, not to individuals.'
      ],
      conditions: [
        'The 2026–27 window closed Dec 7, 2026 (extended from Nov 23). Semi-finalists are announced Jan 20, 2027.',
        'This cycle cannot be entered. The next cycle has not been announced — past cycles open in late summer or fall; watch the official page from August 2027.'
      ],
      flags: [],
      links: [sources.samsungSft, sources.samsungNews]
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
    { date: '2027-01-27', label: 'ExploraVision entry deadline', detail: '8 p.m. Eastern. Coach submits the team project online.', confirmed: true, source: sources.exploravision },
    { date: '2027-02-24', label: 'eCYBERMISSION registration closes', detail: 'Teams of 2–4 (grades 6–9) plus an adult Team Advisor. Mission Folders due Mar 3, 2027.', confirmed: true, source: sources.ecybermissionDates },
    { date: '2027-03-01', label: 'Toshiba America Foundation decision date', detail: 'Next decision date for grades 6–12 requests of $5,000 or less.', confirmed: true, source: sources.tafNews },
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
