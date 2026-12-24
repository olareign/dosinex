/** What a person copies into the AI app they already use. The sorter knows these headings and "Source:" lines. */
export const CAREER_PROMPT = `I am preparing for job interviews and want a summary of my working life to give to an interview coach.
Use only what you remember about me or can find in our past chats. Do not guess, and do not improve anything.

Put the whole summary inside one code block, so I get a single box with a Copy button.
Do not use a canvas, a table, a file or a normal chat message for it, and write no other code blocks.

Inside the box, write it in Markdown. Use these five headings exactly, and start every item with "### " and a short title:

## 1. Roles
Job, organisation, dates, what I was responsible for
## 2. Projects
The problem, what I did myself, tools used, the result, any numbers
## 3. Skills and tools
With one example of where I used each
## 4. Decisions and problems
Hard choices, failures, disagreements, and what I learned
## 5. Working style and goals
How I like to work, roles I want next

End every item with one line: "Source: I told you", "Source: seen in our work" or "Source: you are inferring".
If you do not know something, write "Not known".
Leave out health, religion, politics, family, money, passwords, keys, other people's personal details,
and anything confidential to an employer or client.

Before the box, write only: "Press Copy on this box, then paste it into Recall." After the box, write nothing.`;
