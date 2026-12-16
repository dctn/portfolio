/**
 * Portfolio request form → your own Gmail.
 * Deploy: Deploy → New deployment → Web app · Execute as: Me · Who has access: Anyone.
 * The site POSTs name, email, subject, message (+ a hidden botcheck field) to the Web app URL.
 * Mail is sent from your account to TO only; the visitor's address is used as Reply-To, never as a recipient.
 */
const TO = 'h.maheswara30@gmail.com';
const MAX_PER_HOUR = 20;   // simple flood guard (Gmail's own limit is about 100 emails a day)

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (p.botcheck) return out({ ok: true });                    // bots tick the hidden box: pretend success, send nothing

  const name = clip(p.name, 120);
  const email = clip(p.email, 200);
  const message = clip(p.message, 10000);
  const subject = clip(p.subject, 200) || ('Portfolio request from ' + name);
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return out({ ok: false, error: 'missing fields' });

  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('sent') || 0);
  if (n >= MAX_PER_HOUR) return out({ ok: false, error: 'busy' });
  cache.put('sent', String(n + 1), 3600);

  MailApp.sendEmail({ to: TO, subject: subject, body: message, replyTo: email, name: 'Portfolio request' });
  return out({ ok: true });
}

function doGet() { return out({ ok: true, service: 'portfolio-form' }); }

function clip(v, n) { return String(v || '').trim().slice(0, n); }
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
