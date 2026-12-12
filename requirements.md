# Historical brief · pre-retail kiosk

This document records the earlier scope for comparison. See [README](README.md) for the current release and [verification](VERIFICATION.md) for the evaluation.

The current architecture is Next.js App Router, React, TypeScript, Tailwind, PostgreSQL and pg, with DeepSeek for language understanding and conversation. See README.md for setup, security and verification.

Extend the existing 11-table schema to 14 tables with clients, borrowings and sales, preserving existing relationships, constraints, role permissions, sample data, client checkout, receipt, and staff interfaces. Students need no login and can retrieve only public catalog information. Librarians and admins retain their existing authenticated permissions; the model cannot grant access.

Use the existing .env.local secret DeepSeek_API on the server, the official https://api.deepseek.com API, and configurable DEEPSEEK_MODEL (default deepseek-flash). Never expose or commit credentials.

The assistant uses validated predefined catalog functions with parameterized SQL, bounded tool calls and history, session isolation, reset, timeouts, input limits and public request limits. No unrestricted SQL, separate backend, ORM, AI framework, local model, vector store or language classifier. Search supports catalog typo tolerance through pg_trgm. Recommendations, authors, publishers, availability and shelf locations must come from PostgreSQL. Missing or ambiguous information requires an honest answer or clarification.

The homepage is a stationary 360-degree reading room with wooden shelves, upright front-facing catalog covers, and mouse/touch/keyboard rotation. Display each available catalog title once and leave unused slots empty. Keep the DeepSeek assistant in an accessible floating panel, preserving book cards, loading state, selection, ordered follow-ups, and conversation reset. Keep Staff Login in the upper-right corner. Preserve the existing purchasing, borrowing and private receipt flows. Provide a usable catalog fallback without WebGL. Test real tools and actual database facts, direct API security and representative live DeepSeek conversations; keep mocked error tests clearly separate. Run lint, typecheck, production build and relevant unit, integration, seed and browser checks. Preserve all library records during verification.
