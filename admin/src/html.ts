export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function layout(title: string, body: string, opts?: { authed?: boolean; flash?: string; wide?: boolean }): string {
  const nav = opts?.authed
    ? `<nav><a href="/">Orgs</a> <a href="/?type=person">People</a> <a href="/?type=geo">Geography</a> <a href="/org/new">Add org</a> <a href="/person/new">Add person</a> <form class="inline" method="post" action="/logout"><button type="submit">Log out</button></form></nav>`
    : "";
  const flash = opts?.flash ? `<p class="flash">${esc(opts.flash)}</p>` : "";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${esc(title)} · Dex admin</title>
  <style>
    :root { color-scheme: light; --fg:#122; --muted:#456; --line:#c9d2d8; --bg:#f7f8f6; --card:#fff; --acc:#0b5; --danger:#b20; }
    * { box-sizing: border-box; }
    body { margin:0; font: 16px/1.45 system-ui, sans-serif; color:var(--fg); background:var(--bg); }
    header, main { max-width: 52rem; margin: 0 auto; padding: 1rem; }
    header { display:flex; justify-content:space-between; align-items:center; gap:1rem; border-bottom:1px solid var(--line); }
    header h1 { font-size:1.1rem; margin:0; }
    header h1 a { color:inherit; text-decoration:none; }
    nav { display:flex; gap:.75rem; align-items:center; flex-wrap:wrap; }
    a { color:#064; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:1rem; margin:1rem 0; }
    label { display:block; font-weight:600; margin:.7rem 0 .2rem; }
    input, select, textarea { width:100%; max-width:100%; padding:.55rem .6rem; font:inherit; border:1px solid var(--line); border-radius:8px; background:#fff; }
    textarea { min-height:4.5rem; }
    button, .btn { display:inline-block; padding:.5rem .9rem; font:inherit; border:0; border-radius:8px; background:#123; color:#fff; cursor:pointer; text-decoration:none; }
    button.secondary, a.btn.secondary { background:#445; }
    button.danger { background:var(--danger); }
    .row { display:flex; gap:.6rem; flex-wrap:wrap; align-items:flex-end; }
    .row > * { flex:1 1 8rem; }
    .muted { color:var(--muted); font-size:.92rem; }
    table { width:100%; border-collapse:collapse; }
    th, td { text-align:left; padding:.35rem .4rem; border-bottom:1px solid var(--line); vertical-align:top; }
    .flash { background:#e8f8ee; border:1px solid #bde; padding:.6rem .8rem; border-radius:8px; }
    .err { background:#fdeeee; border:1px solid #eab; padding:.6rem .8rem; border-radius:8px; color:#600; }
    form.inline { display:inline; }
    .retired { color:var(--danger); font-weight:600; }
    .active { color:#086; font-weight:600; }
    .mono { font-family: ui-monospace, monospace; font-size:.86rem; }
    body.wide header, body.wide main { max-width: 96rem; }
    .countbar { display:flex; justify-content:space-between; gap:.75rem; flex-wrap:wrap; align-items:baseline; padding:.55rem 0; }
    .catalog-layout { display:flex; align-items:flex-start; gap:1rem; }
    .filters { flex: 0 0 16rem; background:var(--card); border:1px solid var(--line); border-radius:10px; padding:.85rem; }
    .filters form { margin:0; }
    .table-scroll { flex:1 1 auto; min-width:0; overflow-x:auto; background:var(--card); border:1px solid var(--line); border-radius:10px; }
    table.catalog { min-width:52rem; margin:0; }
    table.catalog th, table.catalog td { white-space:nowrap; }
    table.catalog th a { text-decoration:none; }
    .flt-toggle { position:absolute; opacity:0; pointer-events:none; }
    .flt-btn { display:none; margin:.4rem 0 .6rem; padding:.5rem .9rem; border-radius:8px; background:#123; color:#fff; cursor:pointer; }
    .actions { display:flex; gap:.6rem; flex-wrap:wrap; align-items:center; }
    .detail-head h2 { margin:.35rem 0 .2rem; font-size:1.35rem; }
    .card h2 { font-size:1.05rem; margin:0 0 .6rem; }
    table.fields th { width:11rem; font-weight:600; color:var(--muted); }
    table.fields td { word-break:break-word; }
    table.keep { min-width:36rem; }
    table.keep td, table.keep a { overflow-wrap:anywhere; }
    dl.kv { display:grid; grid-template-columns:11rem 1fr; gap:.25rem .75rem; margin:0; }
    dl.kv dt { font-weight:600; color:var(--muted); }
    dl.kv dd { margin:0; word-break:break-word; }
    pre.meta, .desc { margin:0; white-space:pre-wrap; word-break:break-word; }
    ul.rels { margin:.4rem 0 0; padding-left:1.2rem; }
    ul.rels li { margin:.15rem 0; }
    @media (max-width: 800px) {
      .flt-btn { display:inline-block; }
      .catalog-layout { display:block; }
      .filters { display:none; margin-bottom:.75rem; }
      .flt-toggle:checked ~ .catalog-layout .filters { display:block; }
    }
    @media (max-width: 640px) {
      header, main { padding:.75rem; }
      th:nth-child(n+4), td:nth-child(n+4) { display:none; }
      table.catalog th:nth-child(n+4), table.catalog td:nth-child(n+4) { display:table-cell; }
      table.keep { min-width:0; }
      table.keep thead { display:none; }
      table.keep, table.keep tbody, table.keep tr, table.keep td, table.keep td:nth-child(n+4) { display:block; width:auto; }
      table.keep tr { padding:.35rem 0; }
      table.keep td { border-bottom:0; padding:.12rem 0; }
      table.keep td::before { content:attr(data-label); display:block; font-weight:600; color:var(--muted); font-size:.85rem; }
      table.fields, table.fields tbody, table.fields tr, table.fields th, table.fields td { display:block; width:auto; }
      table.fields th { border-bottom:0; padding-bottom:0; }
      table.fields td { padding-top:0; }
      dl.kv { grid-template-columns:1fr; }
    }
  </style>
</head>
<body${opts?.wide ? ' class="wide"' : ""}>
  <header>
    <h1><a href="/">Dex admin</a></h1>
    ${nav}
  </header>
  <main>
    ${flash}
    ${body}
  </main>
</body>
</html>`;
}

export const securityHeaders: Record<string, string> = {
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'",
};

export function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", ...securityHeaders },
  });
}

export function text(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", ...securityHeaders },
  });
}
