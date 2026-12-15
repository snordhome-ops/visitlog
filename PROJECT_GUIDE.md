# Nord Home Sales Desk: how it works

## Screens
- **Dashboard**: team visits, quotations, sales, charts.
- **Daily report**: the day's visits as a message for management.
- **Visits**: every walk-in / call. Fields include status, salesperson and a **Linked dealer**.
- **Quotations**: quotation maker. Has a **Dealer** dropdown, status Open / Won / Lost, follow-up date, PDF import.
- **Dealers** (tabs): Dashboard · Dealers · Follow-ups · Samples (5 sub-tabs) · Sales · Catalog.

## How things link
| Record | Link to dealer | Fallback |
|---|---|---|
| Visit | "Linked dealer" dropdown (`dealer_id`) | name match on Dealer / Reference / Architect / Client text |
| Quotation | "Dealer" dropdown (`dealer_id`); a quote made from a visit inherits the visit's dealer | the visit it came from, then name match on client |
| ERP sales row | dropdown on Dealers → Sales (many rows → one dealer allowed) | importer suggests a match, marked "check" until confirmed |
| Follow-up, sample dispatch | always tied to a dealer when logged on the dealer card | none |

An explicit pick always beats name matching.

## Where the money numbers come from
- **Sales (ERP)** = sales orders from your ERP sheet = the real sales figure per dealer and period.
- **Quotes Open / Won (in app)** = pipeline recorded in this app. Shown beside ERP sales, never added to them (avoids double counting).
- "Ignore" is for internal accounts (e.g. Nord Home for Samples). Ignored rows are left out of every total.
- Dashboard KPIs for sales, gross profit and open orders count only ERP customers linked to a dealer.
- Figures are sales orders, not invoices.

## Monthly routine
1. Export the ERP "Sales Analysis by Customer" as CSV → Dealers → Sales → Import CSV (name the period). Customers already linked (matched by customer code) keep their dealer.
2. Dealers → Sales → filter "Not linked" and "To confirm" and fix them.
3. Dealers → Dashboard → "Needs attention".
4. Log follow-ups on the dealer card; keep the next follow-up date set.

## Database changes (run supabase.sql once per version)
v5 adds `visits.dealer_id` and the `dealer_sales` table.

## Business rules (version 6)
- **Dealer stage is automatic.** Last order/sale within 90 days → Active dealer; older → Dormant; no sale but samples delivered → Samples delivered; samples waiting or sent → Samples to be sent; any follow-up logged → Contacted; else Lead. "Inactive" is the only manual status (pauses a dealer). The Dashboard offers "Update stages" to save the computed stages.
- **Last sale date** = latest of (a) the end of the latest ERP period in which the dealer had sales (period "2026-11" ends 30 Nov; "2026" ends today at the latest), (b) the latest Won quotation or sale visit.
- **Tiers set the follow-up rhythm.** Tier A = the dealers making the first 80% of dealer sales → every 14 days. Tier B = other dealers with sales → 30 days. Tier C = no sales yet → 60 days. After logging a follow-up the next date defaults to that rhythm. Tier A overdue dealers appear in the daily report.
- **Quotations:** Lost needs a reason. Open quotations get a "valid until" date (default 14 days); past it they show "Expired". Won quotations should carry the ERP sales order number.
- **ERP customers are classified once:** Dealer, Direct customer, or Internal. The choice is remembered by customer code on every later import.
- **Targets:** per salesperson (measured by Won quotations that month) or per dealer (ERP sales of that month; Won quotations if no ERP month is loaded).
- **Sample return:** enter the cost of one full set (Samples → Stock → Unit cost). Dashboard shows spend, dealer sales, return multiple and days from first sample to first order.
- **Monthly ERP sheets:** name periods like 2026-11. With two or more periods the Dashboard shows the trend and the biggest risers and fallers.
- **Duplicates:** adding a dealer with a very similar name asks for confirmation; "Possible duplicate" appears in the tidy-up filters.

## Database changes
v6 adds `dealer_sales.direct` and the `targets` table. Re-run `supabase.sql`.

## Importing the ERP CSV
Dealers → Sales → Import CSV accepts the ERP export as it comes (UTF-16 or UTF-8, with unquoted amounts such as `PKR 175,450.0000`). Needed columns: Customer Name and Total Sales Order; also used: Customer Code, Sales Order, Gross Profit, Total Open OR. Customers already classified (matched by customer code) keep their dealer; "Nord Home…" accounts are marked Internal; other names are matched to dealers by name and marked "check" until you confirm them.
"Load sales from your sheet" loads the same 117 customers pre-matched to your dealers, and keeps links you already confirmed.

## Version 7: lead temperature and activity
- **Lead temperature** (Hot / Warm / Cold) is on every visit. Filter visits by it; the daily report tags Hot leads; the main Dashboard lists "Hot leads still open".
- **Dealers list** shows, per dealer, the number of follow-ups (and how many in the last 30 days) plus the last remark. Sort by most / fewest follow-ups.
- **Dealers → Activity** is the follow-up report: pick Today / 7 / 30 / 90 days / This month / All time / Custom dates; filter by owner and tier; see follow-ups per dealer (calls, WhatsApp, visits), all-time count, last contact, last remark, next follow-up and sales. "Not contacted" shows who got no follow-up in the range. Download as CSV. Notes are not counted as follow-ups.
- **Dealer card** shows the last remark at the top, and the history can be filtered (All / 30 / 90 days, by kind) with a count and average gap between contacts.

## v8 screens (replaces the old tab list)
| Screen | What it holds | Old place |
|---|---|---|
| Today | follow-ups due, hot leads, samples, quotes to chase | new |
| Dealers | Dealers, To do, Samples, Catalog; dealer page | Dealers |
| Leads & quotes | Visits, Quotations | Visits, Quotations |
| Reports | Overview, Daily report, Dealers, Follow-up activity, ERP sales | Dashboard, Daily report, Dealer tabs |
Old links such as #dashboard, #visits, #quotes still work. Key = top dealers (first 80% of sales, every 14 days), Regular = other dealers with sales (30 days), Prospect = no sales yet (60 days).
