# Papertrail — PDF Document Chat

A small, resume-ready document Q&A app built with Next.js, LangChain.js, Groq, Gemini embeddings, and PostgreSQL/pgvector. PDF text stays in your configured database; model requests send retrieved passages to Groq and Google.

## Requirements

- Node.js 20+
- A PostgreSQL database with the `vector` extension (Neon and Supabase both support pgvector)
- API keys for [Groq](https://console.groq.com/keys) and [Google AI Studio](https://aistudio.google.com/app/apikey)

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Set `DATABASE_URL`, `GROQ_API_KEY`, and `GOOGLE_API_KEY`.
3. Install and start the app:

   ```bash
   npm install
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000), upload a text-based PDF, and ask a question.

The app initializes the `document_chunks` table when it first connects. The database role must be allowed to create tables and extensions. Enable pgvector once in the database SQL editor if it is not already enabled:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### Neon

Create a free Neon project and database, then copy its pooled or direct connection string into `DATABASE_URL`. Keep `sslmode=require` in the URL. In the Neon SQL editor, run the extension command above if needed.

### Supabase

Create a free Supabase project and copy a PostgreSQL connection string from **Project Settings → Database**. Use the pooler connection string for serverless deployments when appropriate. Enable the `vector` extension in **Database → Extensions** or run the SQL command above.

## Vercel free deployment

1. Push the project to a Git provider and import it into Vercel.
2. Add `DATABASE_URL`, `GROQ_API_KEY`, and `GOOGLE_API_KEY` under **Project Settings → Environment Variables**.
3. Optionally add `LANGSMITH_TRACING`, `LANGSMITH_ENDPOINT`, `LANGSMITH_API_KEY`, and `LANGSMITH_PROJECT` to enable LangSmith tracing. LangChain reads these directly from the environment.
4. Deploy with the default Next.js build settings.

The API routes use the Node.js runtime because PDF parsing and `pg` are not Edge-compatible. Keep API keys server-side; do not prefix them with `NEXT_PUBLIC_`.

## Notes

- The model is `openai/gpt-oss-20b` through Groq; embeddings use `gemini-embedding-2`.
- Each uploaded PDF is indexed in the shared `document_chunks` table, with source filename and page metadata. This starter has no user accounts or per-user data isolation, so deploy it only for a trusted, single-user workspace unless you add authentication and access controls.
- The default upload experience supports text-based PDFs. Scanned/image-only documents need OCR before ingestion.
# papertrail
