import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Trash2 } from "lucide-react";
import type { ApiResponse, ChatbotKnowledgeDto, ChatbotKnowledgeListResponse } from "@ems/shared";
import { api, getErrorMessage } from "@/lib/api";

export default function ChatbotLearningPage() {
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [pagePath, setPagePath] = useState("");
  const [formError, setFormError] = useState("");
  const knowledgeQuery = useQuery({
    queryKey: ["chatbot-knowledge"],
    queryFn: async () => {
      const { data } = await api.get<ApiResponse<ChatbotKnowledgeListResponse>>("/chatbot/knowledge");
      if (!data.success || !data.data) throw new Error(data.error || "Could not load chatbot learning notes.");
      return data.data;
    },
  });
  const saveLearning = useMutation({
    mutationFn: async (input: { question: string; answer: string; pagePath: string }) => {
      const { data } = await api.post<ApiResponse<{ entry: ChatbotKnowledgeDto }>>("/chatbot/knowledge", input);
      if (!data.success || !data.data?.entry) throw new Error(data.error || "Could not save this learning note.");
      return data.data.entry;
    },
    onSuccess: async () => {
      setQuestion("");
      setAnswer("");
      setPagePath("");
      setFormError("");
      await queryClient.invalidateQueries({ queryKey: ["chatbot-knowledge"] });
    },
    onError: (error) => setFormError(getErrorMessage(error, "Could not save this learning note.")),
  });
  const deleteLearning = useMutation({
    mutationFn: async (entryId: string) => {
      const { data } = await api.delete<ApiResponse<{ deleted: boolean }>>(`/chatbot/knowledge/${entryId}`);
      if (!data.success || !data.data?.deleted) throw new Error(data.error || "Could not remove this learning note.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["chatbot-knowledge"] }),
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    saveLearning.mutate({ question: question.trim(), answer: answer.trim(), pagePath: pagePath.trim() });
  };

  const entries = knowledgeQuery.data?.entries ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Learn the chatbot from conversations</h1>
        <p className="mt-1 text-sm text-slate-600">New pages are picked up automatically when you visit them. Approve a better answer from a chat and EventCraft can reuse it for similar questions from your organization.</p>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><BookOpen size={18} className="text-indigo-600" /> Add an approved answer</div>
          <label className="block text-sm font-medium text-slate-700">Question
            <textarea required minLength={3} maxLength={240} rows={2} value={question} onChange={(event) => setQuestion(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" placeholder="What did someone ask?" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Answer to remember
            <textarea required minLength={3} maxLength={3000} rows={5} value={answer} onChange={(event) => setAnswer(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" placeholder="Write the correct, reusable answer…" />
          </label>
          <label className="block text-sm font-medium text-slate-700">Related page (optional)
            <input maxLength={240} value={pagePath} onChange={(event) => setPagePath(event.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" placeholder="/dashboard/events" />
          </label>
          <p className="text-xs leading-5 text-slate-500">Page headings and controls are read automatically; field values and passwords are not. Learning notes are private to this organization, reviewed before saving, and limited to 100. They guide future answers; they do not train the underlying AI model.</p>
          {formError && <p role="alert" className="text-sm text-rose-600">{formError}</p>}
          <button type="submit" disabled={saveLearning.isPending || question.trim().length < 3 || answer.trim().length < 3} className="rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50">{saveLearning.isPending ? "Saving…" : "Save learning"}</button>
        </form>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold text-slate-900">Organization learning</h2><p className="mt-1 text-xs text-slate-500">{knowledgeQuery.data?.total ?? 0} of 100 approved notes</p></div></div>
          {knowledgeQuery.isLoading ? <p className="text-sm text-slate-500">Loading learning notes…</p>
            : knowledgeQuery.isError ? <p role="alert" className="text-sm text-rose-600">{getErrorMessage(knowledgeQuery.error, "Could not load learning notes.")}</p>
              : entries.length === 0 ? <p className="rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-600">No learning notes yet. In a conversation, use <strong>Teach</strong> under an answer, review it, then save it here for future chats.</p>
                : <div className="max-h-[620px] space-y-3 overflow-y-auto pr-1">{entries.map((entry) => <LearningEntry key={entry.id} entry={entry} isDeleting={deleteLearning.isPending} onDelete={() => deleteLearning.mutate(entry.id)} />)}</div>}
          {deleteLearning.isError && <p role="alert" className="mt-3 text-sm text-rose-600">{getErrorMessage(deleteLearning.error, "Could not remove the note.")}</p>}
        </section>
      </section>
    </div>
  );
}

function LearningEntry({ entry, isDeleting, onDelete }: { entry: ChatbotKnowledgeDto; isDeleting: boolean; onDelete: () => void }) {
  return <article className="rounded-lg border border-slate-200 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Question</p><p className="mt-1 whitespace-pre-wrap text-sm font-medium text-slate-900">{entry.question}</p></div><button type="button" disabled={isDeleting} onClick={onDelete} aria-label={`Delete learning note: ${entry.question}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-rose-600 hover:bg-rose-50 disabled:opacity-50"><Trash2 size={16} /></button></div><p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Approved answer</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{entry.answer}</p>{entry.pagePath && <p className="mt-2 text-xs text-slate-500">Page: {entry.pagePath}</p>}</article>;
}
