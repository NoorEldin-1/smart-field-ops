"use client";
import { PRIORITIES, TicketDto } from "@sfo/shared";
import { useLocale, useTranslations } from "next-intl";
import useSWR from "swr";
import type { Message, SettingsResponse, Technician } from "@/lib/api";
import { fmtTime, initials } from "@/lib/format";
import { Empty, SkeletonRows, SlaText, useDuration } from "../ui/Misc";
import { PriorityTag, TradeTag } from "../ui/Tags";
import { useOpenTicket } from "../tickets/TicketDrawer";

export function TechniciansPage() {
  const t = useTranslations("tech");
  const tr = useTranslations();
  const locale = useLocale();
  const open = useOpenTicket();
  const dur = useDuration();
  const { data: techs } = useSWR<Technician[]>("/technicians");
  const { data: msgs } = useSWR<Message[]>("/dispatch/messages");
  const { data: settings } = useSWR<SettingsResponse>("/settings");
  const { data: all } = useSWR<TicketDto[]>("/tickets");

  return (
    <section className="view on">
      <div className="pagehead">
        <div>
          <h1>{t("title")}</h1>
          <p className="sub">{t("sub")}</p>
        </div>
        <span className="tag sim">{tr("common.simulated")}</span>
      </div>
      {!techs ? (
        <SkeletonRows n={4} />
      ) : (
        <div className="grid g4">
          {techs.map((x) => {
            const jobs = x.jobs.filter((j) => j.status !== "RESOLVED");
            const working = jobs.some((j) => j.status === "IN_PROGRESS");
            const state = !x.available ? "off" : working ? "working" : jobs.length ? "assigned" : "free";
            const cls = state === "free" ? "ok" : state === "working" ? "ai" : state === "assigned" ? "warn" : "";
            const next = jobs.find((j) => !j.respondedAt);
            return (
              <div key={x.id} className="card" data-tech={x.name}>
                <div className="row between">
                  <div className="row">
                    <span className="avatar" aria-hidden="true">
                      {initials(x.name)}
                    </span>
                    <div>
                      <b>{locale === "ar" ? x.nameAr : x.name}</b>
                      <div className="small muted">
                        {x.site.code} · {t("jobs", { n: jobs.length })}
                      </div>
                    </div>
                  </div>
                  <span className={`tag ${cls}`}>{t(state)}</span>
                </div>
                <div className="row mt wrap" style={{ gap: 6 }}>
                  <TradeTag trade={x.trade} />
                  {jobs.map((j) => (
                    <button key={j.code} className="tag code" style={{ cursor: "pointer" }} onClick={() => open(j.code)}>
                      {j.code}
                    </button>
                  ))}
                </div>
                {next && (
                  <div className="small mt">
                    {t("slaLeft")}: <SlaText slaDueAt={next.slaDueAt} respondedAt={next.respondedAt} status={next.status} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="grid g2 mt">
        <div className="card">
          <div className="card-h">
            <h2>{t("log")}</h2>
            <span className="tag sim">{tr("common.simulated")}</span>
          </div>
          {!msgs ? (
            <SkeletonRows n={4} />
          ) : msgs.length === 0 ? (
            <Empty icon="bell" title={t("logEmpty")} />
          ) : (
            <div className="list" style={{ maxHeight: 520, overflow: "auto" }}>
              {msgs.map((m) => (
                <div key={m.id} style={{ padding: "10px 0" }}>
                  <div className="row between small">
                    <span>
                      <b>{tr.has(`tech.role.${m.role}`) ? tr(`tech.role.${m.role}` as "tech.role.Technician") : m.role}</b> <span className="muted">{m.recipient}</span>{" "}
                      <span className="code muted">{t(`channel.${m.channel}`)}</span>
                    </span>
                    <span className="muted">{fmtTime(m.createdAt, locale)}</span>
                  </div>
                  <div style={{ fontSize: 13, marginTop: 3 }} lang="en" dir="ltr">
                    {m.ticket ? (
                      <button className="code" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => open(m.ticket!)}>
                        {m.ticket}
                      </button>
                    ) : null}{" "}
                    {m.body}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-h">
            <h2>{t("slaTable")}</h2>
            <span className="tag">{t("fixed")}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>{t("colPriority")}</th>
                <th>{t("colWithin")}</th>
                <th>{t("colOpen")}</th>
                <th>{t("colOnTime")}</th>
              </tr>
            </thead>
            <tbody>
              {PRIORITIES.map((p) => {
                const mins = Number(settings?.values[`sla.${p}.minutes`] ?? 0);
                const list = (all ?? []).filter((x) => x.priority === p);
                const openN = list.filter((x) => x.status !== "RESOLVED").length;
                const responded = list.filter((x) => x.respondedAt);
                const onTime = responded.filter((x) => new Date(x.respondedAt!) <= new Date(x.slaDueAt)).length;
                return (
                  <tr key={p}>
                    <td>
                      <PriorityTag p={p} />
                    </td>
                    <td>{mins ? dur(mins) : "—"}</td>
                    <td>{openN}</td>
                    <td>{responded.length ? `${Math.round((onTime / responded.length) * 100)}%` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="small muted mt">{t("clockNote")}</div>
          <div className="hr" />
          <h3>{t("escalation")}</h3>
          <div className="small muted" style={{ marginTop: 4 }}>
            {t("escalationNote")}
          </div>
        </div>
      </div>
    </section>
  );
}
