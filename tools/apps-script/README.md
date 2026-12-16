# Request form → your Gmail (Google Apps Script)

The "Send to his inbox" button in 06 Request posts to this script, which emails the request to you from your own
Gmail account. Until the URL is set (step 5), the button is hidden and the form only offers "Open in my mail app" and "Copy text".

1. Go to https://script.google.com, signed in to the Gmail account that should receive requests, and click **New project**.
2. Delete the sample code, paste all of `Code.gs` from this folder, and save (Ctrl+S).
3. Click **Deploy → New deployment**. Under "Select type" (gear icon) choose **Web app**. Set **Execute as: Me** and
   **Who has access: Anyone**, then click **Deploy**.
4. Authorize when asked: pick your account, then **Advanced → Go to (project name) (unsafe) → Allow**.
   (Google shows this warning for every script you write yourself.)
5. Copy the **Web app URL** (it ends in `/exec`) and paste it into `site/src/_data/request.json` → `"send"` → `"url"`.
   Rebuild (`npm run build`) and the Send button appears.

If you change `Code.gs` later, use **Deploy → Manage deployments → Edit → Version: New version**, so the URL stays the same.
