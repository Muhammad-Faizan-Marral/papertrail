"use client";

import {
  ArrowUp,
  Check,
  FileText,
  FolderOpen,
  LoaderCircle,
  MessageSquareText,
  Paperclip,
  Plus,
  Sparkles,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useRef, useState } from "react";

type Source = {
  source: string;
  page: number;
};

type AssistantAnswer = {
  question: string;
  found: boolean;
  answer: string;
  followUpQuestion: string | null;
  sources: Source[];
};

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  followUpQuestion?: string | null;
};

type UploadedDocument = {
  name: string;
  chunkCount: number;
  pageCount: number;
};

const suggestions = [
  "What is this document about?",
  "Summarize the key takeaways",
  "What should I pay attention to?",
];

export default function ChatUI() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [document, setDocument] = useState<UploadedDocument | null>(null);
  const [uploading, setUploading] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function uploadPdf(file: File) {
    setUploading(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/ingest", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "The PDF could not be uploaded.");
      }

      setDocument({
        name: result.fileName,
        chunkCount: result.chunkCount,
        pageCount: result.pageCount,
      });
      setMessages([]);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "The PDF could not be uploaded.",
      );
    } finally {
      setUploading(false);
    }
  }

  async function askQuestion(value: string) {
    const trimmedQuestion = value.trim();
    if (!trimmedQuestion || asking) return;

    setError("");
    setQuestion("");
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content: trimmedQuestion },
    ]);
    setAsking(true);

    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmedQuestion }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error ?? "Your question could not be answered.");
      }

      const answer = result as AssistantAnswer;
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: answer.answer,
          sources: answer.sources,
          followUpQuestion: answer.found ? answer.followUpQuestion : null,
        },
      ]);
    } catch (askError) {
      setError(
        askError instanceof Error
          ? askError.message
          : "Your question could not be answered.",
      );
    } finally {
      setAsking(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void askQuestion(question);
  }

  return (
    <main className="flex min-h-screen bg-[#f7f8fa] text-[#1d2735]">
      <aside className="hidden w-[290px] shrink-0 flex-col border-r border-[#e8ebef] bg-white px-5 py-6 md:flex">
        <Link href="/" className="mb-9 flex items-center gap-3 no-underline">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#176b58] text-white">
            <FileText size={19} strokeWidth={2.2} />
          </span>
          <span className="text-[17px] font-semibold tracking-[-0.4px] text-[#1d2735]">
            papertrail
          </span>
        </Link>

        <button
          type="button"
          onClick={() => {
            setMessages([]);
            setError("");
          }}
          className="mb-8 flex h-10 items-center gap-2 rounded-lg border border-[#e5e9ed] px-3 text-sm font-medium text-[#364252] transition hover:bg-[#f7f8fa]"
        >
          <Plus size={16} />
          New conversation
        </button>

        <div className="mb-3 flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[1.1px] text-[#8993a1]">
            Your workspace
          </p>
        </div>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading}
          className="group flex w-full items-center gap-3 rounded-xl border border-dashed border-[#d6ddd9] bg-[#fbfcfb] px-3 py-3.5 text-left transition hover:border-[#176b58] hover:bg-[#f5faf8] disabled:opacity-60"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e8f3ee] text-[#176b58]">
            {uploading ? (
              <LoaderCircle className="animate-spin" size={18} />
            ) : (
              <Upload size={17} />
            )}
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold text-[#2e3b49]">
              {uploading ? "Reading your PDF..." : "Upload a PDF"}
            </span>
            <span className="mt-0.5 block text-[11px] text-[#8993a1]">
              Add a document to get started
            </span>
          </span>
        </button>

        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void uploadPdf(file);
            event.target.value = "";
          }}
        />

        {document && (
          <div className="mt-5">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[1.1px] text-[#8993a1]">
              In this chat
            </p>
            <div className="rounded-xl border border-[#e8ebef] bg-white p-3">
              <div className="flex items-start gap-2.5">
                <FileText
                  className="mt-0.5 shrink-0 text-[#176b58]"
                  size={17}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-semibold text-[#344050]">
                    {document.name}
                  </p>
                  <p className="mt-1 text-[11px] text-[#8993a1]">
                    {document.pageCount} pages · {document.chunkCount} passages
                  </p>
                </div>
                <Check className="mt-0.5 shrink-0 text-[#3b947c]" size={15} />
              </div>
            </div>
          </div>
        )}

        {!document && (
          <div className="mt-6 flex items-center gap-2 px-1 text-xs text-[#9aa3ae]">
            <FolderOpen size={14} />
            <span>No documents yet</span>
          </div>
        )}

        <div className="mt-auto rounded-xl bg-[#f5f7f7] p-3.5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[#52605e]">
            <Sparkles size={14} className="text-[#438f7c]" />
            Answers grounded in your files
          </div>
          <p className="mt-1.5 text-[11px] leading-[1.55] text-[#85908e]">
            Ask a question and Papertrail will find the relevant passages for
            you.
          </p>
        </div>
      </aside>

      <section className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="flex h-[66px] shrink-0 items-center justify-between border-b border-[#e8ebef] bg-white px-5 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#eaf4f0] text-[#176b58] md:hidden">
              <FileText size={17} />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-[#334050]">
                Document chat
              </p>
              <p className="mt-0.5 text-[11px] text-[#8a94a1]">
                {document
                  ? `Chatting with ${document.name}`
                  : "Your private document workspace"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-[#e8ebef] px-2.5 py-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#39a17e]" />
            <span className="text-[10px] font-medium text-[#63706f]">
              Ready
            </span>
          </div>
        </header>

        <div className="flex flex-1 flex-col overflow-y-auto">
          {messages.length === 0 ? (
            <div className="mx-auto flex w-full max-w-[760px] flex-1 flex-col justify-center px-5 pb-12 pt-10 sm:px-10">
              <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e5f1ed] text-[#176b58]">
                <MessageSquareText size={22} />
              </div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[1.5px] text-[#39816f]">
                Your documents, understood
              </p>
              <h1 className="max-w-[530px] text-[32px] font-semibold leading-[1.14] tracking-[-1.3px] text-[#202b38] sm:text-[40px]">
                A thoughtful answer is just a question away.
              </h1>
              <p className="mt-4 max-w-[490px] text-[14px] leading-6 text-[#788391]">
                Upload a PDF, then ask about the details. Every answer is
                grounded in your document, with page references to show you
                where it came from.
              </p>

              {!document && (
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  disabled={uploading}
                  className="mt-7 flex w-fit items-center gap-2 rounded-lg bg-[#176b58] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#125745] disabled:opacity-60 md:hidden"
                >
                  <Upload size={15} />
                  Upload a PDF
                </button>
              )}

              <div className="mt-9">
                <p className="mb-3 text-[11px] font-medium text-[#909aa6]">
                  Try asking
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void askQuestion(suggestion)}
                      disabled={asking}
                      className="rounded-full border border-[#e2e7e8] bg-white px-3.5 py-2 text-[12px] text-[#55616f] transition hover:border-[#a9c8bd] hover:bg-[#f8fbf9] disabled:opacity-50"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
              {!document && (
                <p className="mt-4 text-[11px] text-[#a2aab4]">
                  Upload a PDF first to get document-specific answers.
                </p>
              )}
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[800px] flex-1 space-y-7 px-5 py-8 sm:px-10">
              {messages.map((message) => (
                <article key={message.id} className="flex gap-3.5">
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      message.role === "assistant"
                        ? "bg-[#e6f1ed] text-[#176b58]"
                        : "bg-[#e9edf2] text-[#687484]"
                    }`}
                  >
                    {message.role === "assistant" ? (
                      <Sparkles size={15} />
                    ) : (
                      <span className="text-[11px] font-semibold">You</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="mb-1.5 text-[12px] font-semibold text-[#566170]">
                      {message.role === "assistant" ? "Papertrail" : "You"}
                    </p>
                    <p className="whitespace-pre-wrap text-[14px] leading-[1.75] text-[#354151]">
                      {message.content}
                    </p>
                    {message.sources && message.sources.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {message.sources.map((source, index) => (
                          <span
                            key={`${source.source}-${source.page}-${index}`}
                            title={source.source}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#e1e9e5] bg-[#f5f9f7] px-2 py-1 text-[10px] text-[#547064]"
                          >
                            <FileText size={11} />
                            <span className="max-w-[190px] truncate">
                              {source.source}
                            </span>
                            <span className="text-[#8b9c94]">·</span>
                            Page {source.page}
                          </span>
                        ))}
                      </div>
                    )}
                    {message.followUpQuestion && (
                      <button
                        type="button"
                        onClick={() =>
                          void askQuestion(message.followUpQuestion!)
                        }
                        disabled={asking}
                        className="mt-3 flex max-w-full items-center gap-2 rounded-lg border border-[#dfe8e3] bg-white px-3 py-2 text-left text-[12px] text-[#3e7060] transition hover:border-[#a8c8ba] hover:bg-[#f7fbf9] disabled:opacity-50"
                      >
                        <MessageSquareText size={13} className="shrink-0" />
                        <span>{message.followUpQuestion}</span>
                        <ArrowUp
                          className="ml-1 shrink-0 rotate-45"
                          size={13}
                        />
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {asking && (
                <div className="flex gap-3.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e6f1ed] text-[#176b58]">
                    <Sparkles size={15} />
                  </div>
                  <div className="flex items-center gap-2 pt-1.5 text-[12px] text-[#87918e]">
                    <LoaderCircle className="animate-spin" size={14} />
                    Looking through your document...
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mx-auto w-full max-w-[800px] px-4 pb-5 sm:px-10 sm:pb-7">
          {error && (
            <div
              role="alert"
              className="mb-3 rounded-lg border border-[#f0d7d4] bg-[#fff9f8] px-3.5 py-2.5 text-[12px] text-[#a34c43]"
            >
              {error}
            </div>
          )}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-[#dfe4e7] bg-white p-2 shadow-[0_5px_20px_rgba(27,39,52,0.045)] transition focus-within:border-[#a9c8bd]"
          >
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void askQuestion(question);
                }
              }}
              placeholder={
                document
                  ? "Ask anything about your document..."
                  : "Upload a PDF to start asking questions..."
              }
              aria-label="Ask a question about your document"
              rows={2}
              className="max-h-36 min-h-[48px] w-full resize-y bg-transparent px-3 py-2.5 text-[13px] leading-5 text-[#344050] outline-none placeholder:text-[#a0a9b3]"
            />
            <div className="flex items-center justify-between px-1 pb-0.5">
              <div className="flex items-center gap-1.5 text-[10px] text-[#9aa3ae]">
                <Paperclip size={13} />
                <span>Answers use your uploaded documents</span>
              </div>
              <button
                type="submit"
                disabled={!question.trim() || asking}
                aria-label="Send question"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#176b58] text-white transition hover:bg-[#125745] disabled:cursor-not-allowed disabled:bg-[#d9e2df]"
              >
                {asking ? (
                  <LoaderCircle className="animate-spin" size={15} />
                ) : (
                  <ArrowUp size={16} />
                )}
              </button>
            </div>
          </form>
          <p className="mt-2 text-center text-[10px] text-[#a4abb4]">
            Papertrail can make mistakes. Check important details against the
            source.
          </p>
        </div>
      </section>
    </main>
  );
}
