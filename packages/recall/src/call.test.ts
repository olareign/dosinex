import { expect, it } from "vitest";
import { mayBeQuestion } from "./call.js";

it("notices questions, with or without a question mark", () => {
  for (const q of [
    "Tell me about a time something broke",
    "So, walk me through your last project.",
    "And you kept the old one running the whole time?",
    "Thanks. That was clear. How would you test it",
    "I'd love to hear about your team",
    "Have you ever managed a budget",
    "Thanks for joining us today tell me about a time something went wrong at work and what you did about it",
    "we moved to a new system last year and how would you have planned that",
    "great so before we finish what are your salary expectations",
  ])
    expect(mayBeQuestion(q), q).toBe(true);
});
it("leaves small talk, statements and scraps alone", () => {
  for (const s of [
    "Hi, how are you doing today?",
    "Can you hear me okay now?",
    "We are a team of twelve people in Leeds.",
    "Right?",
    "I built the first version myself.",
    "They told me about the new office last week.",
    "I will tell you about the team in a minute.",
    "You have what we are looking for in this role.",
    "",
  ])
    expect(mayBeQuestion(s), s).toBe(false);
});
