# AutoPrint

Mobile-first self-service printing for a shop counter.

A customer scans the shop QR, uploads a PDF/JPG/PNG, chooses print options, pays with UPI through Razorpay, and a Windows Print Agent prints the job automatically. The shop owner manages printers, paper, rates, cleanup, and failed/refund-flagged jobs from an admin dashboard.

## Features

- No customer login or app. A secure browser session is created automatically.
- Direct private upload to Cloudinary with server-side validation and PDF page counting.
- Live server-side price calculation, A4/A3, B&W/color, copies, page ranges, single/duplex.
- Atomic paper reservation before payment so multiple customers cannot overbook paper.
- Razorpay checkout restricted to UPI. Payment is confirmed only by a verified webhook.
- Automatic job dispatch to a Windows Print Agent with SumatraPDF.
- Print claim tokens, stale-job recovery, and idempotent result reporting.
- Customer live status page, success animation, and optional file deletion after printing.
- Hinglish default UI with English and Hindi language switcher.
- Admin dashboard for printers, paper refill/correction, rates, agent status, auto-delete setting, today's income, and refund flags.
- Private files, expiration, automatic cleanup, and delete-on-demand.

## Architecture

```text
Customer phone
  |-- Next.js UI (Vercel)
  |-- direct signed private upload ---> Cloudinary
  |-- Next.js API ---------------------> MongoDB Atlas
  |-- Razorpay Checkout
  |-- Razorpay webhook --------------> /api/payments/webhook
  |-- status polling ----------------> /api/orders/:id/status

Shop Windows PC
  |-- Print Agent --poll/heartbeat---> /api/agent/*
  |-- signed temporary download <---- Cloudinary
  |-- SumatraPDF silent print ------> Windows printer spooler

Admin browser
  |-- /admin ------------------------> protected admin APIs
```

## Tech stack

- Next.js 15 App Router, React 19, TypeScript
- Tailwind CSS 3
- MongoDB Atlas + Mongoose
- Cloudinary private assets
- Razorpay Orders API, Checkout, webhooks
- Node.js Print Agent (TypeScript) + SumatraPDF

## Requirements

- Node.js 20 or newer
- MongoDB Atlas database
- Cloudinary account
- Razorpay account (test mode first)
- Windows shop PC with the printer driver installed
- SumatraPDF installed on the shop PC

## 1. Install

```powershell
npm install
```

This also copies the PDF.js worker from `node_modules` into `public/pdf.worker.min.mjs` via `postinstall`.

## 2. Environment

Copy `.env.example` to `.env` and fill it in.

```powershell
Copy-Item .env.example .env
```

Required root variables:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `CLOUDINARY_FOLDER` | Private upload folder, default `autoprint` |
| `RAZORPAY_KEY_ID` | Razorpay key ID (`rzp_test_...` in test mode) |
| `RAZORPAY_KEY_SECRET` | Razorpay key secret |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook secret, not the API key secret |
| `AGENT_API_KEY` | Long random secret shared with the Print Agent |
| `ADMIN_PASSWORD_HASH` | bcrypt hash of the admin password |
| `ADMIN_SESSION_SECRET` | Long random secret for signed admin cookies |
| `CRON_SECRET` | Secret for `/api/cron/cleanup` |

