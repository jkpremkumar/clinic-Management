const required = ['DATABASE_URL'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL,
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  openaiApiKey: process.env.OPENAI_API_KEY || null,
  chatModel: process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini',
  embeddingModel: process.env.OPENAI_EMBEDDING_MODEL ?? 'text-embedding-3-small',
  geminiApiKey: process.env.GEMINI_API_KEY || null,
  geminiChatModel: process.env.GEMINI_CHAT_MODEL ?? 'gemini-3.5-flash-lite',
  geminiFallbackModel: process.env.GEMINI_FALLBACK_MODEL ?? 'gemini-3.1-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001',
  aiMinScore: Number(process.env.AI_MIN_SCORE ?? 0.25),
  // Gemini's similarity scores run higher: on-topic passages ~0.58+, unrelated text ~0.48 or less
  geminiMinScore: Number(process.env.GEMINI_MIN_SCORE ?? 0.53),
  isProduction: process.env.NODE_ENV === 'production',
  // Google sign-in for free demo accounts, through Clerk (server-side secret; never sent to the browser)
  clerkSecretKey: process.env.CLERK_SECRET_KEY || null,
  // Shown in every "buy Clinq" message
  supportEmail: process.env.SUPPORT_EMAIL || 'support@clinq.com',
  // Where "Buy Clinq" requests are emailed, and the SMTP account that sends them
  salesEmail: process.env.SALES_EMAIL || '',
  smtp: { host: process.env.SMTP_HOST || '', port: Number(process.env.SMTP_PORT || 465), user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '' },
  // What a free demo account may do
  demo: {
    days: Number(process.env.DEMO_DAYS ?? 7),
    maxPatients: Number(process.env.DEMO_MAX_PATIENTS ?? 5),
    maxBooks: Number(process.env.DEMO_MAX_BOOKS ?? 2),
    maxAiQuestions: Number(process.env.DEMO_MAX_AI_QUESTIONS ?? 5),
  },
};
