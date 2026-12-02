"use client";

// Action-Owner portal — Internal Observations. React port of viewMyObs() in audit-bot.js.
//
// DEPARTS FROM LEGACY twice.
//  1. Legacy filtered on criticality only, so a head of department with a large register got one
//     long list and had to read every card to find the ones still on their plate. The status
//     filter adds the buckets they actually work in — including "Ready for Closure", which is
//     derived rather than stored (see ownerStatusOf) and is the line between "mine" and "with
//     Internal Audit" — plus withdrawn, which is its own list entirely.
//  2. The list is the DEPARTMENT's, not one person's (2026-08-05). Anyone in the department can
//     answer any of them, so the "Assigned to you" filter is what narrows it back down to the
//     items with your own name on them.
//
// Category filter, keyword search and Excel export added 2026-12-02: owners could read their
// findings but not pull a list of them, so requests to "spool my open exceptions" went to Internal
// Audit. Category is free text and often blank, so the search (title, ref, category, description,
// audit and report name) is what actually finds a theme such as cybersecurity; the category filter
// narrows tidy data.

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { usePageChrome } from "@/components/chrome/PageChrome";
import { useUser } from "@/components/chrome/UserContext";
import { Empty } from "@/components/ui";
import {
  OWNER_STATUSES,
  isAssignedTo,
  ownerStatusOf,
  portalObsList,
  portalWithdrawnObs,
} from "@/lib/workspace/portal";
import { CRITS } from "@/lib/workspace/selectors";
import { useWorkspace } from "@/lib/workspace/WorkspaceProvider";
import {
  MyObsSections,
  OwnerAnnounce,
  PortalSection,
  PortalViewToggle,
  type PortalItem,
} from "./cards";
import { exportMyObs, type MyObsExportRow } from "./exportMyObs";
import type { ObsWithContext } from "@/lib/workspace/selectors";

const WITHDRAWN = "Withdrawn";
const UNCATEGORISED = "Uncategorised";

const catOf = (x: PortalItem) => String(x.o.category || "").trim();

/* The department/mine switch. Default is the whole department — that is the point of the change,
   and someone who only wants their own name flips it, rather than the other way round. */
const SCOPE_ALL = "My department";
const SCOPE_MINE = "Assigned to me";

