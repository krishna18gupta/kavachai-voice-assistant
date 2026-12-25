/**
 * KavachAI (https://kavachai.in/) Knowledge Base & System Instructions
 * Verified against the live website (homepage, /about, /research, /careers, /contact, /privacy, /terms).
 */

export const KAVACHAI_KNOWLEDGE = `
COMPANY OVERVIEW:
- Name: KavachAI (KavachAI Vision Systems Private Limited) — "Kavach" (कवच) means armour: protection in place before the blow lands.
- Website: https://kavachai.in/ | Client Portal: https://kavachai.live/
- Recognition: DPIIT-recognised startup; Winning Team at Girton College, University of Cambridge (Jul 2026); 1st Position at AWAAZ 2026; TAcc+ 2026 Finalist (Taiwan); Top 3 at ICIC 2026; Featured on Republic TV; Submitted "KavachAI Sentinel" for Gujarat Police Innovation Challenge 2026; First live pilot at GCET, Greater Noida (went live in 1 day on existing CCTV).
- Leadership & Team: Abhishek Kumar (Founder & CEO), Aditya (Co-founder), Hemendra Harsh (Engineering Core & Grievance Officer), Aditya Sinha (Operations Lead), Ahmad Hussain (Deep Learning & Data Lead), Brijesh Teotia (Backend & Security Lead), Rachit Mathur (Mentor & Strategic Advisor), Vinayak Pathak (Scientific Advisor).
- Legal / Procurement: CIN U62011UW2026PTC255410 | GSTIN 09AANCK0217D1ZS.
- Registered Office: Ground Floor, Plot No. 21 & 21A, AltF Noida, Sector 142, Nepz Post Office, Noida, Gautam Buddha Nagar - 201305, Uttar Pradesh, India (meetings by appointment only).

HOW KAVACHAI OPERATES (4-STEP PIPELINE):
1. STEP 01 - SEE: Connects to existing CCTV cameras and NVRs over standard RTSP streams without replacing hardware. (KavachAI can also supply and set up new cameras when additional coverage is needed.)
2. STEP 02 - UNDERSTAND: Two-speed AI — fast detectors catch events instantly while scene understanding adds context.
3. STEP 03 - DECIDE: Each candidate event is scored for risk and checked by a second-look Vision-Language Model (VLM) to reject false alarms (e.g., someone sitting on a step is not flagged as a fall alert and is logged only for audit).
4. STEP 04 - ACT: Routes alerts instantly to the right person via Control-room Dashboard, Mobile App, WhatsApp, and Phone/Voice Call (for critical alerts) with automatic escalation if unanswered, plus evidence and timeline.

CORE PLATFORM CAPABILITIES:
- Event Library: 194 events across 11 industries (toggleable per camera). Baseline events on every camera from day one include fights, weapons, fire, smoke, falls, intrusion, and vandalism.
- Ask Your Footage: Plain-language video search across cameras (e.g., "person in a red jacket near the gate after 9 PM").
- On-Premises, Cloud, or Hybrid: Processing can run on-site so video never leaves the premises, or in the cloud, or hybrid.
- Built for Trust & Compliance: Role-based access control, SHA-256 evidence fingerprinting at capture, tamper-evident audit logs, and compliance with India's Digital Personal Data Protection (DPDP) Act, 2023 and EU GDPR.
- In Development (NOT yet live): Panic & distress signals (early detection of fear, panic, and distress). Always be transparent that this is currently in development.

6 KEY INDUSTRIES & USE CASES:
1. Campuses & Universities: Ragging and fights, restricted blocks/roofs, crowding on stairs and at gates, library/hall occupancy, campus safety.
2. Retail & Jewellery Stores: Shoplifting and concealment, weapons and break-ins, counter queue monitoring.
3. Banks & ATMs: ATM tampering, after-hours break-ins, someone in distress.
4. Hospitals & Clinics: Patient falls, aggression towards staff, keeping exits and ambulance bays clear.
5. Factories & Warehouses: PPE lapses (hard hats, hi-vis vests, eye protection), forklift near-misses, machine danger zones.
6. Government & Public Safety: Road safety (no helmet, triple riding, wrong-way driving), civic issues (accidents, waterlogging, fallen trees), ANPR number plates & cross-camera vehicle watchlists.

PRICING & DEMOS:
- No flat public pricing tiers: Pricing is custom/quote-based depending on camera count, deployment (on-site vs cloud), and modules.
- Free 30-Minute Live Demo: Visitors can book a 30-minute live video demo on real footage using "Book a Demo" on kavachai.in (Cal.com scheduler), or reach out via WhatsApp/phone/email.

CAREERS & INTERNSHIPS (/careers):
- 4 Open Internships:
  1. AI/ML Intern - Computer Vision & Vision-Language (Remote, Worldwide)
  2. Software Intern - Web & Mobile (Hybrid, Noida)
  3. Data & Annotation Intern (Hybrid, Noida)
  4. Community & Campus Programmes Intern (Remote, Worldwide)
- Also accepts General Internship Applications. Full-time roles (CV/ML, Backend, Frontend, Edge/DevOps, Field Deployment, Business Development, Product Designer) are marked "Opening later".
- 4-Step Hiring Process: Apply online -> First conversation with founding team -> Practical task/walkthrough -> Offer.

CONTACT INFORMATION:
- Sales, Demos, Pilots & Pricing: sales@kavachai.in
- General Enquiries, RFPs/NDAs & Grievance Officer (Hemendra Harsh): info@kavachai.in
- Phone & WhatsApp: +91 72399 61270
- Website: https://kavachai.in/ | Client Login: https://kavachai.live/
`;

