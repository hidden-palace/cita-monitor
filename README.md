# Cita Monitor

A local Windows monitor for checking Spain ICP appointment availability at a respectful 15-minute interval.

It follows the configured Barcelona fingerprint appointment flow, reads the final availability message, and can send a Telegram alert when availability changes from closed to open.

It does not book appointments, select appointment slots, bypass CAPTCHA, bypass queues, or evade website protections.

## Developer commands

```powershell
npm install
npm test
npm run check:once
npm start
```

The dashboard opens at:

```text
http://127.0.0.1:3327
```

## Private files

These files are intentionally excluded from Git:

- `config/applicants.json`
- `.env`
- `node_modules/`
- `data/`

The repository contains only a fake applicant template. The real applicant configuration must be supplied privately and placed at `config/applicants.json`.

## Configuration

The template is `config/applicants.sample.json`. The private live configuration is `config/applicants.json`.

The default configuration:

- checks Barcelona;
- selects the first available office;
- selects the `TOMA DE HUELLAS` procedure;
- uses the no-Cl@ve route;
- checks every 15 minutes;
- opens Chrome visibly during the initial validation.

Unexpected pages, network failures, CAPTCHA, and expired sessions are not treated as appointment availability.

## Telegram alerts

Telegram is configured locally through `.env`, which is excluded from Git. The monitor sends one notification when the status changes to open and does not repeat the same alert every 15 minutes while it remains open.

## Tests

```powershell
npm test
```

The tests cover the important closed-page wording that also mentions separate Cl@ve availability, positive availability text, blocked pages, and unexpected error pages.
