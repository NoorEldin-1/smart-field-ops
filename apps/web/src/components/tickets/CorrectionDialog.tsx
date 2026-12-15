"use client";
import { PRIORITIES, TicketDto, TRADES } from "@sfo/shared";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { post } from "@/lib/api";
import { Dropdown } from "../ui/Dropdown";

export function CorrectionDialog({ t, onClose, onSaved }: { t: TicketDto; onClose: () => void; onSaved: (x: TicketDto) => void }) {
  const tr = useTranslations();
  const [category, setCategory] = useState<string>(t.category);
  const [priority, setPriority] = useState<string>(t.priority);
  const [by, setBy] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!by.trim()) return setErr(tr("common.nameRequired"));
    setBusy(true);
    try {
      const body: Record<string, unknown> = { by };
      if (category !== t.category) body.category = category;
      if (priority !== t.priority) body.priority = priority;
      if (!body.category && !body.priority) body.approve = true;
      onSaved(await post<TicketDto>(`/tickets/${t.code}/correction`, body, "PATCH"));
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="dialog" role="dialog" aria-modal="true" aria-label={tr("correction.title")} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card">
        <div className="card-h">
          <h2>{tr("correction.title")}</h2>
          <button className="round" onClick={onClose} aria-label={tr("common.close")}>
            ✕
          </button>
        </div>
        <div className="grid g2" style={{ gap: 10 }}>
          <div className="field">
            <span>{tr("correction.category")}</span>
            <Dropdown label={tr("correction.category")} value={category} onChange={setCategory} options={TRADES.map((x) => ({ value: x, label: tr(`trade.${x}`) }))} />
          </div>
          <div className="field">
            <span>{tr("correction.priority")}</span>
            <Dropdown label={tr("correction.priority")} value={priority} onChange={setPriority} options={PRIORITIES.map((x) => ({ value: x, label: tr(`priority.${x}`) }))} />
          </div>
        </div>
        <label className="field mt">
          <span>{tr("common.yourName")}</span>
          <input value={by} onChange={(e) => setBy(e.target.value)} placeholder={tr("common.yourNameHint")} />
        </label>
        <p className="small muted mt">{tr("correction.note")}</p>
        {err && <p className="err mt">{err}</p>}
        <div className="row mt">
          <button className="btn" onClick={save} disabled={busy}>
            {tr("correction.save")}
          </button>
          <button className="btn ghost" onClick={onClose}>
            {tr("common.cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
