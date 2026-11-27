import { formatNaira, PRODUCTS, RECRUITER_TRIAL_DAYS } from "./billing";
import { MAX_TAILORED, MAX_TAILORED_PRO, PRO_GROQ_DAILY_RUNS, TAILOR_ENGINES } from "./tailor";

/*
 * Copy and picture references for the marketing pages (/, /product, /featured, /use-cases).
 * Nothing here is presented as a real person's words: the use-case pages describe what a page can hold, with no
 * invented names, quotes or results. Real stories belong here only once real users have agreed to them.
 */

export const NAV = [
  { href: "/", label: "Home" },
  { href: "/product", label: "Product" },
  { href: "/featured", label: "Featured" },
  { href: "/use-cases", label: "Use cases" },
  { href: "/pricing", label: "Pricing" },
] as const;

export const LANDING = {
  skyline: { src: "/stock/landing/lagos-skyline.jpg", alt: "Lagos skyline under a blue sky" },
  waterfront: { src: "/stock/landing/lagos-waterfront.jpg", alt: "Aerial view of the Lagos waterfront and bridge" },
  bridge: { src: "/stock/landing/lekki-bridge.jpg", alt: "The Lekki-Ikoyi cable-stayed bridge" },
  traffic: { src: "/stock/landing/lagos-traffic.jpg", alt: "Aerial view of a busy Lagos street" },
  crafts: { src: "/stock/landing/crafts-market.jpg", alt: "A crafts market stall with masks and paintings" },
  fabrics: { src: "/stock/landing/fabrics.jpg", alt: "Folded African wax-print fabrics" },
  classroom: { src: "/stock/landing/classroom.jpg", alt: "A girl reading in a crowded classroom" },
  team: { src: "/stock/landing/team-laptops.jpg", alt: "Colleagues working together at laptops" },
} as const;

export const AUDIENCE = [
  "Job seekers",
  "Freelancers",
  "Students",
  "Creators",
  "Consultants",
  "Small businesses",
  "Researchers",
  "Volunteers",
  "Anyone with work to show",
] as const;

export const FEATURES = [
  {
    icon: "grid",
    title: "A page that looks finished",
    text: "Add projects, experience and credentials. Your page is laid out for you, in light or dark.",
  },
  {
    icon: "wand",
    title: "A CV for every job",
    text: "Pick one of four ATS-friendly layouts, then tailor your CV to any job with AI before you download it.",
  },
  {
    icon: "mail",
    title: "Enquiries in your inbox",
    text: "Visitors message you from the page. Every lead is saved and emailed to you.",
  },
  {
    icon: "eye",
    title: "See who is looking",
    text: "Page views and enquiries in one place, so you know what is working.",
  },
] as const;
export type FeatureIcon =
  | (typeof FEATURES)[number]["icon"]
  | "doc"
  | "link"
  | "bolt"
  | "check"
  | "user"
  | "phone"
  | "moon"
  | "shield"
  | "image"
  | "upload"
  | "search"
  | "chat"
  | "wand";

export type UseCase = {
  /** Who it is for, as a group. Never a named person. */
  who: string;
  photo: string;
  alt: string;
  title: string;
  text: string;
  /** What that group typically puts on the page. */
  puts: readonly string[];
};

export const USE_CASES: readonly UseCase[] = [
  {
    who: "Engineers and builders",
    photo: "/stock/landing/lekki-bridge.jpg",
    alt: "The Lekki-Ikoyi cable-stayed bridge",
    title: "One link on every bid",
    text: "Show the buildings, roads and sites you have delivered, then send a single link instead of a heavy PDF.",
    puts: ["Projects with role, location and status", "Registrations and certificates", "A CV clients can download"],
  },
  {
    who: "Freelancers and consultants",
    photo: "/stock/landing/team-laptops.jpg",
    alt: "Colleagues working together at laptops",
    title: "Let clients check you out before they call",
    text: "Past work and a clear way to get in touch, so the first conversation starts further along.",
    puts: ["Client work and outcomes", "A WhatsApp button and enquiry form", "Your CV, ready to download"],
  },
  {
    who: "Nurses, teachers and health workers",
    photo: "/stock/landing/team-laptops.jpg",
    alt: "Colleagues working together at laptops",
    title: "Credentials in one place",
    text: "Certificates, training and research are easy to lose in folders. Put them in front of employers in one scroll.",
    puts: ["Certifications with scans", "Experience and education", "Referees, shown only if you choose"],
  },
  {
    who: "Architects, designers and makers",
    photo: "/stock/landing/crafts-market.jpg",
    alt: "A crafts market stall with masks and paintings",
    title: "Start the pitch with the portfolio",
    text: "Pick the three projects worth talking through and let the rest sit one tap away.",
    puts: ["Photo-led project pages", "A picture pulled from any project's website", "Light and dark themes"],
  },
  {
    who: "Students and job seekers",
    photo: "/stock/landing/classroom.jpg",
    alt: "A girl reading in a crowded classroom",
    title: "A proper page before the first job",
    text: "Coursework, volunteering and early projects count. Show them properly and keep it current as you grow.",
    puts: ["Projects and volunteering", "Education and certificates", "One link for every application"],
  },
  {
    who: "Researchers and academics",
    photo: "/stock/landing/lagos-waterfront.jpg",
    alt: "Aerial view of the Lagos waterfront and bridge",
    title: "Publications beside your CV",
    text: "Reviewers and collaborators find your work and your CV in the same place.",
    puts: ["Research and publications", "A projects-first CV layout", "Contact details you control"],
  },
];

