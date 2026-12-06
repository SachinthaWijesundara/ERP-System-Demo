# Immense Home ERP (demo)

A demo ERP for **Immense Home**, an interior studio with branches in Matara and Nugegoda. It covers the whole job, from the first enquiry to the final payment, plus the showroom counter, stock, invoices and staff. It's built with React and Vite and runs entirely in the browser. Data is kept in the browser's local storage, so there's no server or database.

## Run it

```bash
npm install
npm run dev
```

Then open the address Vite prints (usually http://localhost:5173).

To build a production copy, run `npm run build` (output goes to `dist/`).

## Sign in

Accounts are made by the admin in **User settings**. The demo comes with these:

| Role | Username | Password |
| --- | --- | --- |
| Admin / owner | `admin` | `Admin@2026` |
| Manager | `dilshan` | `Manager@2026` |
| Sales | `ishara`, `kavindu` | `Sales@2026` |
| Designer | `nimali`, `tharushi` | `Design@2026` |
| Storekeeper | `pradeep`, `roshan` | `Store@2026` |

Each person sees only the pages and actions their role allows.

## What's in it

**Overview**
- **Dashboard:** a welcome banner, today's figures and shortcuts, shaped by the role of whoever is signed in.
- **Reports:** sales, money owed both ways, and the costing and profit on each job. Reports can be exported. Only the admin sees these unless a role is given access.

**Sales**
- **Jobs:** one place for each job from first call to handover:
  - New enquiry, then a site visit (booking, rooms, measurements, photos, the client's brief and signature).
  - Design and materials.
  - Quote, advance payment, then materials, installation and handover.
  - Final payment.
  - A job can be marked lost and reopened later.

  See [docs/job-flow.png](docs/job-flow.png).
- **Clients:** contact details, sites, balances and payment history.
- **Quotations:** made from a job, with discounts, cost and margin per line. Can be sent, approved or rejected, and saved as a PDF.
- **POS:** counter sales for walk-in showroom customers, with PDF receipts and an end-of-day cash-up.

**Operations**
- **Inventory:** stock by branch, low-stock alerts and stock movements.
- **Invoices & payments:** advance and final invoices and payments. Invoices can be saved as a PDF.

**Team and admin**
- **Staff:** everyone in the studio, by role and branch.
- **User settings:** staff accounts, and roles with permissions you can turn on or off.

## Pictures

- **Products:** add a photo in Edit item. It shows in Inventory and on the POS tiles.
- **Staff and clients:** add a profile photo (or a logo for a client). It replaces their initials.
- **Jobs:** photos from site visits, installation and handover show as a thumbnail in the job list and as a cover photo on the job.
- **Sign-in page and dashboard banner:** these show a drawn room by default. To use your own photos, add `public/photos/sign-in.jpg` and `public/photos/banner.jpg` (see [public/photos/README.txt](public/photos/README.txt)).

Photos are shrunk automatically and saved with the record.

## Phone use

On a phone, the menu moves to a bar along the bottom of the screen, and pages, tables and forms are sized to fit.

## Project layout

```
src/
  auth/        sign-in, roles and permissions
  dashboard/   dashboard figures and charts
  jobs/        the job workflow (visits, design, quotes, work, handover)
  clients/  quotations/  pos/  inventory/  invoices/  staff/  settings/  reports/
  components/  shared pieces (sidebar, page header, photos, modals)
  data/        demo data and the store kept in local storage
  pages/       one page per menu item
docs/          diagrams of the job flow, access and connections
```

## Resetting the demo

All changes are saved in this browser. To go back to the original demo data, sign in as the admin and use **Reset demo data** in User settings.
