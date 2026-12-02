"use client";

// Excel export for the Action-Owner portal's Internal Observations page.
//
// It exports exactly the rows the page is showing — the caller passes the already-filtered list —
// so an owner can never export more than their department scope lets them read. The organisation-
// wide register export (AllObservationsPage) stays executive-only; this is its department-scoped
// counterpart, with the finding's narrative included because the owner needs the detail to act on.

import { deptLabel, deptNameOf } from "@/lib/dept-scope";
import { esc, excelDoc, stamp } from "@/lib/client/exports";
import { ownerStatusOf } from "@/lib/workspace/portal";
import {
  effectiveClose,
  fmtDate,
  isOverdueObs,
  obsAge,
  type ObsWithContext,
} from "@/lib/workspace/selectors";
import type { WorkspaceDb } from "@/lib/workspace/types";

const CRIT_BG: Record<string, [string, string]> = {
  Critical: ["#f6dde0", "#7a0012"],
  High: ["#fdecef", "#b00020"],
  Moderate: ["#fdefe6", "#e8590c"],
  Low: ["#eaf5eb", "#2e7d32"],
  "Process Improvement": ["#e7eef5", "#2c5f8a"],
};
const STATUS_BG: Record<string, [string, string]> = {
  Open: ["#fdecef", "#b00020"],
  "In Progress": ["#fff3e6", "#a15c00"],
  "Ready for Closure": ["#e7eef5", "#2c5f8a"],
  Closed: ["#eaf5eb", "#2e7d32"],
  Withdrawn: ["#f1f5f9", "#475569"],
};

const HEADERS = [
  "Ref",
  "Former ref",
  "Severity",
  "Category",
  "Observation",
  "Description",
  "Risk / implication",
  "Root cause",
  "Recommendation",
  "Management response",
  "Department",
  "Action owner",
  "Co-owner",
  "Audit",
  "Report",
  "Expected close",
  "Status",
  "Overdue",
  "Age (days)",
];

export type MyObsExportRow = { o: ObsWithContext; withdrawn?: boolean };

/** `filters` is a human-readable summary of what was applied, printed in the title row so a
 *  forwarded spreadsheet says what it is a slice of. */
export function exportMyObs(db: WorkspaceDb, rows: MyObsExportRow[], filters: string): void {
  if (!rows.length) return;
  const cell = (v: unknown, style = "") =>
    `<td${style ? ` style="${style}"` : ""}>${esc(v == null || v === "" ? "—" : String(v))}</td>`;

  const body = rows
    .map(({ o, withdrawn }) => {
      const status = withdrawn ? "Withdrawn" : ownerStatusOf(o);
      const ec = effectiveClose(o, o._r);
      const od = !withdrawn && status !== "Closed" && isOverdueObs(o, o._r);
      const cb = CRIT_BG[o.criticality] || ["#ffffff", "#1c2733"];
      const sb = STATUS_BG[status] || ["#ffffff", "#1c2733"];
      return `<tr>${[
        cell(o.ref),
        cell(o.legacyRef),
        cell(o.criticality, `background:${cb[0]};color:${cb[1]};font-weight:bold;text-align:center`),
        cell(o.category),
        cell(o.title, "font-weight:bold"),
        cell(o.description),
        cell(o.risk),
        cell(o.rootCause),
        cell(o.recommendation),
        cell(o.managementResponse),
        cell(deptLabel(deptNameOf(db, o))),
        cell(o.owner),
        cell(o.secondaryOwner),
        cell(o._a?.name),
        cell(o._r?.title),
        cell(ec ? fmtDate(ec) : ""),
        cell(status, `background:${sb[0]};color:${sb[1]};font-weight:bold;text-align:center`),
        cell(od ? "OVERDUE" : "No", od ? "background:#b00020;color:#ffffff;font-weight:bold;text-align:center" : ""),
        cell(withdrawn ? "" : obsAge(o, o._r)),
      ].join("")}</tr>`;
    })
    .join("");

  const title =
    `${esc(db.org || "AuditLens")} — My Internal Observations (${rows.length} records)` +
    ` · ${esc(filters)} · Exported ${esc(fmtDate(new Date()))}`;
  const table = `<table>
      <tr><th colspan="${HEADERS.length}" style="background:#0d5a47;color:#ffffff;font-size:13pt;text-align:left;padding:8pt">${title}</th></tr>
      <tr>${HEADERS.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr>
      ${body}
    </table>`;
  excelDoc("AuditLens-My-Observations-" + stamp(), table);
}