export type Plan = {
  name: string;
  price: string;
  per: string;
  blurb: string;
  tag: "Available now" | "Planned";
  featured?: boolean;
  points: readonly string[];
};

export const PLANS: readonly Plan[] = [
  {
    name: "Starter",
    price: "Free",
    per: "always",
    blurb: "Your page, your CV and your enquiries. Free for good.",
    tag: "Available now",
    points: [
      "One published page with your work",
      "Your CV in the layout you choose",
      "Enquiry form and WhatsApp button",
      `Tailor your CV to a job with AI, ${TAILOR_ENGINES.groq.dailyRuns} a day`,
      `Keep ${MAX_TAILORED} tailored CVs`,
      "Choose whether recruiters can find you",
    ],
  },
  {
    name: "Pro",
    price: formatNaira(PRODUCTS.talent_7.amountKobo),
    per: `for 7 days · ${formatNaira(PRODUCTS.talent_30.amountKobo)} for 30 · ${formatNaira(PRODUCTS.talent_90.amountKobo)} for 90`,
    blurb: "For when you are applying. Pay once; nothing renews by itself.",
    tag: "Available now",
    featured: true,
    points: [
      "Everything in Starter",
      `More AI tailoring every day (up to ${PRO_GROQ_DAILY_RUNS}, or Claude when switched on)`,
      `Keep ${MAX_TAILORED_PRO} tailored CVs, one per application`,
      "Pay by card, bank transfer or USSD",
    ],
  },
  {
    name: "Recruiter",
    price: formatNaira(PRODUCTS.recruiter_30.amountKobo),
    per: `a month · first ${RECRUITER_TRIAL_DAYS} days free`,
    blurb: "For hiring teams and agencies. Find people by their actual work.",
    tag: "Available now",
    points: [
      "Search professionals who chose to be found",
      "Describe who you need in plain words",
      "See why each person matches, and what is missing",
      "Shortlist, compare and keep notes",
      "Message people directly; they reply to you",
    ],
  },
];

export const FAQS = [
  {
    q: "Is it really free?",
    a: "Yes. Your page, CV downloads, enquiries and standard AI tailoring stay free. Pro is an optional pass for when you are applying a lot.",
  },
  {
    q: "Does Pro renew automatically?",
    a: "No. You pay once for 7, 30 or 90 days through Paystack. Nothing is charged again unless you buy again, and buying before a pass ends adds the days on top.",
  },
  {
    q: "Can recruiters see my profile?",
    a: "Only if you turn on “Let recruiters find me” in Settings. They see what is on your public page, never your private details, and their messages arrive in your Leads.",
  },
  { q: "Can I use my own domain?", a: "Not yet." },
  {
    q: "How does the AI use my information?",
    a: "Only when you tailor your CV. The job description and the parts of your page a CV is built from (your headline, summary, skills, experience, projects, certifications and education) are sent to an AI provider to write the result. Your contact details, private details, referees and photos are never sent, and your page only changes if you choose to use a version on it.",
  },
  {
    q: "Who sees my phone number?",
    a: "Only what you choose to show. Visitors can message you through the form without it.",
  },
  {
    q: "Which CV layouts are there?",
    a: "Classic, Modern, Projects and Minimal. All are single column with real text so recruiter systems can read them.",
  },
  {
    q: "Do I need photos for my projects?",
    a: "No. Add a website link and we read its picture, title and description. Otherwise upload a photo, or we show a stock photo for the category until you do.",
  },
] as const;

export const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/product" },
      { label: "CV layouts", href: "/product" },
      { label: "Enquiries", href: "/product" },
      { label: "Insights", href: "/product" },
      { label: "Link previews", href: "/product" },
    ],
  },
  {
    title: "Made for everyone",
    links: [
      { label: "Job seekers", href: "/use-cases" },
      { label: "Freelancers", href: "/use-cases" },
      { label: "Students", href: "/use-cases" },
      { label: "Small businesses", href: "/use-cases" },
      { label: "Anyone with work to show", href: "/use-cases" },
    ],
  },
  {
    title: "Explore",
    links: [
      { label: "Featured users", href: "/featured" },
      { label: "Use cases", href: "/use-cases" },
      { label: "How it works", href: "/product#how-it-works" },
      { label: "Questions", href: "/product#questions" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Create your page", href: "/signup" },
      { label: "Dashboard", href: "/dashboard" },
      { label: "Reset password", href: "/forgot-password" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms of service", href: "/terms" },
      { label: "Privacy policy", href: "/privacy" },
    ],
  },
] as const;

/** Every picture the marketing pages point at, so a test can check each file exists. */
export function marketingImagePaths(): string[] {
  const paths = new Set<string>();
  for (const l of Object.values(LANDING)) paths.add(l.src);
  for (const u of USE_CASES) paths.add(u.photo);
  return [...paths];
}