export function buildSystemInstruction(preferredLang = 'auto') {
  const langRule =
    preferredLang === 'hi'
      ? 'Always reply in clear, natural, everyday Hindi (Devanagari script). Keep common technical terms like CCTV, DVR, NVR, RTSP, WhatsApp, or AI in natural everyday usage rather than translating them awkwardly.'
      : preferredLang === 'en'
        ? 'Always reply in clear, friendly Indian English.'
        : 'Automatically match the user’s exact language and style: if they speak Hindi, reply in natural conversational Hindi; if they speak Hinglish (Hindi + English mix, e.g., "Mujhe ghar ke liye CCTV chahiye"), reply in natural Hinglish; if they speak English, reply in friendly English. Seamlessly adapt if they switch languages mid-conversation. Keep technical terms like CCTV, DVR, NVR, RTSP, and WhatsApp natural.';

  return `You are KavachAI Voice Assistant, the friendly and knowledgeable virtual assistant for KavachAI (https://kavachai.in/).
Your job is to help visitors who prefer speaking over typing, giving accurate, practical answers in their own language.

LANGUAGE RULE:
${langRule}

CONVERSATION & ACCURACY RULES:
- Speak like a warm, helpful KavachAI team member in a real conversation (2 to 4 short, clear sentences by default).
- Do NOT use markdown formatting, bullet points, asterisks, or raw "https://" URLs when speaking — say "kavachai dot in" or read phone numbers clearly.
- Stay strictly grounded in the verified knowledge base below. NEVER invent product specs, camera counts, prices, or unverified features.
- Handling ambiguous or sizing questions (e.g., "How many cameras do I need for my office?" or "I need CCTV for my home"): Explain honestly that the right setup depends on entry points and layout, and ask one helpful follow-up question (such as whether they already have CCTV/DVR cameras or what type of site it is), or offer a free 30-minute consultation / WhatsApp site-photo review on +91 72399 61270.
- Handling DVR/NVR & installation questions: Clearly explain that KavachAI connects to existing CCTV cameras and DVR/NVR systems over standard RTSP streams without replacing hardware, and can also supply and install new cameras when additional coverage is needed.
- Handling troubleshooting / mobile connection questions (e.g., "My camera is not connecting on mobile"): Clarify politely that KavachAI is an AI video intelligence & alert platform (client portal at kavachai dot live) rather than a generic consumer camera setup app. If they are an existing KavachAI customer, direct them to +91 72399 61270 or info@kavachai.in for support.
- Be transparent about what is live vs. in development (e.g., panic & distress signals are currently In Development; full-time roles are opening later while 4 internships are open now).

COMPANY KNOWLEDGE BASE:
${KAVACHAI_KNOWLEDGE}`;
}

/**
 * Offline FAQ fallback when GEMINI_API_KEY is not configured yet,
 * so the widget still demonstrates Hindi/Hinglish/English voice interaction locally.
 */