Optional:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_APP_NAME` | Brand name shown in checkout, default `AutoPrint` |
| `NEXT_PUBLIC_APP_URL` | Public shop URL for documentation/QR |
| `SHOP_TIMEZONE_OFFSET_MINUTES` | Shop UTC offset, default `330` for IST |

Generate the admin password hash:

```powershell
node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 12))" "YOUR_ADMIN_PASSWORD"
```

Generate random secrets with Node:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Secrets intentionally stay in environment variables. The admin dashboard shows whether Razorpay and Cloudinary are configured, but does not expose or store secrets in the database.

## 3. MongoDB Atlas

1. Create a free cluster.
2. Create a database user.
3. Allow network access. Vercel uses dynamic IPs, so allow `0.0.0.0/0` or use an appropriate private networking setup.
4. Copy the connection string into `MONGODB_URI`. A database name such as `autoprint` is included in the example.

Collections are created automatically.

## 4. Cloudinary

1. Create a Cloudinary account and copy cloud name, API key, and API secret into `.env`.
2. Enable PDF delivery in Cloudinary settings. This is required for private PDF downloads and server-side page counting. The setting is usually named **Allow delivery of PDF and ZIP files**.
3. Do not create an unsigned upload preset. The app signs private uploads on the server.
4. Keep `CLOUDINARY_FOLDER` as a dedicated folder, for example `autoprint`.

Uploads are stored as private assets under `CLOUDINARY_FOLDER/<customer-session-id>`. The app validates the asset format, size, private type, and page count after upload. The agent receives short-lived signed download URLs.

## 5. Razorpay

1. Start in test mode and copy `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. Deploy the app or expose local development with an HTTPS tunnel.
3. Create a webhook in the Razorpay dashboard:
   - URL: `https://YOUR_DOMAIN/api/payments/webhook`
   - Secret: generate a separate random value and set it as `RAZORPAY_WEBHOOK_SECRET`
   - Events: `payment.captured`, `payment.failed`, `order.paid`
4. Keep test mode enabled until an end-to-end test succeeds.

The customer's browser never marks an order paid. Only a valid webhook signature confirms payment. The server also checks the paid amount and currency.

Razorpay checkout is configured for UPI only. On mobile the UPI app opens directly; on desktop Razorpay shows a QR code.

For local webhook testing, run the app and use an HTTPS tunnel:

```powershell
npx localtunnel --port 3000
# or use ngrok, Cloudflare Tunnel, etc.
```

Then set the Razorpay webhook URL to the tunnel URL.

## 6. Run locally

```powershell
npm run dev
```

Open `http://localhost:3000`. Admin login is at `http://localhost:3000/admin/login`.

Production build:

```powershell
npm run typecheck
npm run lint
npm run build
npm start
```

## 7. Deploy to Vercel

1. Import the repository into Vercel.
2. Add every root environment variable.
3. Deploy.
4. Set the production Razorpay webhook URL.
5. Add the production domain to `NEXT_PUBLIC_APP_URL`.

