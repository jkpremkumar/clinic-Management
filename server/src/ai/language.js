// Answers in the doctor's language. The books are English, so searching is always done in English;
// only the reply is written in Tamil, Hindi, etc.
//   "tamil given", "in tamil", "tamil la sollu", "தமிழ்"   -> translate the previous answer
//   "drosera use in tamil"                                   -> answer this question in Tamil
//   a question typed in Tamil letters                        -> searched in English, answered in Tamil
const LANGS = {
  Tamil: /\b(tamil|thamizh|tamizh|thamil)\b|தமிழ்/i,
  Hindi: /\b(hindi)\b|हिंदी|हिन्दी/i,
  Telugu: /\b(telugu)\b|తెలుగు/i,
  Malayalam: /\b(malayalam)\b|മലയാളം/i,
  Kannada: /\b(kannada)\b|ಕನ್ನಡ/i,
  English: /\b(english)\b/i,
};
// Words that only ask for the language ("give it in Tamil please"), not part of a real question.
const FILLER = /\b(in|into|to|la|le|il|mein|me|my|please|pls|plz|give|given|giving|translate|translation|convert|change|explain|tell|say|said|reply|answer|write|language|lang|version|sollu|solla|sollunga|sol|kodu|kudu|podu|venum|vendum|this|that|it|above|same|again|now|and|also|can|you|the|a|madi|maadi|cheppu|batao|bolo|karo)\b/gi;

/** { language, rest }: the language asked for (or null) and the question left once it is removed. */
export function parseLanguage(message) {
  const language = Object.keys(LANGS).find((l) => LANGS[l].test(message)) ?? null;
  if (!language) return { language: null, rest: message };
  const rest = message.replace(LANGS[language], ' ').replace(FILLER, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  return { language, rest };
}

/** Text written in a non-Latin script (Tamil, Hindi...) needs translating to English before searching. */
export const notLatin = (s) => /[\u0900-\u0DFF]/.test(s);

export const translatePrompt = (language, text) => [
  { role: 'system', content: `Translate the doctor's reference answer into ${language}. Keep every medicine name in English, in bold (**Drosera**). Keep the same bullet points and meaning; add nothing, remove nothing. Use simple, everyday ${language} a doctor can read quickly. Output only the translation.` },
  { role: 'user', content: text },
];

export const toEnglishQueryPrompt = (question) => [
  { role: 'system', content: 'Translate the doctor\'s question into a short English search query for a medical reference book. Keep medicine names as they are. Output only the query.' },
  { role: 'user', content: question },
];
