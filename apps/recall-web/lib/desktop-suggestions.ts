/* Suggestions come from terms found in the chosen CV and related roles in past calls. */
const groups = [
  {
    words: ["software", "backend", "back-end", "frontend", "front-end", "developer", "programming"],
    fields: ["Software Engineering", "Backend Development", "Frontend Development"],
    roles: ["Software Engineer", "Backend Engineer", "Frontend Engineer", "Full Stack Engineer"],
    topics: ["System design", "Debugging", "Code review"],
  },
  {
    words: ["data analyst", "data science", "data scientist", "analytics", "machine learning", "statistics"],
    fields: ["Data Analytics", "Data Science"],
    roles: ["Data Analyst", "Data Scientist", "Machine Learning Engineer"],
    topics: ["Data analysis", "Model evaluation", "Communicating findings"],
  },
  {
    words: ["user experience", "ux", "ui designer", "product designer", "figma"],
    fields: ["UX Design", "Product Design"],
    roles: ["Product Designer", "UX Designer", "UX Researcher"],
    topics: ["User research", "Design decisions", "Usability testing"],
  },
  {
    words: ["product manager", "product management", "product owner", "roadmap"],
    fields: ["Product Management"],
    roles: ["Product Manager", "Product Owner"],
    topics: ["Prioritization", "Product strategy", "Stakeholder management"],
  },
  {
    words: ["finance", "accountant", "accounting", "financial", "audit"],
    fields: ["Finance", "Accounting"],
    roles: ["Financial Analyst", "Accountant", "Auditor"],
    topics: ["Financial reporting", "Risk management"],
  },
  {
    words: ["marketing", "campaign", "seo", "brand"],
    fields: ["Marketing", "Growth Marketing"],
    roles: ["Marketing Manager", "Growth Marketer", "Content Strategist"],
    topics: ["Campaign planning", "Measuring results"],
  },
  {
    words: ["sales", "account executive", "business development"],
    fields: ["Sales", "Business Development"],
    roles: ["Account Executive", "Sales Manager", "Business Development Manager"],
    topics: ["Sales strategy", "Client relationships"],
  },
  {
    words: ["operations", "logistics", "supply chain", "project manager"],
    fields: ["Operations", "Project Management"],
    roles: ["Operations Manager", "Project Manager", "Business Analyst"],
    topics: ["Delivery planning", "Managing risk"],
  },
  {
    words: ["cloud", "devops", "infrastructure", "site reliability"],
    fields: ["Cloud Engineering", "DevOps"],
    roles: ["DevOps Engineer", "Cloud Engineer", "Site Reliability Engineer"],
    topics: ["Incident response", "Infrastructure", "Reliability"],
  },
];
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const has = (text: string, word: string) => (" " + text + " ").includes(" " + norm(word) + " ");
export function relatedSuggestions(cv: string, fields: string[], past: string[]) {
  const text = norm(cv || past.join(" "));
  const special: [RegExp, RegExp][] = [
    [/\bbackend|back end\b/, /\bbackend|back end\b/],
    [/\bfrontend|front end\b/, /\bfrontend|front end\b/],
    [/\bfull stack\b/, /\bfull stack\b/],
    [/\bmachine learning\b/, /\bmachine learning\b/],
    [/\bdevops\b/, /\bdevops\b/],
    [/\bcloud\b/, /\bcloud\b/],
    [/\bsite reliability\b/, /\bsite reliability|sre\b/],
  ];
  const supported = (s: string) => special.every(([name, evidence]) => !name.test(norm(s)) || evidence.test(text));
  const matches = groups.filter((g) => g.words.some((w) => has(text, w)));
  const suitable = (s: string) => {
    const n = norm(s);
    return (
      !!n &&
      supported(s) &&
      (has(text, n) || matches.some((g) => [...g.words, ...g.fields, ...g.roles].some((w) => has(n, w))))
    );
  };
  const unique = (all: string[]) => [...new Set(all.filter(Boolean))].slice(0, 12);
  return {
    fields: unique([...fields.filter(suitable), ...matches.flatMap((g) => g.fields).filter(supported)]),
    roles: unique([...past.filter(suitable), ...matches.flatMap((g) => g.roles).filter(supported)]),
    topics: unique(matches.flatMap((g) => g.topics)),
  };
}