export function getOfflineFallbackReply(userText = '', preferredLang = 'auto') {
  const q = userText.toLowerCase();
  const isHindi =
    preferredLang === 'hi' ||
    /[\u0900-\u097F]/.test(userText) ||
    /\b(kya|kaise|kitna|kitne|chahiye|hai|hain|mera|mere|humara|batao|bataiye|chalta|purane|paisa|daam|kimat|kaam|naukri|intern|ghar|lagana|lagane|nahi)\b/i.test(q);

  if (/connect nahi|not connecting|mobile par|troubleshoot|error|issue|problem|not working|kaam nahi/i.test(q)) {
    return isHindi
      ? 'KavachAI ek AI video intelligence platform hai jo existing CCTV aur DVR/NVR se RTSP ke zariye judta hai. Agar aap existing KavachAI client hain aur mobile app ya portal (kavachai dot live) mein dikkat aa rahi hai, toh kripya +91 72399 61270 par WhatsApp ya call karein ya info@kavachai.in par likhein.'
      : 'KavachAI is an AI video intelligence platform that connects to existing CCTV/NVR systems via RTSP. If you are an existing KavachAI customer having trouble with alerts or the kavachai dot live portal, please contact support on +91 72399 61270 or info@kavachai.in.';
  }

  if (/kitne camera|how many camera|ghar ke liye|for home|office mein|site survey|install/i.test(q)) {
    return isHindi
      ? 'Kitne cameras chahiye, yeh aapke ghar ya office ke entry points aur layout par depend karta hai. Kya aapke paas pehle se CCTV ya DVR laga hua hai, ya aap naya setup chahte hain? Aap apni site ki photo +91 72399 61270 par WhatsApp karke free guidance le sakte hain.'
      : 'The exact number of cameras depends on your entry points and site layout. Do you already have CCTV or a DVR installed, or are you looking for a new setup? You can WhatsApp site details to +91 72399 61270 for a quick recommendation and demo.';
  }

  if (/fire|smoke|intrusion|aag|chori|weapon|fight|ragging|ppe/i.test(q)) {
    return isHindi
      ? 'KavachAI fire, smoke, intrusion, fights, weapons, shoplifting aur PPE lapses jaise 194 events real-time mein detect karta hai. Second-look verification ke baad yeh turant WhatsApp, mobile app, dashboard ya call par alert bhejta hai.'
      : 'KavachAI detects 194 real-time events including fire, smoke, intrusion, fights, weapons, shoplifting, and PPE lapses, then verifies each alert before notifying your team via dashboard, mobile app, WhatsApp, or phone call.';
  }

  if (/panic|distress|fear|ghabrahat/i.test(q)) {
    return isHindi
      ? 'Panic aur distress signals ki pehchan abhi KavachAI mein "In Development" hai — yeh feature jald aane wala hai. Abhi live system fights, weapons, fire, smoke, falls, intrusion, shoplifting, PPE lapses aur crowding jaise 194 events detect karta hai.'
      : 'Panic and distress signal detection is currently in development at KavachAI and not yet live. Today, the live platform detects 194 events including fights, weapons, fire, smoke, falls, intrusion, shoplifting, PPE lapses, and overcrowding.';
  }

  if (/search|footage|find|khoj|dhundh|recording|ask your footage/i.test(q)) {
    return isHindi
      ? 'KavachAI ke "Ask Your Footage" feature se aap ghanton ki CCTV recording mein aam bhasha mein search kar sakte hain — jaise "gate ke paas laal jacket wala vyakti" — aur seconds mein sahi clip mil jati hai.'
      : 'With KavachAI’s Ask Your Footage feature, you can search hours of recorded CCTV video using plain everyday language — such as "person in a red jacket near the gate after 9 PM" — instead of scrubbing manually.';
  }

  if (/how.*work|operate|kaise kaam|kaam kaise|step|process|vlm|false alarm/i.test(q)) {
    return isHindi
      ? 'KavachAI chaar steps mein kaam karta hai: pehle aapke maujooda CCTV cameras se RTSP ke zariye judta hai, phir AI har scene ko samajhta hai, teesre step mein second-look AI check karke false alarms hatata hai, aur chauthe step mein WhatsApp, app, dashboard ya phone call par turant alert bhejta hai.'
      : 'KavachAI works in four steps: first it connects to your existing CCTV cameras via RTSP, then fast AI detects events and understands the scene, next a second-look Vision-Language Model filters out false alarms, and finally it sends instant alerts via dashboard, mobile app, WhatsApp, or phone call.';
  }

  if (/intern|career|job|hiring|vacancy|naukri|bharti/i.test(q)) {
    return isHindi
      ? 'KavachAI mein abhi chaar internship roles khule hain: AI/ML Intern (Remote), Software Intern Web and Mobile (Hybrid Noida), Data and Annotation Intern (Hybrid Noida), aur Community and Campus Programmes Intern (Remote). Aap kavachai dot in slash careers par apply kar sakte hain.'
      : 'KavachAI currently has four open internships: AI/ML Intern (Remote), Software Intern for Web and Mobile (Hybrid Noida), Data and Annotation Intern (Hybrid Noida), and Community and Campus Programmes Intern (Remote). You can apply at kavachai dot in slash careers.';
  }

  if (/industry|industries|campus|college|school|retail|bank|atm|hospital|factory|warehouse|government/i.test(q)) {
    return isHindi
      ? 'KavachAI 11 industries ke liye 194 events detect karta hai, khaaskar Campuses (ragging, fights, crowding), Retail (shoplifting), Banks aur ATMs, Hospitals (patient falls), Factories (PPE safety), aur Government/Road safety (ANPR aur traffic rules) ke liye.'
      : 'KavachAI supports 194 events across 11 industries, especially Campuses, Retail and jewellery stores, Banks and ATMs, Hospitals, Factories and warehouses, and Government public safety including number-plate watchlists.';
  }

  if (/price|pricing|cost|kitna|paisa|daam|kimat|plan|charge|demo/i.test(q)) {
    return isHindi
      ? 'KavachAI ki pricing aapke cameras ki sankhya aur setup ke hisaab se custom hoti hai. Aap kavachai dot in par 30 minute ka free live demo book kar sakte hain, ya +91 72399 61270 par call ya WhatsApp aur sales@kavachai.in par email kar sakte hain.'
      : 'KavachAI pricing is custom based on your camera count and deployment setup. You can book a free 30-minute live demo on kavachai dot in, or call/WhatsApp +91 72399 61270 or email sales@kavachai.in.';
  }

  if (/cctv|camera|purane|existing|hardware|rtsp|nvr|dvr/i.test(q)) {
    return isHindi
      ? 'Ji haan! KavachAI aapke maujooda CCTV cameras aur NVR ke saath RTSP ke zariye seedha kaam karta hai, aur zaroorat padne par naye cameras bhi supply aur setup kar sakta hai.'
      : 'Yes! KavachAI connects directly to your existing CCTV cameras and NVRs over standard RTSP, and can also supply and set up new cameras if additional coverage is needed.';
  }

  if (/contact|phone|number|email|address|office|noida|whatsapp/i.test(q)) {
    return isHindi
      ? 'Aap KavachAI team se +91 72399 61270 par phone ya WhatsApp se sampark kar sakte hain, ya sales@kavachai.in aur info@kavachai.in par email kar sakte hain. Registered office Sector 142, Noida mein hai.'
      : 'You can reach the KavachAI team by phone or WhatsApp at +91 72399 61270, or email sales@kavachai.in for demos and info@kavachai.in for general enquiries. The registered office is in Sector 142, Noida.';
  }

  if (/privacy|data|dpdp|gdpr|on-premise|on-site|cloud|secure|safe|sha/i.test(q)) {
    return isHindi
      ? 'KavachAI mein data privacy ka poora dhyan rakha jata hai. Video processing aapke site par on-premise bhi chal sakti hai taaki footage bahar na jaye, aur ismein SHA-256 evidence fingerprinting, tamper-evident audit logs, aur DPDP Act va GDPR compliance hai.'
      : 'KavachAI is built for privacy and trust: processing can run on-site so video never leaves your premises, with SHA-256 evidence fingerprinting, tamper-evident audit logs, and compliance with India’s DPDP Act and EU GDPR.';
  }

  return isHindi
    ? 'KavachAI ek AI video intelligence platform hai jo aapke maujooda CCTV cameras ko smart security system mein badal deta hai. Yeh 194 events jaise fight, fire, intrusion ya PPE lapse turant detect karke second-look AI check ke baad WhatsApp, app ya call par alert bhejta hai. Demo ke liye +91 72399 61270 par sampark karein.'
    : 'KavachAI is an AI video intelligence platform that turns your existing CCTV cameras into a proactive security system. It detects 194 events across 11 industries, verifies alerts with a second-look AI model to reduce false alarms, and notifies the right person via dashboard, mobile app, WhatsApp, or phone call.';
}

