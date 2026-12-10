# Chatbot API

This is the Express/TypeScript adaptation of the LearnHub chatbot backend at `Mritunjay-Mk/E-Learning-LMS` (source commit `c7da065bb477852ecd2ecbf30adf0d751b392280`). It preserves the authenticated LearnHub AI tutor behavior while using EventCraft's `requireAuth`, Zod validation, API response shape, and server configuration.

Configure `NVIDIA_API_KEY` in `server/.env`. The key is read only by the server and must never use a `VITE_` prefix.
