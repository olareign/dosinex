/*
 * Copy and picture references for the marketing pages (/, /product, /featured, /use-cases).
 * Nothing here is presented as a real person's words: the use-case pages describe what a page can hold, with no
 * invented names, quotes or results. Real stories belong here only once real users have agreed to them.
 */

/**
 * The calls to action, named once. One action keeps one name everywhere: the header, the hero, the footer, the pricing
 * cards and the form's own submit button all say the same words. What each costs is said beside the button, not in it.
 */
export const CTA = {
  /** The header's one button: the sign-up screen, where the person picks Professional or Hiring team. */
  start: { label: "Get started", href: "/signup" },
  page: { label: "Create your page", href: "/signup" },
  hire: { label: "Start hiring", href: "/signup?as=recruiter" },
  hireDemo: { label: "Try the hiring demo", href: "/login#explore" },
} as const;

/** The approved header (canvas: Home · light): by audience, then pricing and who we are. */
export const NAV = [
  { href: "/product", label: "For professionals" },
  { href: "/hiring", label: "For hiring teams" },
  { href: "/featured", label: "Featured" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
] as const;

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
  /** The anchor on the use-cases page, so a link can open straight at this group. */
  slug: string;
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
    slug: "engineers",
    who: "Engineers and builders",
    photo: "/stock/people/road.jpg",
    alt: "A paving crew and engineers on a road site",
    title: "One link on every bid",
    text: "Show the buildings, roads and sites you have delivered, then send a single link instead of a heavy PDF.",
    puts: ["Projects with role, location and status", "Registrations and certificates", "A CV clients can download"],
  },
  {
    slug: "freelancers",
    who: "Freelancers and consultants",
    photo: "/stock/people/freelancer.jpg",
    alt: "A freelancer working on a laptop by a window",
    title: "Let clients check you out before they call",
    text: "Past work and a clear way to get in touch, so the first conversation starts further along.",
    puts: ["Client work and outcomes", "A WhatsApp button and enquiry form", "Your CV, ready to download"],
  },
  {
    slug: "health-workers",
    who: "Nurses, teachers and health workers",
    photo: "/stock/people/health.jpg",
    alt: "A health worker in a white coat holding a phone, stethoscope around the neck",
    title: "Credentials in one place",
    text: "Certificates, training and research are easy to lose in folders. Put them in front of employers in one scroll.",
    puts: ["Certifications with scans", "Experience and education", "Referees, shown only if you choose"],
  },
  {
    slug: "designers",
    who: "Architects, designers and makers",
    photo: "/stock/people/architect.jpg",
    alt: "An architect examining a wooden building model on a desk",
    title: "Start the pitch with the portfolio",
    text: "Pick the three projects worth talking through and let the rest sit one tap away.",
    puts: ["Photo-led project pages", "A picture pulled from any project's website", "Light and dark themes"],
  },
  {
    slug: "students",
    who: "Students and job seekers",
    photo: "/stock/people/student.jpg",
    alt: "A student smiling at her laptop on a bench",
    title: "A proper page before the first job",
    text: "Coursework, volunteering and early projects count. Show them properly and keep it current as you grow.",
    puts: ["Projects and volunteering", "Education and certificates", "One link for every application"],
  },
  {
    slug: "researchers",
    who: "Researchers and academics",
    photo: "/stock/people/researcher.jpg",
    alt: "A scientist looking through a microscope in a lab",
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
    a: "In two places. When you tailor your CV, the job description and the parts of your page a CV is built from (your headline, summary, skills, experience, projects, certifications and education) are sent to an AI provider to write the result; your contact details, private details, referees and photos are never sent. When you start from your CV, its text is sent with your email, phone number and links taken out first, so the AI can sort it into boxes you review; a CV that is only a picture is read whole. The file is not kept, and your page only changes when you choose.",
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
    a: "No. Add a website link and we read its picture, title and description. Otherwise upload a photo, or the project shows an empty frame until you do.",
  },
] as const;

export const FOOTER_COLUMNS = [
  {
    title: "For professionals",
    links: [
      { label: "What you get", href: "/product" },
      { label: "Tailor your CV", href: "/product#how-it-works" },
      { label: "Pro passes", href: "/pricing" },
      { label: "Featured pages", href: "/featured" },
      { label: CTA.page.label, href: CTA.page.href },
    ],
  },
  {
    title: "For hiring teams",
    links: [
      { label: "How sourcing works", href: "/hiring" },
      { label: "Recruiter plan", href: "/pricing#hiring" },
      { label: CTA.hire.label, href: CTA.hire.href },
      { label: CTA.hireDemo.label, href: CTA.hireDemo.href },
    ],
  },
  {
    title: "Made for everyone",
    links: USE_CASES.map((u) => ({ label: u.who, href: `/use-cases#${u.slug}` })),
  },
  {
    title: "Help and account",
    links: [
      { label: "About Dosinex", href: "/about" },
      { label: "Use cases", href: "/use-cases" },
      { label: "Questions", href: "/product#questions" },
      { label: "Sign in", href: "/login" },
      { label: "Reset password", href: "/forgot-password" },
      { label: "Demo accounts", href: "/login#explore" },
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
  return [...new Set(USE_CASES.map((u) => u.photo))];
}