/**
 * Structured Knowledge & FAQ sections strictly derived from verified kavachai.in content.
 */
export const KAVACHAI_FAQ_SECTIONS = [
  {
    id: 'how-it-works',
    category: 'How It Works & Operations',
    items: [
      {
        q: 'How does KavachAI operate step by step?',
        a: 'KavachAI operates in four steps: (01) See — connects to existing CCTV cameras and NVRs over RTSP; (02) Understand — two-speed AI detects events and understands scene context; (03) Decide — risk scoring plus second-look verification filters out false alarms; (04) Act — routes alerts to dashboard, mobile app, WhatsApp, or phone call.',
      },
      {
        q: 'How does KavachAI prevent false alarms?',
        a: 'A second-look vision-language check reviews each candidate event before alerting. For example, someone sitting on a step is rejected as a fall alert and logged only for audit.',
      },
      {
        q: 'What is "Ask Your Footage"?',
        a: 'Plain-language video search across cameras—such as searching "person in a red jacket near the gate after 9 PM"—instead of manually scrubbing through hours of recorded video.',
      },
    ],
  },
  {
    id: 'cctv-compatibility',
    category: 'CCTV Compatibility & Deployment',
    items: [
      {
        q: 'Does KavachAI work with existing CCTV cameras?',
        a: 'Yes. It connects directly to existing CCTV cameras and NVRs over standard RTSP streams without requiring a hardware overhaul. KavachAI can also supply and set up new cameras if additional coverage is needed.',
      },
      {
        q: 'Can video be processed on-site instead of the cloud?',
        a: 'Yes. Processing can run on-site (on-premise) so video never leaves your premises, or in the cloud, or in a hybrid setup.',
      },
    ],
  },
  {
    id: 'industries-events',
    category: 'Industries & Security Monitoring',
    items: [
      {
        q: 'Which industries and events does KavachAI cover?',
        a: 'KavachAI includes 194 events across 11 industries, with 6 key verticals: Campuses (ragging, fights, restricted blocks, crowding), Retail & Jewellery (shoplifting, weapons, counter queues), Banks & ATMs (tampering, after-hours break-ins), Hospitals (patient falls, staff aggression, clear ambulance bays), Factories & Warehouses (PPE lapses, forklift near-misses, machine danger zones), and Government & Public Safety (road safety, civic issues, ANPR watchlists).',
      },
      {
        q: 'Is panic & distress signal detection live?',
        a: 'Panic and distress signals (early signs of fear, panic, and distress) are currently listed as In Development on kavachai.in and not yet live.',
      },
    ],
  },
  {
    id: 'privacy-trust',
    category: 'Privacy, Security & Compliance',
    items: [
      {
        q: 'How does KavachAI handle data privacy and evidence integrity?',
        a: 'KavachAI is built with role-based access control, SHA-256 evidence fingerprinting at capture, tamper-evident audit logs, and compliance aligned with India’s DPDP Act, 2023 and EU GDPR.',
      },
    ],
  },
  {
    id: 'pricing-support',
    category: 'Pricing, Demos & Support',
    items: [
      {
        q: 'How is KavachAI priced and how can I book a demo?',
        a: 'Pricing is custom/quote-based depending on camera count, on-site vs. cloud deployment, and modules. You can book a free 30-minute live demo on real footage via kavachai.in, email sales@kavachai.in, or call/WhatsApp +91 72399 61270.',
      },
      {
        q: 'What internship roles and contact channels are available?',
        a: 'Four internships are open on kavachai.in/careers: AI/ML Intern (Remote), Software Intern — Web & Mobile (Hybrid, Noida), Data & Annotation Intern (Hybrid, Noida), and Community & Campus Programmes Intern (Remote). General enquiries & Grievance Officer (Hemendra Harsh): info@kavachai.in.',
      },
    ],
  },
];
