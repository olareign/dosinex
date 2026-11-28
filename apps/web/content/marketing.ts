/*
 * Copy and picture references for the marketing pages (/, /product, /featured, /use-cases).
 * Nothing here is presented as a real person's words: the use-case pages describe what a page can hold, with no
 * invented names, quotes or results. Real stories belong here only once real users have agreed to them.
 */

export const NAV = [
  { href: "/product", label: "For professionals" },
  { href: "/hiring", label: "For hiring teams" },
  { href: "/featured", label: "Featured" },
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
  "Engineers",
  "Freelancers",
  "Accountants",
  "Students",
  "Health workers",
  "Designers",
  "Consultants",
  "Hiring teams",
  "Anyone with work to show",
] as const;

export const FEATURES = [
  {
    icon: "grid",
    title: "A page that proves your work",
    text: "Projects with your role, dates, photos and links; certificates with scans. Laid out for you, in light or dark.",
  },
  {
    icon: "wand",
    title: "A CV for every job",
    text: "Pick one of four layouts, then tailor it to any job with AI, using only what is on your page.",
  },
  {
    icon: "search",
    title: "Found by hiring teams",
    text: "Switch it on and recruiters can find you by what you have done, with the evidence beside your name.",
  },
  {
    icon: "mail",
    title: "Enquiries in your inbox",
    text: "Clients and recruiters message you from the page. Every lead is saved and emailed to you.",
  },
] as const;

export type FeatureIcon =
  | "grid"
  | "doc"
  | "mail"
  | "eye"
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
      { label: "Hiring teams", href: "/hiring" },
    ],
  },
  {
    title: "Explore",
    links: [
      { label: "Featured users", href: "/featured" },
      { label: "Use cases", href: "/use-cases" },
      { label: "How it works", href: "/product#how-it-works" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", href: "/login" },
      { label: "Create your page", href: "/signup" },
      { label: "Start hiring", href: "/signup?as=recruiter" },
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
