"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

const fileTypes = [
  "application/pdf", "image/jpeg", "image/png",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

type FinanceUpload = { parentId: number | null; categories: [string, string][] };

export function DocumentUpload({ jobId, finance }: { jobId: number; finance?: FinanceUpload }) {
  const router = useRouter();
  const formElement = useRef<HTMLFormElement>(null);
  const [pending, setPending] = useState(false);
  const [path, setPath] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const db = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);

  async function finish(objectPath: string) {
    const { error } = await db.rpc("finish_job_document", { object_path: objectPath });
    if (error) {
      setFeedback({ error: true, text: "The file was sent, but its record could not be saved. Retry saving or discard the upload." });
      return;
    }
    formElement.current?.reset();
    setPath(null);
    setFeedback({ text: "Document uploaded." });
    router.refresh();
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || path) return;
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    if (!(file instanceof File) || !fileTypes.includes(file.type) || file.size < 1 || file.size > 6 * 1024 * 1024) {
      setFeedback({ error: true, text: "Choose a PDF, JPG, PNG, DOCX or XLSX file up to 6 MB." });
      return;
    }
    setPending(true);
    setFeedback(undefined);
    try {
      const details = {
        target: jobId, kind: form.get("category"), filename: file.name, mime: file.type, bytes: file.size,
      };
      const reservation = finance
        ? await db.rpc("reserve_finance_document", { ...details, parent_id: finance.parentId })
        : await db.rpc("reserve_job_document", details);
      if (reservation.error || typeof reservation.data !== "string") {
        setFeedback({ error: true, text: reservation.error?.code === "22023" ? reservation.error.message : "Upload could not start. Check your job assignment and try again." });
        return;
      }
      setPath(reservation.data);
      const result = await db.storage.from("job-documents").upload(reservation.data, file, { contentType: file.type, upsert: false });
      if (result.error) {
        setFeedback({ error: true, text: "Storage did not confirm the upload. Retry saving or discard it and choose the file again." });
        return;
      }
      await finish(reservation.data);
    } catch {
      setFeedback({ error: true, text: "The upload was interrupted. Check your connection before trying again." });
    } finally {
      setPending(false);
    }
  }

  async function recover(discard: boolean) {
    if (!path || pending) return;
    setPending(true);
    try {
      if (discard) {
        const mark = await db.rpc("request_job_document_discard", { object_path: path });
        if (mark.error || mark.data !== true) {
          setFeedback({ error: true, text: "The upload could not be marked for discard. Retry saving or refresh the history." });
          return;
        }
        await db.storage.from("job-documents").remove([path]);
        const result = await db.rpc("cancel_job_document", { object_path: path });
        if (result.error || result.data === false) {
          setFeedback({ error: true, text: "The upload could not be discarded. Retry saving or refresh to check the file history." });
          return;
        }
        setPath(null);
        setFeedback({ text: "Incomplete upload discarded." });
      } else {
        await finish(path);
      }
    } catch {
      setFeedback({ error: true, text: "The request was interrupted. Check your connection and try again." });
    } finally {
      setPending(false);
    }
  }

  return <form ref={formElement} onSubmit={upload} className="grid gap-3">
    <fieldset disabled={pending || Boolean(path)} className="grid gap-3 sm:grid-cols-2">
      <label className="erp-field">Category
        <select name="category" className="erp-input">
          {(finance?.categories ?? [["job_report", "Job report"], ["job_support", "Supporting document"]]).map(([value, label]) =>
            <option key={value} value={value}>{label}</option>
          )}
        </select>
      </label>
      <label className="erp-field">File
        <input className="erp-input" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" required />
      </label>
    </fieldset>
    <p className="text-sm text-slate-600">PDF, JPG, PNG, DOCX or XLSX, up to 6 MB.</p>
    {feedback && <p role={feedback.error ? "alert" : "status"} className={feedback.error ? "text-red-800" : "text-emerald-800"}>{feedback.text}</p>}
    <div className="flex flex-wrap gap-2">
      {path ? <>
        <button type="button" className="erp-primary" disabled={pending} onClick={() => recover(false)}>Retry saving</button>
        <button type="button" className="erp-secondary" disabled={pending} onClick={() => recover(true)}>Discard upload</button>
      </> : <button className="erp-primary" disabled={pending}>{pending ? "Uploading…" : "Upload document"}</button>}
    </div>
  </form>;
}