export default function MyObsPage() {
  const { db } = useWorkspace();
  const user = useUser();
  const [crit, setCrit] = useState("All");
  const [status, setStatus] = useState("All");
  const [scope, setScope] = useState(SCOPE_ALL);
  const [cat, setCat] = useState("All");
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  // A live search keeps the bar open, so a filter is never applied out of sight.
  const searchShown = searchOpen || !!q;

  const items0: PortalItem[] = portalObsList(db, user).map((o) => ({ o, type: "Internal" }));
  const withdrawn0: PortalItem[] = portalWithdrawnObs(db, user).map((o) => ({
    o,
    type: "Internal",
  }));

  const byCrit = (x: PortalItem) => crit === "All" || x.o.criticality === crit;
  const byScope = (x: PortalItem) => scope === SCOPE_ALL || isAssignedTo(x.o, user.id);
  const byCat = (x: PortalItem) =>
    cat === "All" || (cat === UNCATEGORISED ? !catOf(x) : catOf(x) === cat);
  const needle = q.trim().toLowerCase();
  // The audit and report names are searched too: many findings carry no category, and the only
  // thing marking them as, say, cybersecurity is the audit they came from.
  const bySearch = (x: PortalItem) => {
    if (!needle) return true;
    const o = x.o as ObsWithContext;
    return `${o.title} ${o.ref || ""} ${o.legacyRef || ""} ${o.category || ""} ${o.description || ""} ${o._a?.name || ""} ${o._r?.title || ""}`
      .toLowerCase()
      .includes(needle);
  };
  const keep = (x: PortalItem) => byCrit(x) && byScope(x) && byCat(x) && bySearch(x);
  // Category options come from the data: the field is free text, so a fixed list would hide
  // whatever spelling Internal Audit actually used.
  const all0 = [...items0, ...withdrawn0];
  const catOptions = [...new Set(all0.map(catOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (all0.some((x) => !catOf(x))) catOptions.push(UNCATEGORISED);
  // Withdrawn observations are not in `items0` at all, so they are filtered on their own — and
  // they carry no live status, which is why "Withdrawn" is a bucket rather than a status value.
  const items = items0
    .filter(keep)
    .filter((x) => status === "All" || ownerStatusOf(x.o) === status);
  const withdrawn = withdrawn0.filter(keep);
  const showWithdrawn = status === "All" || status === WITHDRAWN;
  const shown = (status === WITHDRAWN ? 0 : items.length) + (showWithdrawn ? withdrawn.length : 0);
  const total = items0.length + withdrawn0.length;
  const filtersActive =
    crit !== "All" || status !== "All" || scope !== SCOPE_ALL || cat !== "All" || !!needle;

  // Exactly what is on screen, in the same order: live items, then withdrawn ones. Every item on
  // this page came from portalObsList/portalWithdrawnObs, so `o` is always an internal observation
  // (PortalItem's union also covers external findings, which this page never holds).
  const exportRows: MyObsExportRow[] = [
    ...(status === WITHDRAWN ? [] : items.map((x) => ({ o: x.o as ObsWithContext }))),
    ...(showWithdrawn ? withdrawn.map((x) => ({ o: x.o as ObsWithContext, withdrawn: true })) : []),
  ];
  const filterSummary =
    [
      scope !== SCOPE_ALL ? scope : "",
      status !== "All" ? `Status: ${status}` : "",
      crit !== "All" ? `Criticality: ${crit}` : "",
      cat !== "All" ? `Category: ${cat}` : "",
      needle ? `Search: “${q.trim()}”` : "",
    ]
      .filter(Boolean)
      .join(" · ") || "All observations";

  // Export sits in the page header (as on the Observations Register), which keeps the filter bar
  // on one row. Called before the empty-state return so the hook order never changes.
  usePageChrome(
    {
      title: "Internal Observations",
      actions: total ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <PortalViewToggle />
          <button
            className="btn sec sm"
            type="button"
            disabled={!exportRows.length}
            onClick={() => exportMyObs(db, exportRows, filterSummary)}
            title="Download the observations shown, with their details, as an Excel file"
          >
            ⤓ Export to Excel
          </button>
        </div>
      ) : undefined,
    },
    [db, total, exportRows.length, filterSummary],
  );

  if (!total) {
    return (
      <>
        <OwnerAnnounce userId={user.id} />
        <div className="card">
          <Empty big="✦">
            No internal observations for your department yet.
            <br />
            <br />
            When Internal Audit raises an observation against your department, it appears here for
            anyone in the department to respond, add updates and evidence.
          </Empty>
        </div>
      </>
    );
  }

  return (
    <>
      <OwnerAnnounce userId={user.id} />
      <div className="card" style={{ padding: "12px 16px", marginBottom: 4 }}>
        <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div className="filter-group">
            <span className="filter-label" id="mo-scope">Show</span>
            <select
              className="field-select field-select-sm"
              aria-labelledby="mo-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
            >
              {[SCOPE_ALL, SCOPE_MINE].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <span className="filter-label" id="mo-status">Status</span>
            <select
              className="field-select field-select-sm"
              aria-labelledby="mo-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              style={{ width: 125 }}
            >
              {["All", ...OWNER_STATUSES, WITHDRAWN].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <span className="filter-label" id="mo-crit">Criticality</span>
            <select
              className="field-select field-select-sm"
              aria-labelledby="mo-crit"
              value={crit}
              onChange={(e) => setCrit(e.target.value)}
              style={{ width: 120 }}
            >
              {["All", ...CRITS].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          {catOptions.length ? (
            <div className="filter-group">
              <span className="filter-label" id="mo-cat">Category</span>
              <select
                className="field-select field-select-sm"
                aria-labelledby="mo-cat"
                value={cat}
                onChange={(e) => setCat(e.target.value)}
                style={{ width: 145 }}
              >
                {["All", ...catOptions].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
          ) : null}
          {/* Search is an icon here; it opens a full-width bar on its own row below, so the
              filters stay on one line. */}
          <button
            className={`btn ${searchShown ? "" : "sec "}sm`}
            type="button"
            aria-label="Search observations"
            aria-expanded={searchShown}
            aria-controls="mo-search-row"
            title="Search"
            onClick={() => {
              if (searchShown) {
                setQ("");
                setSearchOpen(false);
              } else setSearchOpen(true);
            }}
          >
            <HugeiconsIcon icon={Search01Icon} size={15} strokeWidth={2} />
          </button>
          {filtersActive ? (
            <button
              className="btn ghost sm"
              type="button"
              onClick={() => {
                setCrit("All");
                setStatus("All");
                setScope(SCOPE_ALL);
                setCat("All");
                setQ("");
                setSearchOpen(false);
              }}
            >
              Clear
            </button>
          ) : null}
          <div className="spacer" style={{ flex: 1 }} />
          <span className="hint">
            {filtersActive ? `Showing ${shown} of ${total}` : `${total} total`}
          </span>
        </div>
        {searchShown ? (
          <div
            id="mo-search-row"
            className="row"
            style={{ gap: 8, alignItems: "center", marginTop: 10 }}
          >
            <input
              className="field-input"
              aria-label="Search observations"
              type="search"
              placeholder="Search by title, ref, category, description or audit — e.g. cyber, access, firewall"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setQ("");
                  setSearchOpen(false);
                }
              }}
              ref={(el) => {
                // Focus once, when the bar opens — not on every re-render while typing.
                if (el && searchOpen && !el.dataset.focused) {
                  el.dataset.focused = "1";
                  el.focus();
                }
              }}
              style={{ flex: 1, width: "100%" }}
            />
            <button
              className="btn ghost sm"
              type="button"
              aria-label="Close search"
              title="Close search"
              onClick={() => {
                setQ("");
                setSearchOpen(false);
              }}
            >
              <HugeiconsIcon icon={Cancel01Icon} size={15} strokeWidth={2} />
            </button>
          </div>
        ) : null}
      </div>

      {status === "All" ? (
        <MyObsSections items={items} labels={["Open observations", "Closed observations"]} />
      ) : status === WITHDRAWN ? null : (
        <PortalSection title={status} items={items} />
      )}

      {/* The withdrawn list stays out of the Open/Closed split — a withdrawn observation is
          neither, and pulling it into either one would overstate what the department still owes.
          It is shown unfiltered by status only when nothing narrower was asked for. */}
      {showWithdrawn && (withdrawn.length || status === WITHDRAWN) ? (
        <PortalSection
          title="Withdrawn observations"
          items={withdrawn}
          note={
            <p className="portal-note">
              These were reviewed and withdrawn — no further action is needed.
            </p>
          }
        />
      ) : null}
    </>
  );
}
