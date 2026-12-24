// Everyday messages ("hi", "thanks", "who are you", "bye") get a friendly reply straight away,
// without searching the books. Only a message that is NOTHING but small talk matches:
// "hi, is drosera used for cough?" still goes to the books.
const clean = (s) => s.toLowerCase().replace(/[^a-z\s']/g, ' ').replace(/\s+/g, ' ').trim();
const TAIL = "( (doctor|doc|sir|madam|there|assistant|ai|bot|clinq|team|all))?";
const ASK = 'How can I help you today? Ask me anything from your reference books, for example "cough at night" or "is Cina used for fever?"';

const RULES = [
  { re: new RegExp(`^good (morning|afternoon|evening)${TAIL}$`), reply: (m) => `Good ${m[1]}, Doctor! ${ASK}` },
  // vanakam, vanakkam, vannakkam, vanakkum...
  { re: new RegExp(`^va+n+a+k+[au]+m+${TAIL}$`), reply: () => `Vanakkam, Doctor! ${ASK}` },
  { re: new RegExp(`^(h+i+|hey+|hello+|helo|hai|hiya|yo|greetings|namaste|namasthe|namaskar|namaskara|namaskaram|salaam|salam)${TAIL}$`),
    reply: () => `Hello Doctor! ${ASK}` },
  { re: /^(how are you|how r u|how are u|how is it going|how's it going|how do you do)( doing| today)?$/,
    reply: () => "I'm doing well, thank you! How can I help you with your reference books today?" },
  { re: /^(who are you|what are you|what is your name|your name|what can you do|what do you do|what is this|help|how (do i|to|can i) use (this|you|it)|introduce yourself)$/,
    reply: () => "I'm the Clinq AI Assistant. I answer questions from the reference books you uploaded: symptoms, medicines, and what the books say about them. Just type a question, for example \"which medicines does the book describe for headache?\"\n\nI don't diagnose or prescribe; the decision always stays with you." },
  { re: /^(thanks?|thank you|thank u|thanku|thankyou|thx|ty|tq|tnx|nandri|nanri)( (so|very) much| a lot| doctor| doc)?$/,
    reply: () => "You're welcome, Doctor! Ask me anything else whenever you need." },
  { re: /^(ok|okay|okk+|k|fine|great|nice|good|super|cool|got it|understood|alright|all right|perfect|wow|awesome)( thanks?| thank you)?$/,
    reply: () => 'Great! Ask me anything else from your reference books whenever you need.' },
  { re: /^(bye+|good ?bye|see you|see you later|good night|tata|take care)( doctor| doc)?$/,
    reply: () => 'Goodbye, Doctor! Have a good day.' },
];

// The same greetings typed in Tamil letters.
const TAMIL = [
  { re: /^\s*வணக்கம்\s*(டாக்டர்)?\s*[!.]*\s*$/, reply: 'வணக்கம் டாக்டர்! இன்று நான் எப்படி உதவ முடியும்? உங்கள் புத்தகங்களிலிருந்து எதையும் கேளுங்கள்.' },
  { re: /^\s*நன்றி\s*[!.]*\s*$/, reply: 'மகிழ்ச்சி டாக்டர்! வேறு ஏதாவது தேவைப்பட்டால் கேளுங்கள்.' },
];

/** The reply for a small-talk message, or null when it is a real question. */
export function smallTalk(message) {
  const tamil = TAMIL.find(({ re }) => re.test(message));
  if (tamil) return tamil.reply;
  const text = clean(message);
  if (!text || text.split(' ').length > 6) return null;
  for (const { re, reply } of RULES) {
    const m = text.match(re);
    if (m) return reply(m);
  }
  return null;
}
