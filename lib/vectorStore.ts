import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { PGVectorStore } from "@langchain/pgvector";
import pg from "pg";

const globalForVectorStore = globalThis as typeof globalThis & {
  vectorStorePromise?: Promise<PGVectorStore>;
  pgPool?: pg.Pool;
};

function getPgPool(connectionString: string): pg.Pool {
  if (!globalForVectorStore.pgPool) {
    const needsSsl =
      connectionString.includes("supabase.co") ||
      connectionString.includes("pooler.supabase.com") ||
      connectionString.includes("neon.tech") ||
      connectionString.includes("sslmode=require");

 const pool = new pg.Pool({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  max: 3,
  idleTimeoutMillis: 20_000,
  connectionTimeoutMillis: 30_000, 
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
});
    pool.on("error", (err) => {
      console.error("PG pool error, resetting vectorStore cache:", err);
      globalForVectorStore.vectorStorePromise = undefined;
    });

    globalForVectorStore.pgPool = pool;
  }

  return globalForVectorStore.pgPool;
}

export function getVectorStore(): Promise<PGVectorStore> {
  if (!globalForVectorStore.vectorStorePromise) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }

    const embeddings = new GoogleGenerativeAIEmbeddings({
      apiKey: process.env.GOOGLE_API_KEY,
      model: "gemini-embedding-2",
    });

    const pool = getPgPool(connectionString);

    globalForVectorStore.vectorStorePromise = PGVectorStore.initialize(
      embeddings,
      {
        pool,
        tableName: "document_chunks",
        columns: {
          idColumnName: "id",
          vectorColumnName: "embedding",
          contentColumnName: "content",
          metadataColumnName: "metadata",
        },
        distanceStrategy: "cosine",
      },
    ).catch((error: unknown) => {
  globalForVectorStore.vectorStorePromise = undefined;
  globalForVectorStore.pgPool?.end().catch(() => {});
  globalForVectorStore.pgPool = undefined;
  throw error;
});
  }

  return globalForVectorStore.vectorStorePromise;
}
