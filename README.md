# Nord Home Sales Desk

Walk-in visit log, dashboard with charts, daily report for management, and the quotation maker, in one app with a proper sign-in.
Data is saved in Supabase, so everyone on the team sees the same visits and quotations.

## Set up (about 15 minutes)

### 1. Supabase
1. Create a project at supabase.com (free plan is enough).
2. **SQL Editor > New query**: paste the contents of `supabase.sql` and click **Run**. This creates the `visits` and `quotations` tables.
3. **Project Settings > API**: copy the **Project URL** and the **service_role** key (keep it secret).
4. **Authentication > Users > Add user > Create new user**: add an email and password for each person, and tick **Auto Confirm User**.
5. **Authentication > Sign In / Providers**: turn **off** "Allow new users to sign up", so only people you add can have accounts.

### 2. Vercel
1. Put this folder in a GitHub repo and import it in Vercel (**Add New > Project**). Leave all settings as they are.
2. Before deploying, open **Environment Variables** and add:
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your service_role key
3. Click **Deploy**.

### 3. First use
Sign in, open **Visits** and click **Load existing visits** once. This imports the 176 visits from your Excel sheet.

## View-only accounts (for management)
Everyone can add and edit by default. To make an account read-only (it can see the dashboard, reports, visits and quotations, and print or export them, but cannot change anything), run this in the Supabase SQL Editor, using that person's email:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"viewer"}'
where email = 'manager@example.com';
```
To make them an editor again, run the same with `'{"role":"editor"}'`. The person must sign out and in again.

## Dealers module

Dealers → four tabs: **Dealers** (list, search, filters, dealer card with history), **Follow-ups** (Overdue / Today / This week / Later / No date), **Samples** (to-be-sent queue, in transit, deliveries, dealers needing updates) and **Catalog** (sample codes).

- **Already running the app?** Re-run `supabase.sql` in the Supabase SQL Editor once (it only adds the 4 new tables). No new environment variables.
- First open of Dealers shows **Load existing dealers**, which imports your July sheet (50 dealers, follow-up dates, sample quantities, the 7 new codes). It is safe to click twice.
- Keeping samples updated: add every sample code under Catalog. Original set = tick "Original set". For each new launch add the codes with today's date; every dealer who got a full set earlier then appears under Samples → needs updating, and one click creates the dispatch.
- Logging a follow-up clears the due date unless you set a new one; dealer follow-ups and dispatches also appear on the Dashboard and in the daily report text.

## Version 3 additions

**Before you deploy, run the latest `supabase.sql` once** (Supabase → SQL Editor → paste → Run). It adds the stock table, a photo column for dispatches and a private storage bucket for receipts. It is safe to run again. Dealer saves will fail until it has been run. No new environment variables.

- **Quotation follow-ups.** Every open quotation has a follow-up date (default: 3 days after saving). They share the Dealers → Follow-ups queue and the dashboard list with dealers. Mark them Won or Lost, push +1 week or open the quote from there. You can also change the date in the Quotations list.
- **Dealer links.** A visit is linked to a dealer when its Dealer, Reference, Architect or Client text contains the dealer's name (5+ letters). A quotation is linked through the visit it was created from (the Quote button), otherwise by its client name. Each dealer card shows these visits and quotes.
- **Dealer performance.** The dealer list shows quote value, number of quotes and last order. Sort by quote value or by last order to find dealers who got samples but never ordered ("Has samples, no order yet" filter).
- **Sample stock.** Samples tab → Full-set stock. Enter the opening count once, add "Received" when new sets arrive and "Written off" for losses. Full-set dispatches reduce stock when marked Sent or Delivered; "To be sent" ones are counted as promised. Set a reorder level to get the warning on the dashboard and in the daily report.
- **Receipts.** In a dispatch you can attach a photo (compressed on the phone) or a PDF up to 2.5 MB. Open it later with the Receipt button.
- **Phone install.** Open the site on the phone, then Chrome menu → Add to Home screen (iPhone: Share → Add to Home Screen).
- **Tidy-up tools.** Dealers → the "Tidy up" card filters dealers with no owner, city, type or follow-up date. Use Edit and Save & next to fix them quickly, and "Schedule undated follow-ups" to spread dates over working days.
- **Long lists.** Dealers and visits show 50 / 100 at a time with a Show more button. If you pass several thousand records, the next step is server-side paging.

## Dealers: new layout (version 4)

**Run the latest `supabase.sql` once** (adds Outcome and Next step to follow-ups). Then redeploy.

- **Dealer list:** one row per dealer with stage, follow-up chip (overdue / today / date), samples, business, and Call, WhatsApp, Log and Edit buttons. Numbers beginning with 03 open WhatsApp with the 92 country code.
- **Dealer card:** four summary tiles (next follow-up, last contact, samples, business) and tabs: Follow-ups, Samples, Business, Details.
- **Follow-up form:** what happened (Call, WhatsApp, Visit, Sample, Order, Note), outcome (Interested, Needs samples, Quote requested, Will order, Ordered, No response, Not interested), note, next step, next date. Choosing an outcome suggests the next date; quick buttons set it too.
- **Follow-ups queue:** cards grouped Overdue / Today / Next 7 days / Later / No date, with filter chips, the last outcome and note, the planned next step, and a quick Log window.

## Discounts in quotations

Each item has a **Disc. %** (taken off that line, shown as "(Disc. 10%)" on the sheet). Under Charges, **Discount on total (%)** is taken off the items subtotal automatically, and **Additional discount (PKR)** is taken off after that. Order: items (with their discounts) − returns − total discount % − additional PKR discount + freight = total. The same maths is used in the editor, printed sheet, Excel download (live formulas), copied text, saved total and PDF import. Older quotations are unchanged.

## Import a quotation PDF

Quotations → **Import PDF**. Choose a Nord Home quotation PDF (made by this app or the original quotation maker). The client, contact, sales person, date, items, freight, discount, advance and terms are filled in so you can edit them and press Save. If the PDF total does not match the items, a warning is shown. If that quotation number is already saved you are asked whether to replace it or import it under the next free number. It only works on PDFs that contain real text (not scans or photos). The PDF reader (pdf.js, Apache licence) is in `public/vendor` and loads only when you use the button.

## Where things are
- `public/index.html`, `style.css`, `app.js`, `charts.js`, `quote.js` - the app (login, dashboard, report, visits, quotation maker).
- `public/logo.png` - the Nord Home logo, used on the login screen, sidebar, quotation and Excel export.
- `public/seed.json` - your existing visits (used by "Load existing visits"; you can delete it afterwards).
- `api/auth.js` - sign in and session refresh. `api/visits.js`, `api/quotations.js` - save and load data.
- `supabase.sql` - creates the tables.

## Notes
- The service_role key lives only in Vercel's environment variables. It is never sent to the browser, and the tables are locked so nobody can read them without signing in through the app.
- Forgot password: reset it in Supabase under Authentication > Users.
- Backups: "Download Excel (CSV)" on the Visits page exports every visit. Supabase can also export both tables.
- Standard terms and conditions for quotations are in `public/quote.js` (`var TERMS`).

## Version 5 (dealer sales, dealer links, dashboard)
1. **Re-run `supabase.sql`** in Supabase → SQL Editor (safe to run again). It adds `visits.dealer_id` and the `dealer_sales` table. Visits will not save until this is done.
2. Redeploy to Vercel (adds the `api/dealer-sales.js` route; 10 of 12 routes used on Hobby).
3. Dealers → **Dashboard** is the new first tab. Dealers → **Sales** → "Load sales from your sheet" loads the ERP customers; link each to a dealer with the dropdown. Later months: export the ERP report as CSV and use "Import CSV…".
4. Visit form and Quotation editor now have a dealer dropdown. Linked visits/quotes show on the dealer card.
5. Samples is split into sub-tabs: To be sent, Needs update, In transit / returns, Delivered, Stock.

## Version 6 (business rules)
1. **Re-run `supabase.sql`** (adds `dealer_sales.direct` and the `targets` table) and redeploy. 11 of 12 routes used on Vercel Hobby.
2. Read `PROJECT_GUIDE.md` → "Business rules" for stages, tiers, targets, quotation rules.

## Version 7
Re-run `supabase.sql` once more (adds `visits.temp`), then redeploy. New: lead temperature on visits, follow-up counts and last remarks on dealers, Dealers → Activity report with date filters.

## v8 – simpler layout (no database changes)
Four screens instead of five tabs: **Today**, **Dealers**, **Leads & quotes**, **Reports**, plus a gold **+ Add** button (new visit, log a follow-up, new quotation, send samples). On phones the same four screens sit in a bottom bar with a round + in the middle.
- Today: what is due now, hot leads, quotes and samples. Pick a salesperson to see only their work.
- Dealers: Dealers, To do (follow-ups), Samples, Catalog. A dealer now opens as a full page with a Back button.
- Leads & quotes: Visits and Quotations side by side, with a one-line pipeline.
- Reports: Overview, Daily report, Dealers, Follow-up activity, ERP sales.
- Visit form: only the basics show first; tap "More details" for date, area, reference, architect and products. Lead temperature is one tap (Hot / Warm / Cold).
- Dealer tiers are now called Key, Regular and Prospect.
Just redeploy; no need to re-run the SQL if you ran v7's.

## v8.1 – Follow-ups page
Dealers → **Follow-ups** is now a working page: search a dealer, log the conversation right there (call / WhatsApp / visit, outcome, note, next date), see ongoing follow-ups grouped Overdue / Today / Next 7 days / Later / No date, and a feed of recent conversations. The **+ Add → Log a conversation** button opens it. No database changes.
