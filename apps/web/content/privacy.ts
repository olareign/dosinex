/*
 * The privacy policy, written against what the app actually does (see lib/ for the code each statement describes).
 * Keep it in step with the product: a new service provider, a new kind of data, or a new retention period means
 * an edit here and a new `PRIVACY_UPDATED` date (privacy-date.ts).
 */

export { PRIVACY_UPDATED } from "./privacy-date";

type Block = { p: string } | { ul: readonly string[] };
export type PrivacySection = { id: string; title: string; blocks: readonly Block[] };

export const PRIVACY: readonly PrivacySection[] = [
  {
    id: "who",
    title: "Who we are and what this covers",
    blocks: [
      {
        p: "Dosinex lets people publish a page with their projects, credentials, CV and contact details. This policy explains what personal data we handle when you use dosinex, whether you own a page, visit someone's page, or just browse this website.",
      },
      {
        p: "We are the controller of the account data described below. For what an owner puts on their own page, the owner decides what is shown; we host it on their behalf.",
      },
      {
        p: "We follow the Nigeria Data Protection Act 2023 and, for people in the UK and the European Economic Area, the principles of the UK and EU GDPR.",
      },
    ],
  },
  {
    id: "agreement",
    title: "Agreeing to this policy and our terms",
    blocks: [
      {
        p: "When you create an account you confirm that you have read this policy and agree to our Terms of service. If you do not agree, please do not create an account. You can still visit published pages and read this website without one.",
      },
    ],
  },
  {
    id: "collect",
    title: "What we collect",
    blocks: [
      { p: "If you create a page (an account), we keep:" },
      {
        ul: [
          "Your name, email address, page address and a password. The password is stored only as a salted scrypt hash, never in readable form.",
          "What you add to your page: headline, summary, location, photo, WhatsApp number, public email, projects (with pictures and website links), experience, education, certifications and their scans, testimonials and referees.",
          "Private details you choose to enter, such as date of birth, place of birth, state of origin, marital status and nationality. They are hidden from your public page and from your CV unless you tick “Show on page” for that detail.",
          "Your settings, such as theme and whether your page appears on the Featured list, and your CV layout choice.",
          "The CV file you upload when you use “Start from your CV”. We read it once to suggest entries for you to check, and we do not keep the file itself.",
        ],
      },
      { p: "If you visit a published page or send an enquiry, we keep:" },
      {
        ul: [
          "Enquiry details you type into the contact form: your name, email, company (optional) and message. They are stored in the page owner's leads list and emailed to the owner.",
          "Anonymous counts: how many times a page and each project were opened per day, and how many times the Download CV button was pressed. These counts are not linked to you, and we do not store your IP address with them.",
        ],
      },
      { p: "If you use live calls on Dosinex Recall, we keep:" },
      {
        ul: [
          "The words that were said on the call, by you and by the other side, with the answers Recall gave and its remarks. They are kept under Past calls, for you alone, until you delete the call. Dosinex administrators cannot see them.",
          "Never the sound. It goes from your device to a speech service that turns it into words. A screenshot you take is read by an AI service, and we do not keep it.",
          "Before each question is answered, the last things said, your CV for that call and what you kept in your memory are sent to an AI service, only to write the answer. These services may hold what they received for a short time under their own rules.",
          "By starting a call you confirm that notes and AI help are allowed on it.",
        ],
      },
      { p: "If you say yes to Google Analytics, on Dosinex and on Dosinex Recall:" },
      {
        ul: [
          "Which pages you open and for how long, how far you scroll, the links you follow (a WhatsApp link holds the number it opens) and the files you download, what you type into a search box that puts it in the page address, that you used a form (not what you typed), and videos you play.",
          "Your device, browser, language, rough location (city or region) and the site you came from.",
          "That you signed up or paid, with the plan, the amount and the payment reference. Never your name, email or card.",
          "Nothing is sent from the admin area, timed tests or password-reset pages, and nothing at all if you say no.",
        ],
      },
      { p: "Technical data:" },
      {
        ul: [
          "Your IP address is used briefly to limit abuse, for example repeated sign-in attempts, password-reset requests, sign-ups and enquiries. It is kept only for the length of the limiting window (up to one hour).",
          "Our hosting provider keeps standard server logs (request time, address, errors) for security and troubleshooting.",
          "A short activity log of account events: signing up, signing in, publishing, receiving an enquiry, tailoring a CV, and changes a Dosinex administrator makes to an account. Each entry holds the event, the account and the time, never a password, a message or an IP address. It is used for security and support, is visible only to administrators, and is dropped after at most 90 days.",
        ],
      },
      {
        p: "Dosinex administrators can see and manage accounts and what is on pages, for example to remove content that breaks the rules or to act on a deletion request.",
      },
    ],
  },
  {
    id: "not",
    title: "What we do not do",
    blocks: [
      {
        ul: [
          "We do not sell personal data.",
          "We do not run advertising, we do not follow you across other websites, and Google Analytics is not loaded until you say yes.",
          "We do not use your content to train AI models.",
        ],
      },
    ],
  },
  {
    id: "use",
    title: "Why we use your data",
    blocks: [
      {
        ul: [
          "To provide the service you asked for: creating and publishing your page, sending your enquiries to you, producing your CV, and showing you your page views. Legal basis: performing our agreement with you.",
          "To keep the service secure and prevent abuse. Legal basis: our legitimate interest in running a safe service.",
          "To email you about your account, such as password resets and enquiries. Legal basis: performing our agreement with you.",
          "To learn which pages help people and where they get stuck, with Google Analytics. Legal basis: your consent, which you can take back at any time with Privacy choices at the bottom of our pages.",
          "To show your published page in search results and on the Featured list. Legal basis: your consent, which you give by publishing and can withdraw by unpublishing, leaving the Featured list in Settings, or contacting us.",
        ],
      },
    ],
  },
  {
    id: "public",
    title: "What is public",
    blocks: [
      {
        p: "Once you publish, your page is public and search engines can index it. Anyone with the link can see what you chose to show: your name, headline, summary, location, photo, projects, credentials, and the contact options you enabled.",
      },
      {
        p: "Pages that have not opted out also appear on the Featured list, with your name, headline, location, photo and a view count. You can leave the list at any time in Settings. Link previews (for example on WhatsApp or LinkedIn) show your photo, name and headline.",
      },
      {
        p: "Think before you add information you would not want strangers to see. Private details stay private unless you reveal them.",
      },
    ],
  },
  {
    id: "providers",
    title: "Who helps us run dosinex",
    blocks: [
      { p: "We use these service providers. They process data only to provide their service to us:" },
      {
        ul: [
          "Vercel: hosts the website and application.",
          "Neon: the Postgres database that stores accounts, pages, enquiries and the history of page views and CV downloads.",
          "Upstash: short-lived data only: password-reset links, live view counters, the list of page addresses, and the counters that limit abuse.",
          "Cloudinary: stores the pictures and documents you upload.",
          "Google Analytics: counts visits and what is used, only after you say yes. We have switched off its advertising features.",
          "Resend: sends our emails, such as password resets and enquiry alerts.",
          "Google (Gmail): sends some of those emails instead, on days when Resend has reached its limit.",
          "Groq (standard AI) and Anthropic (Claude, for accounts on a paid plan): only when you use Tailor to a job. One of them receives the job description you give us, and the parts of your page a CV is built from (your headline, summary, skills, experience, projects, certifications and education). We do not send your contact details, private details, references or photos.",
          "Groq and Anthropic, when you start your page from a CV: Groq receives the text of the CV you upload, with email addresses, phone numbers and links taken out first, and sorts it into the boxes you then review. If the CV is only a picture (a flattened design or a scan), Anthropic (Claude) reads the whole file, contact details included, because nothing can be taken out of a picture. Neither keeps the file for us, we do not store it, and nothing is added to your page until you check it and choose to add it.",
          "A website screenshot service (Microlink by default): when you add a project website link, we fetch that site's public title, description and picture, and may ask this service for a screenshot. It receives the link you entered.",
        ],
      },
      { p: "We may disclose data if the law requires it, or to protect people from harm or fraud." },
    ],
  },
  {
    id: "transfers",
    title: "Where data is kept",
    blocks: [
      {
        p: "Our providers run servers in several countries, including the United States and Europe, so your data may be processed outside Nigeria. Where that happens we rely on our providers' contractual and security commitments for the protection of personal data.",
      },
    ],
  },
  {
    id: "keep",
    title: "How long we keep data",
    blocks: [
      {
        ul: [
          "Account and page data: until you ask us to delete it, or your account is closed.",
          "Daily page-view counts: 90 days. Total project views and CV downloads: until the account is deleted.",
          "Enquiries: the most recent 500 per page, until deleted.",
          "Google Analytics: its cookies last up to two years, and Google keeps the details of a visit for two months. Totals that name nobody stay longer.",
          "Emails that could not go straight out: encrypted for up to three days until they are sent, then only the address and subject for 30 days.",
          "Password-reset links: one hour, or until used.",
          "Sign-in sessions: up to 30 days, or until you sign out or change your password.",
        ],
      },
    ],
  },
  {
    id: "cookies",
    title: "Cookies and similar storage",
    blocks: [
      {
        p: "Some storage is needed for the site to work. When you sign in, a secure session cookie keeps you signed in, and a security cookie protects against forged requests. Your browser's local storage keeps your light or dark theme choice, your answer about Google Analytics, that you closed the install prompt, and answers in a timed test that have not been sent yet. If you say yes, Google Analytics adds cookies whose names start with _ga, to tell one visit from another. If you say no, it is not loaded. A short notice asks on your first visit, and again if this policy changes. You can change your answer with Privacy choices at the bottom of our pages. We do not use advertising cookies.",
      },
    ],
  },
  {
    id: "rights",
    title: "Your rights",
    blocks: [
      { p: "You can ask us to:" },
      {
        ul: [
          "give you a copy of the personal data we hold about you;",
          "correct data that is wrong or incomplete (you can also edit most of it yourself in your dashboard);",
          "delete your data and close your account;",
          "restrict or object to how we use your data, or withdraw consent you gave;",
          "give you your data in a portable form.",
        ],
      },
      {
        p: "We will reply within 30 days. If you are unhappy with our answer you can complain to the Nigeria Data Protection Commission, or, if you live in the UK or EEA, to your local data protection authority.",
      },
    ],
  },
  {
    id: "security",
    title: "Keeping data safe",
    blocks: [
      {
        p: "Connections use HTTPS, passwords are hashed, access to a page's dashboard needs a signed-in session, and uploads are limited to your own folder. No system is perfectly secure, so please choose a strong password and tell us at once if you suspect misuse.",
      },
    ],
  },
  {
    id: "children",
    title: "Children",
    blocks: [
      {
        p: "Dosinex is not meant for people under 18, and we do not knowingly collect their data. If you believe a child has made a page, contact us and we will remove it.",
      },
    ],
  },
  {
    id: "changes",
    title: "Changes to this policy",
    blocks: [
      {
        p: "When we change this policy we will update the date at the top. If a change affects how we use your data in a significant way, we will tell account holders by email.",
      },
    ],
  },
];
