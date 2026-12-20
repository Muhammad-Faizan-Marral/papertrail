import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { Document } from "@langchain/core/documents";
import pdfParse from "pdf-parse";
import { NextRequest, NextResponse } from "next/server";
import { getVectorStore } from "@/lib/vectorStore";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { attachWorkspaceCookie, getOrCreateWorkspaceId } from "@/lib/workspace";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { workspaceId, isNew } = getOrCreateWorkspaceId(request);
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { status: "error", error: "Choose a PDF file to upload." },
        { status: 400 },
      );
    }

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      return NextResponse.json(
        { status: "error", error: "Only PDF files are supported." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const pageTexts: string[] = [];
    await pdfParse(buffer, {
      pagerender: async (pageData: {
        getTextContent: () => Promise<{ items: { str?: string }[] }>;
      }) => {
        const content = await pageData.getTextContent();
        const pageText = content.items.map((item) => item.str ?? "").join(" ");
        pageTexts.push(pageText);
        return pageText;
      },
    });

    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 500,
      chunkOverlap: 50,
    });
    const chunks: Document[] = [];

    for (const [pageIndex, pageText] of pageTexts.entries()) {
      const pageChunks = await splitter.splitText(pageText);
      for (const pageChunk of pageChunks) {
        // whitespace clean + minimum length check yahin kar diya
        const content = pageChunk.replace(/\s+/g, " ").trim();
        if (content.length >= 10) {
          chunks.push(
            new Document({
              pageContent: content,
              metadata: { source: file.name, page: pageIndex + 1, workspaceId },
            }),
          );
        }
      }
    }

    if (chunks.length === 0) {
      return NextResponse.json(
        { status: "error", error: "No readable text was found in that PDF." },
        { status: 422 },
      );
    }

    // Sanity check: embeddings ki dimensions > 0 hain ya nahi
    const probeEmbeddings = new GoogleGenerativeAIEmbeddings({
      apiKey: process.env.GOOGLE_API_KEY,
      model: process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001",
    });

    const sampleVec = await probeEmbeddings.embedQuery(chunks[0].pageContent);

    if (!Array.isArray(sampleVec) || sampleVec.length === 0) {
      return NextResponse.json(
        {
          status: "error",
          error:
            "Embedding model returned 0 dimensions. Check model name and GOOGLE_API_KEY.",
        },
        { status: 500 },
      );
    }

    const vectorStore = await getVectorStore();
    await vectorStore.addDocuments(chunks);

    const res = NextResponse.json({
      status: "success",
      fileName: file.name,
      chunkCount: chunks.length,
      pageCount: pageTexts.length,
    });
    return attachWorkspaceCookie(res, workspaceId, isNew);
  } catch (error) {
    console.error("PDF ingestion failed:", error);
    return NextResponse.json(
      {
        status: "error",
        error: "Unable to process this PDF. Please try again.",
      },
      { status: 500 },
    );
  }
}