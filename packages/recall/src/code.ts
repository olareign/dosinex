import { z } from "zod";

/* The languages a code answer can be turned into, and the sample exercise in each of them. */

export const CODE_LANGUAGES = [
  "JavaScript",
  "Python",
  "Java",
  "TypeScript",
  "C++",
  "C#",
  "Go",
  "PHP",
  "Ruby",
  "Swift",
  "Kotlin",
  "Rust",
] as const;
export const CodeLanguage = z.enum(CODE_LANGUAGES, "Choose one of the languages shown");
export type CodeLanguage = z.infer<typeof CodeLanguage>;

export type CodeText = { language: string; text: string };
/** `others`: the same answer in the languages it was already turned into. */
export type CodeAnswer = CodeText & { others?: CodeText[] };

const ALSO: Record<string, CodeLanguage> = {
  js: "JavaScript",
  node: "JavaScript",
  nodejs: "JavaScript",
  ts: "TypeScript",
  py: "Python",
  cpp: "C++",
  csharp: "C#",
  golang: "Go",
};
/** What a query, a command or a settings file is written in. There is nothing to turn those into. */
const NOT_TURNED: Record<string, string> = {
  sql: "SQL",
  postgresql: "SQL",
  bash: "Shell",
  sh: "Shell",
  shell: "Shell",
  yaml: "YAML",
  yml: "YAML",
  json: "JSON",
  dockerfile: "Dockerfile",
  nginx: "Nginx",
  redis: "Redis",
  html: "HTML",
  css: "CSS",
};
/** One name for each language, whatever it was called: "python3" and "Py" are both Python. */
export function languageName(said: string): string {
  const plain = said
    .trim()
    .toLowerCase()
    .replace(/\s*\(.*\)$/, "")
    .replace(/[\s.]*(?:es)?\d[\d.]*$/, "");
  const known = CODE_LANGUAGES.find((l) => l.toLowerCase() === plain) ?? ALSO[plain.replace(/[\s.]/g, "")];
  return known ?? NOT_TURNED[plain] ?? said.trim().slice(0, 40);
}

/** Every version of an answer, the one on show first. */
export const versions = ({ language, text, others = [] }: CodeAnswer): CodeText[] => [{ language, text }, ...others];
/** The answer with this version on show. Null: it is not written in that language yet. */
export function showIn(code: CodeAnswer, language: string): CodeAnswer | null {
  const all = versions(code);
  const found = all.find((v) => v.language === language);
  return found ? { ...found, others: all.filter((v) => v !== found) } : null;
}

const USUAL: readonly string[] = CODE_LANGUAGES.slice(0, 3);
/** What to offer beside an answer, always in the same order. The rest sit behind "More". */
export function languagesFor(code: CodeAnswer): { near: string[]; more: string[] } {
  const written = versions(code).map((v) => v.language);
  if (Object.values(NOT_TURNED).includes(code.language)) return { near: written, more: [] };
  const all = [...written.filter((l) => !CODE_LANGUAGES.some((k) => k === l)), ...CODE_LANGUAGES];
  const near = all.filter((l) => written.includes(l) || USUAL.includes(l));
  return { near, more: all.filter((l) => !near.includes(l)) };
}

/** The sample exercise, "Find the first letter that appears only once". */
export const SAMPLE_CODE: Record<CodeLanguage, string> = {
  JavaScript: `function firstUnique(text) {
  const seen = new Map();
  for (const c of text) seen.set(c, (seen.get(c) ?? 0) + 1);
  for (const c of text) if (seen.get(c) === 1) return c;
  return null;
}`,
  Python: `from collections import Counter

def first_unique(text):
    seen = Counter(text)
    for c in text:
        if seen[c] == 1:
            return c
    return None`,
  Java: `static Character firstUnique(String text) {
  Map<Character, Integer> seen = new HashMap<>();
  for (char c : text.toCharArray()) seen.merge(c, 1, Integer::sum);
  for (char c : text.toCharArray()) if (seen.get(c) == 1) return c;
  return null;
}`,
  TypeScript: `function firstUnique(text: string): string | null {
  const seen = new Map<string, number>();
  for (const c of text) seen.set(c, (seen.get(c) ?? 0) + 1);
  for (const c of text) if (seen.get(c) === 1) return c;
  return null;
}`,
  "C++": `std::optional<char> firstUnique(const std::string& text) {
  std::unordered_map<char, int> seen;
  for (char c : text) ++seen[c];
  for (char c : text) if (seen[c] == 1) return c;
  return std::nullopt;
}`,
  "C#": `static char? FirstUnique(string text) {
  var seen = new Dictionary<char, int>();
  foreach (var c in text) seen[c] = seen.GetValueOrDefault(c) + 1;
  foreach (var c in text) if (seen[c] == 1) return c;
  return null;
}`,
  Go: `func firstUnique(text string) (rune, bool) {
	seen := map[rune]int{}
	for _, c := range text {
		seen[c]++
	}
	for _, c := range text {
		if seen[c] == 1 {
			return c, true
		}
	}
	return 0, false
}`,
  PHP: `function firstUnique(string $text): ?string {
  $seen = array_count_values(str_split($text));
  foreach (str_split($text) as $c) {
    if ($seen[$c] === 1) return $c;
  }
  return null;
}`,
  Ruby: `def first_unique(text)
  seen = text.chars.tally
  text.chars.find { |c| seen[c] == 1 }
end`,
  Swift: `func firstUnique(_ text: String) -> Character? {
  var seen: [Character: Int] = [:]
  for c in text { seen[c, default: 0] += 1 }
  return text.first { seen[$0] == 1 }
}`,
  Kotlin: `fun firstUnique(text: String): Char? {
  val seen = text.groupingBy { it }.eachCount()
  return text.firstOrNull { seen[it] == 1 }
}`,
  Rust: `fn first_unique(text: &str) -> Option<char> {
    let mut seen = std::collections::HashMap::new();
    for c in text.chars() {
        *seen.entry(c).or_insert(0) += 1;
    }
    text.chars().find(|c| seen[c] == 1)
}`,
};
