/* A made-up person, made-up companies and made-up work. */

export const DEMO_HISTORY = `## 1. Roles
### Senior backend engineer
Organisation: Larkfield Pay
Dates: 2021 to 2026
I looked after payouts for 400 sellers and led a team of three.
Source: I told you

## 2. Projects
### One login for the seller app
Sellers had three logins and kept getting locked out. I designed one sign-in service and moved everyone across in small groups. Sign-in complaints fell by 60%.
Source: seen in our work

### Faster order search
Order search took nine seconds on busy days. I added two indexes and rewrote one query. It now takes under half a second.
Source: seen in our work

## 3. Skills and tools
### PostgreSQL
Used every day for eight years, mostly on ledgers and reports.
Source: I told you

### Node.js
The payout service and the sign-in service are both written in it.
Source: seen in our work

## 4. Decisions and problems
### The night payouts ran twice
The payout job restarted and some sellers were paid twice. I stopped the queue first, so nothing else could go out. I found that a payout had no key of its own, and added one. It has not happened again. I learned to test restarts on purpose.
Source: I told you

### Said no to a Friday launch
The team wanted to launch refunds on a Friday, but nobody had tested part refunds. I asked for three more days and wrote the missing tests with a colleague. We found two mistakes and launched on Wednesday. Since then we never launch money features before a weekend.
Source: I told you

### Helped a junior engineer find their feet
A new teammate was stuck and afraid to ask. I set up half an hour together every morning. In six weeks they shipped their first feature alone. I learned to ask how people like to be helped.
Source: I told you

## 5. Working style and goals
### Calm on call
I write down what I know before I change anything.
Source: I told you

### Football on Sundays
Plays every week.
Source: seen in our work
`;

export const DEMO_PASTE_LATER = `## 1. Roles
### Senior backend engineer
Organisation: Larkfield Pay
Dates: 2020 to 2026
Payments and sign-in.
Source: you are inferring

## 3. Skills and tools
### Kubernetes
Seems to have used it for deployments.
Source: you are inferring

### Writing clear incident notes
Wrote the notes after each outage at Larkfield Pay.
Source: seen in our work

## 4. Decisions and problems
### Chose a simple queue over a new tool
The team was thinking about a big new messaging tool. I showed that the database could do the job for our size. We saved about two months of work.
Source: I told you
`;

export const DEMO_JOBS = [
  {
    jobTitle: "Backend engineer",
    company: "Mintwell",
    jobText: "You will look after our order and refund services.",
    count: 3,
    focus: "stories",
  },
  {
    jobTitle: "Platform engineer",
    company: "Tidehouse",
    jobText: "You will keep our platform fast. We use Node.js and PostgreSQL.",
    count: 8,
    focus: "mixed",
  },
  {
    jobTitle: "Senior engineer",
    company: "Quillstone",
    jobText: "You will lead a small team, improve how we release software, and mentor newer engineers.",
    count: 8,
    focus: "mixed",
  },
  {
    jobTitle: "Backend engineer",
    company: "Harbour Pay",
    jobText:
      "You will build payment services with Node.js, PostgreSQL and Kafka, share on-call, and explain problems clearly.",
    count: 3,
    focus: "stories",
  },
  {
    jobTitle: "Backend engineer",
    company: "Fernbank",
    jobText: "Our platform runs on PostgreSQL and Redis. We care about reliability.",
    count: 8,
    focus: "mixed",
  },
];

/** `about` is the title of the item the answer belongs to, so an answer always sits under its own question. */
export const DEMO_ANSWERS: { about: string; tries: string[]; save?: boolean }[][] = [
  [
    {
      about: "The night payouts ran twice",
      tries: [
        "We had a problem with payouts one night and some sellers got paid twice. It was a hard night for the team.",
      ],
    },
  ],
  [
    {
      about: "Faster order search",
      tries: ["Order search was slow on busy days, about nine seconds. I added two indexes and rewrote one query."],
    },
  ],
  [
    {
      about: "Helped a junior engineer find their feet",
      tries: [
        "A new teammate was stuck and afraid to ask. I set up half an hour together every morning. In six weeks they shipped their first feature alone. I learned to ask how people like to be helped.",
      ],
      save: true,
    },
    {
      about: "Faster order search",
      tries: ["Order search was slow, about nine seconds on busy days. We improved it and now it is fast."],
    },
  ],
  [
    {
      about: "The night payouts ran twice",
      tries: [
        "We had a problem with payouts one night and some sellers got paid twice. The team looked at it and it was fixed.",
        "One night our payout job restarted and some sellers were paid twice. I stopped the queue first, so nothing else could go out. Then I found that a payout had no key of its own, and I added one. It has not happened again, and I learned to test restarts on purpose.",
      ],
      save: true,
    },
    {
      about: "Said no to a Friday launch",
      tries: [
        "The team wanted to launch refunds on a Friday and nobody had tested part refunds. I asked for three more days and I wrote the missing tests. We found two mistakes and launched on Wednesday.",
      ],
      save: true,
    },
  ],
  [
    {
      about: "One login for the seller app",
      tries: ["Sellers had three logins and kept getting locked out. I designed one sign-in service."],
    },
  ],
];