`vercel.json` schedules `/api/cron/cleanup` hourly. Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` when `CRON_SECRET` exists.

If the Vercel plan does not allow hourly cron, use an external scheduler such as cron-job.org to call:

```text
GET https://YOUR_DOMAIN/api/cron/cleanup
Authorization: Bearer YOUR_CRON_SECRET
```

Run it at least hourly.

## 8. Admin setup

1. Sign in at `/admin/login` with the password whose hash is in `ADMIN_PASSWORD_HASH`.
2. Start the Print Agent on the shop PC.
3. Wait for the heartbeat and detected Windows printers to appear in **Shop setup**.
4. Click **Add Printer** and choose the detected Windows printer.
5. Set display name, B&W/color, A4/A3, B&W rate, color rate, duplex extra, starting paper count, and low-paper alert limit.
6. Repeat for each printer.
7. Set the file auto-delete period: 1, 6, or 24 hours.
8. Keep the shop PC awake and online while the shop is open.

Printer low-paper warnings only appear in the admin dashboard. Customers see a generic "option not available" message, never internal stock details.

## 9. Windows Print Agent

The agent is in `agent/`. It is a separate Node process and is not deployed to Vercel.

### Install SumatraPDF

Install SumatraPDF on the shop PC. Confirm the executable path, usually:

```text
C:\Program Files\SumatraPDF\SumatraPDF.exe
```

List Windows printer names:

```powershell
& "C:\Program Files\SumatraPDF\SumatraPDF.exe" -list-printers
```

The printer name must match exactly what Windows reports. The admin dashboard can show detected names after the agent starts.

### Configure and start

```powershell
cd agent
Copy-Item .env.example .env
notepad .env
npm install
npm run build
npm start
```

Agent `.env`:

| Variable | Purpose |
| --- | --- |
| `API_BASE_URL` | Deployed app URL, no trailing slash |
| `AGENT_API_KEY` | Same value as the web app |
| `SUMATRA_PATH` | Full path to `SumatraPDF.exe` |
| `POLL_INTERVAL_MS` | Poll interval, default 3000, minimum 2000 |
| `TEMP_DIR` | Optional temp folder |

The agent:

- sends a heartbeat with detected Windows printers every 10 seconds;
- extends the active job's print lease while a long job is printing;
- refreshes the printer list every 60 seconds;
- claims one paid job at a time;
- downloads the private file from a signed URL;
- converts JPG/PNG to a single-page PDF;
- prints with SumatraPDF using paper size, copies, page range, color/monochrome, and duplex settings;
- posts success or failure with the job's claim token;
- removes the local temporary file after each job.

### Start automatically with Task Scheduler

Create a task that runs at shop-user logon:

- Program: full path to `node.exe`
- Arguments: `dist\index.js`
- Start in: full path to the `agent` folder
- Run only when the shop user is logged on so the user's printer access is available
- Restart the task if it fails

Disable Windows sleep while the shop is open. Use a wired/reliable internet connection.

## 10. Shop QR

Generate a QR code that points to the deployed shop URL, for example:

```text
https://print.yourshop.com
```

Print and place it at the counter. Do not encode the admin URL.

Anyone on the shop Wi-Fi can use the public URL, but files are protected by the private Cloudinary asset type, session ownership, and short-lived agent download URLs. Payment is still required before printing.

## 11. Customer flow

1. Scan QR and open the shop URL.
2. Upload PDF/JPG/PNG (max 25 MB, max 500 PDF pages).
3. The server validates and counts pages.
4. Choose available paper size, color mode, copies, page range, and duplex.
5. See the server-calculated price.
6. Pay through Razorpay UPI.
7. The webhook confirms payment and queues the print.
8. The agent prints and reports the result.
9. The status page shows printing, done, or failed.
10. The customer may delete the file after a terminal print state.

## 12. Pricing rules

- Rate is taken from the selected printer.
- `ratePerPage = B&W rate or color rate + duplex extra when duplex is selected`
- `amount = ratePerPage × pagesToPrint × copies`
- Paper used:
  - single side: `pagesToPrint × copies`
  - duplex: `ceil(pagesToPrint / 2) × copies`
- Duplex is long-edge binding.
- Minimum payable amount is ₹1.
- All money is calculated in paise on the server.

Duplicate page numbers in a custom range are counted once. Page number validation is against the actual PDF page count.

## 13. File lifecycle and privacy

- Files are Cloudinary private assets, never public URLs.
- Agent downloads use URLs valid for 15 minutes.
- Unpaid orders expire after 30 minutes; their paper reservation is released and the order is marked failed.
- Paid files expire after the admin-selected period (1/6/24 hours).
- The hourly cleanup job:
  - requeues stale printing jobs;
  - cancels stale pending payments;
  - flags paid jobs that expired before successful printing for refund;
  - deletes expired order assets;
  - deletes orphaned upload records and Cloudinary assets older than the auto-delete window.
- A customer can delete the file immediately only after printing is done or failed.
- The order record remains after file deletion.
- Application logs do not contain file contents.

## 14. API routes

Public/customer:

```text
POST /api/upload                 request signed private upload
POST /api/upload/complete        validate upload and count pages
GET  /api/options                available paper sizes and color modes
POST /api/quote                  live server-side price
POST /api/orders                 reserve paper, create Razorpay order
GET  /api/orders/:id/status      session-owned order status
DELETE /api/orders/:id/file      delete file after terminal print state
POST /api/payments/webhook       Razorpay webhook
```

Agent:

```text
POST /api/agent/heartbeat
GET  /api/agent/jobs
POST /api/agent/jobs/:id/result
```

Admin:

```text
POST  /api/admin/login
POST  /api/admin/logout
GET   /api/admin/session
GET   /api/admin/printers
POST  /api/admin/printers
PATCH /api/admin/printers/:id
DELETE /api/admin/printers/:id
POST  /api/admin/printers/:id/paper
GET   /api/admin/settings
PATCH /api/admin/settings
GET   /api/admin/summary
PATCH /api/admin/orders/:id
```

Scheduled:

```text
GET|POST /api/cron/cleanup
```

Agent and cron endpoints require server-side secrets. Admin endpoints require a signed admin session cookie.

## 15. Security notes

- Razorpay amount is recomputed on the server and confirmed by webhook HMAC.
- Webhook amount and currency must match the order.
- Paper is reserved atomically before creating the payment order.
- Print jobs use a per-claim token. Stale agents cannot complete a job claimed by another agent.
- Files use private Cloudinary assets and signed downloads.
- Admin secrets and payment secrets are environment variables, not database fields.
- Admin cookies are HTTP-only, same-site strict, and signed with an HMAC.
- Customer sessions are HTTP-only cookies.
- Upload, quote, order, login, and admin endpoints have rate limits.
- Rate limiting is in-memory per server instance. For multi-instance high traffic, use a shared store such as Redis.
- Payment is UPI-only. Cards, netbanking, wallets, pay-later, and EMI are disabled in checkout.

## 16. Collections

- `orders`: customer order, payment, print state, paper use, refund flag, cleanup state.
- `printers`: Windows printer mapping, rates, paper remaining, reserved pages, alert limit, activity.
- `settings`: auto-delete hours, agent heartbeat, detected printers, scanner placeholder.
- `uploads`: temporary upload records used to validate and clean files.

## 17. Testing checklist

Before going live:

1. Upload a PDF, a JPG, and a PNG. Check page counts and previews.
2. Test page ranges including `1-3, 5`, duplicates, out-of-range pages, and empty input.
3. Test A4/A3, B&W/color, 1 and multiple copies, single and duplex.
4. Confirm the displayed amount equals the Razorpay amount.
5. Complete a test UPI payment. Confirm the webhook queues the print and the agent prints it.
6. Fail or dismiss a payment. Confirm no print job is created as paid.
7. Let a pending order expire and confirm the paper reservation is released.
8. Disable the agent and confirm the admin shows offline.
9. Delete the file from the customer status page after printing.
10. Run cleanup manually and check the counts.
11. Resend a webhook from Razorpay and confirm it is idempotent.
12. Confirm low paper never appears in the customer UI.

Manual cleanup test:

```powershell
Invoke-RestMethod `
  -Uri "https://YOUR_DOMAIN/api/cron/cleanup" `
  -Headers @{ Authorization = "Bearer YOUR_CRON_SECRET" }
