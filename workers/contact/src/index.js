// Receives the contact form and emails it to Krescent, in the same format
// Contact Form 7 used, so her inbox looks the same as before.

const TO = 'studio@krescentcarasso.com';
const FROM = { email: 'studio@krescentcarasso.com', name: 'Krescent Carasso Contact Form' };

// Sites allowed to post here: the live site, Cloudflare Pages previews, and
// the local dev server.
const ALLOWED = [
  /^https:\/\/(www\.)?krescentcarasso\.com$/,
  /^https:\/\/([a-z0-9-]+\.)?krescentcarasso-wordpress-theme\.pages\.dev$/,
  /^http:\/\/localhost:4200$/,
];

const LIMITS = { name: 200, email: 254, subject: 300, message: 10000 };

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '';
    const cors = ALLOWED.some(re => re.test(origin))
      ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
      : {};
    const reply = (status, message) =>
      Response.json({ ok: status === 200, message }, { status, headers: cors });

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' },
      });
    }
    if (request.method !== 'POST') return reply(405, 'Method not allowed.');
    if (!cors['Access-Control-Allow-Origin']) return reply(403, 'Forbidden.');

    let form;
    try {
      form = Object.fromEntries(await request.formData());
    } catch {
      return reply(400, 'One or more fields have an error. Please check and try again.');
    }
    // A field real visitors never see. Bots fill it in; pretend it worked.
    if (form.website) return reply(200, 'Thank you for your message. It has been sent.');

    const f = Object.fromEntries(Object.keys(LIMITS).map(k => [k, String(form[k] ?? '').trim()]));
    const valid = f.name && f.message && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)
      && Object.entries(LIMITS).every(([k, max]) => f[k].length <= max);
    if (!valid) return reply(400, 'One or more fields have an error. Please check and try again.');

    try {
      await env.EMAIL.send({
        to: TO,
        from: FROM,
        replyTo: { email: f.email, name: f.name.replace(/[\r\n"]/g, ' ') },
        subject: `Contact Form "${f.subject.replace(/[\r\n]/g, ' ')}"`,
        text: `From: ${f.name} <${f.email}>\nSubject: ${f.subject}\n\nMessage Body:\n${f.message}\n\n-- \nThis e-mail was sent from a contact form on Krescent Carasso (https://krescentcarasso.com)\n`,
      });
    } catch (e) {
      console.error('send failed', e.code, e.message);
      return reply(502, 'There was an error trying to send your message. Please try again later.');
    }
    return reply(200, 'Thank you for your message. It has been sent.');
  },
};
