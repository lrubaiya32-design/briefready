# Vercel: optional settings

Nothing here is required for the live site to work. The production site is public and uses the `GEMINI_API_KEY` that is already set.

## 1. (Optional) Make preview deployments testable

Preview deployments (one per branch, such as `polish`) ask for a Vercel login. This is Vercel's **Deployment Protection**, and it is a good default. It only means previews cannot be checked by scripts or by people without a Vercel account.

If you want judges or teammates to open previews:

1. Open the project on vercel.com → **Settings** → **Deployment Protection**.
2. Under **Vercel Authentication**, choose **Only Production Deployments** or turn it off.
   Or keep it on and create a **Protection Bypass for Automation** secret for scripts. Do not put that secret in the code.

## 2. Check the key is set for Production

**Settings** → **Environment Variables**: `GEMINI_API_KEY` should be set for **Production** (and Preview, if previews should use the real AI). Without it the site still works in demo mode.

No new services, keys or paid features are needed.
