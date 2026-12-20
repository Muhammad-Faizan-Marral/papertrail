import { ChatGroq } from "@langchain/groq";
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { getVectorStore } from "@/lib/vectorStore";
import { attachWorkspaceCookie, getOrCreateWorkspaceId } from "@/lib/workspace";

export const runtime = "nodejs";

const MAX_HISTORY = 6;

type HistoryItem = { question: string; answer: string };

// Module level: requests ke darmiyan bachi rehti hai, har workspace ki alag history
const historyStore = new Map<string, HistoryItem[]>();

const requestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
});

const answerSchema = z.object({
  question: z.string(),
  found: z.boolean(),
  answer: z.string(),
  followUpQuestion: z.string().nullable(),
  sources: z.array(
    z.object({
      source: z.string(),
      page: z.number().int().positive(),
    }),
  ),
});

const prompt = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You answer questions using only the supplied document context.

Conversation history:
The previous messages in this chat are provided for continuity. Use them ONLY to
understand what the user is referring to (for example "it", "that", "the second
one", or follow-up questions related to an earlier question). If the user asks
something related to a previous question or answer, resolve the reference using
the history, then answer it using the document context.
For questions about the documents, the history is NOT a source of facts: never
answer from history alone. Every such answer must be supported by the document
context below.

Rules:
- If the document context does not contain the answer, set found to false, answer
  exactly "I could not find that in the uploaded documents.", set followUpQuestion
  to null, and return an empty sources array. Never use outside knowledge.
- When the main answer is found, give a concise answer and suggest exactly one
  closely related follow-up question answerable strictly from the same context.
- Return only sources that support your answer, copying their source and page
  exactly from the context labels. Do not invent citations.

Document context:
{context}
Conversation questions:
If the user asks about the conversation itself (for example "which question did I
ask first?", "what did you just say?", "summarize our chat"), answer from the
conversation history, set found to true, set sources to an empty array, and set
followUpQuestion to null. This is the ONLY case where history may be used as the
answer. For all other questions, answer only from the document context.`,
  ],
  new MessagesPlaceholder("history"),
  ["human", "{question}"],
]);

const rewritePrompt = ChatPromptTemplate.fromMessages([
  [
    "system",
    `Rewrite the user's latest question as a single standalone question, using the
conversation history to resolve references like "it", "that" or "the second one".
If the question is already standalone, return it unchanged.
Return ONLY the rewritten question, nothing else.`,
  ],
  new MessagesPlaceholder("history"),
  ["human", "{question}"],
]);

export async function POST(request: NextRequest) {
  try {
    const { workspaceId, isNew } = getOrCreateWorkspaceId(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Request body must be valid JSON." },
        { status: 400 },
      );
    }

    const parsedRequest = requestSchema.safeParse(body);
    if (!parsedRequest.success) {
      return NextResponse.json(
        { error: "Enter a question between 1 and 1000 characters." },
        { status: 400 },
      );
    }

    const userQuestion = parsedRequest.data.question;

    // Is workspace ki history (na ho to nayi array)
    let history = historyStore.get(workspaceId);
    if (!history) {
      history = [];
      historyStore.set(workspaceId, history);
    }

    const historyMessages = history.flatMap((item) => [
      new HumanMessage(item.question),
      new AIMessage(item.answer),
    ]);

    // Retrieval ke liye follow-up sawal ko standalone banao
    let searchQuestion = userQuestion;
    if (history.length > 0) {
      try {
        const rewriteModel = new ChatGroq({
          apiKey: process.env.GROQ_API_KEY,
          model: "openai/gpt-oss-20b",
          temperature: 0,
          maxTokens: 256,
        });
        const rewriteMessages = await rewritePrompt.invoke({
          history: historyMessages,
          question: userQuestion,
        });
        const rewritten = await rewriteModel.invoke(rewriteMessages);
        const text =
          typeof rewritten.content === "string" ? rewritten.content.trim() : "";
        if (text) searchQuestion = text;
      } catch (rewriteError) {
        console.error("Question rewrite failed:", rewriteError);
        // fail ho jaye to original question se hi search chalega
      }
    }

    const vectorStore = await getVectorStore();
    const documents = await vectorStore.similaritySearch(searchQuestion, 4, {
      workspaceId,
    });

    if (documents.length === 0) {
      const emptyRes = NextResponse.json({
        question: userQuestion,
        found: false,
        answer: "No information found. Please upload your documents first.",
        followUpQuestion: null,
        sources: [],
      });
      return attachWorkspaceCookie(emptyRes, workspaceId, isNew);
    }

    let remainingCharacters = 6000;
    const contextParts: string[] = [];
    for (const document of documents) {
      if (remainingCharacters <= 0) break;

      const source = String(document.metadata.source ?? "Unknown document");
      const page = Number(document.metadata.page ?? 1);
      const label = `[source: ${source}, page: ${page}]`;
      const separator = contextParts.length > 0 ? "\n\n" : "";
      const availableCharacters =
        remainingCharacters - separator.length - label.length - 1;
      if (availableCharacters <= 0) break;

      const content = document.pageContent.slice(0, availableCharacters);
      contextParts.push(`${separator}${label}\n${content}`);
      remainingCharacters -=
        separator.length + label.length + content.length + 1;
    }

    const context = contextParts.join("");
    const model = new ChatGroq({
      apiKey: process.env.GROQ_API_KEY,
      model: "openai/gpt-oss-20b",
      temperature: 0,
      maxTokens: 2048,
    }).withStructuredOutput(answerSchema);

    const messages = await prompt.invoke({
      context: context || "No document context was retrieved.",
      history: historyMessages,
      question: userQuestion,
    });

    const answer = await model.invoke(messages);

    // Sirf kaamyab jawab history mein rakho, taake "not found" history kharab na kare
    if (answer.found) {
      if (history.length >= MAX_HISTORY) {
        history.shift(); // sab se purana remove
      }
      history.push({
        question: userQuestion, // user ka asal question
        answer: answer.answer,
      });
    }

    const res = NextResponse.json(answer);
    return attachWorkspaceCookie(res, workspaceId, isNew);
  } catch (error) {
    console.error("Document question failed:", error);
    return NextResponse.json(
      { error: "Unable to answer right now. Try again." },
      { status: 500 },
    );
  }
}