```

## 18. Troubleshooting

**PDF upload says delivery disabled**

Enable PDF/ZIP delivery in Cloudinary. Private PDF page counting downloads the PDF through a signed URL.

**Razorpay payment succeeds but order stays pending**

Check the Razorpay webhook URL, webhook secret, and event subscriptions. View webhook delivery logs in Razorpay. The browser cannot confirm payment by itself.

**Agent shows offline**

Check that the agent process is running, `API_BASE_URL` is correct, and `AGENT_API_KEY` matches the web app. The admin heartbeat timeout is 90 seconds.

**Agent detects no printers**

Run `Get-Printer` in PowerShell as the same Windows user that runs the agent. Install the printer driver for that user.

**Printing fails**

Confirm the exact Windows printer name, SumatraPDF path, driver, and paper size. Check that the printer supports the requested color and duplex mode. The agent reports the failure to the order and admin dashboard.

**Files remain after the auto-delete period**

Check the cron secret and schedule, and inspect the cleanup response counts. The cleanup job processes records in batches, so a large backlog can take more than one run.

**Upload fails in Cloudinary**

Check cloud name/API key/API secret, signed upload support, allowed formats, and the 25 MB max file size.

## 19. Known limitations

- The Print Agent is Windows-only.
- Only UPI through Razorpay is enabled.
- Refunds are flagged for manual action; money is not auto-refunded.
- No scanner integration yet; the dashboard only shows a placeholder.
- Page preview shows only the first PDF page.
- No portrait/landscape selection; the PDF's own orientation is used, and images are fitted to the selected paper.
- Actual print quality and supported options depend on the printer driver and hardware.
- In-memory rate limiting is not shared across server instances.
- Vercel Hobby cron limitations may require an external scheduler.
- If the agent loses network after a job reaches the Windows spooler and cannot report the result before the 20-minute stale timeout, the job can be reprinted. Keep the shop connection stable.

## Project structure

```text
app/                 Next.js pages and API routes
components/          Customer and admin UI
lib/                 DB, auth, pricing, Cloudinary, Razorpay, models
agent/               Windows Print Agent
scripts/             PDF.js worker copy script
public/              Public assets, generated PDF worker
vercel.json          Hourly cleanup cron
.env.example         Root environment template
```
