"use strict";
// Stream Count: legge window.DATI (scritto ogni notte dal Mac mini) e i numeri inseriti a mano.

const D = window.DATI || { brani: [], storico: [], totali: {} };
const CHIAVE = "streamcount.manuali.v1";
const PIATTAFORME = [
  { k: "spotify", nome: "Spotify", auto: true },
  { k: "youtube", nome: "YouTube", auto: true },
  { k: "apple", nome: "Apple Music" },
  { k: "amazon", nome: "Amazon Music" },
  { k: "tiktok", nome: "Video TikTok", auto: true },
];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const intero = n => Math.round(n || 0).toLocaleString("it-IT");
function breve(n) {
  n = n || 0;
  if (n >= 1e9) return (n / 1e9).toLocaleString("it-IT", { maximumFractionDigits: 2 }) + " Mld";
  if (n >= 1e6) return (n / 1e6).toLocaleString("it-IT", { maximumFractionDigits: n >= 1e8 ? 0 : 1 }) + " Mln";
  if (n >= 1e4) return Math.round(n / 1e3).toLocaleString("it-IT") + "k";
  return intero(n);
}
const giorni = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

let manuali = {};
try { manuali = JSON.parse(localStorage.getItem(CHIAVE)) || {}; } catch {}
const salvaManuali = () => localStorage.setItem(CHIAVE, JSON.stringify(manuali));

// crescita: confronto con il giorno più vicino a 7 giorni fa che c'è nello storico
function crescita(storia, valore) {
  if (!storia?.length) return null;
  const ultimo = storia[storia.length - 1];
  const rif = [...storia].reverse().find(x => giorni(x.d ?? x[0], ultimo.d ?? ultimo[0]) >= 7) || storia[0];
  const g = giorni(rif.d ?? rif[0], ultimo.d ?? ultimo[0]);
  if (g < 1) return null;
  return { delta: valore(ultimo) - valore(rif), giorni: g };
}

const totBrano = b => (b.spotify || 0) + (b.youtube || 0);
const valoreAuto = x => (x.spotify || 0) + (x.youtube || 0);
const totaleManuali = () => ["apple", "amazon"].reduce((a, k) => a + (manuali[k]?.n || 0), 0);

function disegnaTesta() {
  const auto = (D.totali.spotify || 0) + (D.totali.youtube || 0);
  $("#tot").textContent = intero(auto + totaleManuali());
  const c = crescita(D.storico, valoreAuto);
  const el = $("#cresce");
  if (c && c.delta > 0) {
    el.hidden = false;
    el.textContent = `↑ +${intero(c.delta)} in ${c.giorni === 7 ? "7 giorni" : c.giorni + (c.giorni === 1 ? " giorno" : " giorni")}`;
  }
  // linea dell'andamento
  const s = D.storico.slice(-60).map(valoreAuto);
  const sp = $("#spark");
  if (s.length >= 2) {
    const min = Math.min(...s), max = Math.max(...s), r = max - min || 1;
    const pts = s.map((v, i) => [i / (s.length - 1) * 300, 40 - (v - min) / r * 36]);
    const dd = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    sp.innerHTML = `<path d="${dd} L300 44 L0 44Z" fill="var(--ink)" opacity=".06"/><path d="${dd}" fill="none" stroke="var(--ink)" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;
  } else sp.setAttribute("hidden", "");
  if (D.aggiornato) {
    const t = new Date(D.aggiornato);
    const oggi = new Date().toDateString() === t.toDateString();
    $("#agg").textContent = "Aggiornato " + (oggi ? "oggi" : t.toLocaleDateString("it-IT", { day: "numeric", month: "short" })) + " alle " + t.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  }
}

function disegnaPiattaforme() {
  $("#piatt").innerHTML = PIATTAFORME.map(p => {
    let meta, val;
    if (p.auto) {
      const c = crescita(D.storico.filter(x => p.k !== "tiktok" || x.tiktok > 0), x => x[p.k] || 0);
      meta = c && c.delta > 0 ? `+${breve(c.delta)} in ${c.giorni} gg` : p.k === "tiktok" ? "fuori dal totale" : "automatico";
      val = p.k === "tiktok" && !D.totali.tiktok ? `<span class="pv vuoto">in arrivo</span>` : `<span class="pv">${intero(D.totali[p.k])}</span>`;
    } else {
      const m = manuali[p.k];
      meta = m ? "a mano, al " + new Date(m.d).toLocaleDateString("it-IT", { day: "numeric", month: "short" }) : "non pubblico";
      val = m ? `<span class="pv">${intero(m.n)}</span>` : `<span class="pv vuoto">+ aggiungi</span>`;
    }
    return `<li><button class="pr p-${p.k}" data-p="${p.k}"><i class="tacca"></i><span class="pn">${p.nome}</span><span class="pm">${meta}</span>${val}</button></li>`;
  }).join("");
}

// ---------- elenco ----------
let filtroArtista = "", tutti = false;
const MAX = 40;

function disegnaArtisti() {
  const conta = new Map();
  for (const b of D.brani) { const a = b.artisti?.[0]; if (a) conta.set(a, (conta.get(a) || 0) + 1); }
  const lista = [...conta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  $("#artisti").innerHTML = `<button class="chip ${filtroArtista ? "" : "on"}" data-a="">Tutti</button>` +
    lista.map(([a, n]) => `<button class="chip ${filtroArtista === a ? "on" : ""}" data-a="${esc(a)}">${esc(a)}<b>${n}</b></button>`).join("");
}

function braniFiltrati() {
  const q = $("#cerca").value.trim().toLowerCase();
  let l = D.brani.filter(b => (!filtroArtista || b.artisti?.[0] === filtroArtista) &&
    (!q || (b.titolo + " " + (b.artisti || []).join(" ")).toLowerCase().includes(q)));
  const o = $("#ordina").value;
  const cr = b => crescita(b.st, x => x[1] + x[2])?.delta || 0;
  if (o === "tot") l.sort((a, b) => totBrano(b) - totBrano(a));
  if (o === "cresc") l.sort((a, b) => cr(b) - cr(a));
  if (o === "nuovi") l.sort((a, b) => (b.uscita || "").localeCompare(a.uscita || ""));
  if (o === "alfa") l.sort((a, b) => a.titolo.localeCompare(b.titolo, "it"));
  return l;
}

function disegnaLista() {
  const l = braniFiltrati();
  const somma = l.reduce((a, b) => a + totBrano(b), 0);
  $("#conta").textContent = `${l.length} ${l.length === 1 ? "brano" : "brani"} · ${breve(somma)}`;
  const vis = tutti ? l : l.slice(0, MAX);
  $("#lista").innerHTML = vis.length ? vis.map((b, i) => `<li><button class="riga" data-id="${b.id}">
      <span class="nr">${String(i + 1).padStart(2, "0")}</span><img class="cov" src="${esc(b.copertina)}" alt="" loading="lazy">
      <div class="tt"><div class="t">${esc(b.titolo)}</div><div class="a">${esc((b.artisti || []).join(", "))}${b.uscita ? " · " + b.uscita.slice(0, 4) : ""}</div></div>
      <div class="val num"><div class="n">${breve(totBrano(b))}</div>
        <div class="p"><span class="p-spotify"><i></i>${breve(b.spotify)}</span>${b.youtube ? `<span class="p-youtube"><i></i>${breve(b.youtube)}</span>` : ""}</div></div>
    </button></li>`).join("") : `<li class="vuota">${D.brani.length ? "Nessun brano trovato." : "Ancora nessun dato: il Mac mini non ha fatto il primo giro."}</li>`;
  $("#piu").hidden = tutti || l.length <= MAX;
  $("#piu").textContent = `Mostra tutti (${l.length})`;
}

// ---------- schede ----------
const dlg = $("#scheda");
function apri(html) { $("#sh").innerHTML = `<button class="chiudi" data-chiudi aria-label="Chiudi">×</button>` + html; dlg.showModal(); }

function schedaBrano(id) {
  const b = D.brani.find(x => x.id === id); if (!b) return;
  const c = crescita(b.st, x => x[1] + x[2]);
  apri(`<div class="sh-top"><img src="${esc(b.copertina)}" alt=""><div><h3>${esc(b.titolo)}</h3>
      <p>${esc((b.artisti || []).join(", "))}${b.uscita ? " · uscito il " + new Date(b.uscita).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : ""}</p></div></div>
    <table class="tab num">
      <tr><td><i class="tacca p-spotify"></i>Spotify</td><td>${intero(b.spotify)}</td></tr>
      <tr><td><i class="tacca p-youtube"></i>YouTube</td><td>${intero(b.youtube)}</td></tr>
      <tr class="somma"><td>Totale</td><td>${intero(totBrano(b))}</td></tr>
    </table>
    ${c && c.delta > 0 ? `<p class="spiega num">+${intero(c.delta)} negli ultimi ${c.giorni} giorni</p>` : ""}
    ${b.suoni?.length ? `<h4>Video TikTok creati con il brano: ${intero(b.tiktok)}</h4>` + b.suoni.map(s => `<div class="vid"><a href="https://www.tiktok.com/music/x-${esc(s.id)}" target="_blank" rel="noopener">${esc(s.titolo)}</a><span class="num">${intero(s.video)}</span></div>`).join("") : ""}
    ${b.video?.length ? `<h4>Video YouTube contati</h4>` + b.video.map(v => `<div class="vid"><a href="https://www.youtube.com/watch?v=${esc(v.id)}" target="_blank" rel="noopener">${esc(v.titolo)}</a><span class="num">${breve(v.views)}</span></div>`).join("") : `<h4>Nessun video YouTube ufficiale trovato</h4>`}
    <a class="link" href="https://open.spotify.com/track/${esc(b.id)}" target="_blank" rel="noopener">Apri in Spotify ↗</a>`);
}

function schedaPiattaforma(k) {
  const p = PIATTAFORME.find(x => x.k === k);
  if (p.auto) {
    const n = D.brani.filter(b => b[k] > 0).length;
    apri(`<h3 style="margin:0 0 8px;padding-right:40px">${p.nome}</h3><p class="spiega">${k === "spotify"
      ? "Ascolti letti ogni notte dalla pagina pubblica di ogni brano su Spotify."
      : k === "tiktok" ? "Quanti video su TikTok usano i tuoi brani, letti ogni notte. Sono video creati, non ascolti: per questo non entrano nel totale."
      : "Views lette ogni notte: per ogni brano il video ufficiale e la versione “Topic” sul canale dell’artista. Cover, live e video di altri non contano."}</p>
      <table class="tab num"><tr class="somma"><td>Totale</td><td>${intero(D.totali[k])}</td></tr><tr><td>Brani con numeri</td><td>${n}</td></tr></table>`);
    return;
  }
  const m = manuali[k];
  const perche = {
    apple: "Apple Music non mostra le stream in pubblico. Le trovi nei report del distributore o in Apple Music for Artists.",
    amazon: "Amazon Music non mostra le stream in pubblico. Le trovi nei report del distributore o in Amazon Music for Artists.",
  }[k];
  apri(`<h3 style="margin:0 0 8px;padding-right:40px">${p.nome}</h3><p class="spiega">${perche}</p>
    <label class="campo"><span>Totale stream su ${p.nome}</span><input id="man" inputmode="numeric" placeholder="0" value="${m ? intero(m.n) : ""}"></label>
    <div class="bottoni">${m ? `<button class="btn ghost" data-togli="${k}">Togli</button>` : ""}<button class="btn primary" data-salva="${k}">Salva</button></div>`);
  setTimeout(() => $("#man").focus(), 50);
}

// ---------- eventi ----------
document.addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) { if (e.target === dlg) dlg.close(); return; }
  if (t.dataset.chiudi !== undefined) dlg.close();
  else if (t.dataset.id) schedaBrano(t.dataset.id);
  else if (t.dataset.p) schedaPiattaforma(t.dataset.p);
  else if (t.dataset.a !== undefined) { filtroArtista = t.dataset.a; tutti = false; disegnaArtisti(); disegnaLista(); }
  else if (t.id === "piu") { tutti = true; disegnaLista(); }
  else if (t.dataset.salva) {
    const n = Number($("#man").value.replace(/\D/g, ""));
    if (n > 0) manuali[t.dataset.salva] = { n, d: new Date().toISOString().slice(0, 10) }; else delete manuali[t.dataset.salva];
    salvaManuali(); dlg.close(); disegnaTesta(); disegnaPiattaforme();
  } else if (t.dataset.togli) { delete manuali[t.dataset.togli]; salvaManuali(); dlg.close(); disegnaTesta(); disegnaPiattaforme(); }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "man") $("[data-salva]").click(); });
$("#cerca").addEventListener("input", () => { tutti = false; disegnaLista(); });
$("#ordina").addEventListener("change", () => { tutti = false; disegnaLista(); });

$("#nota").textContent = `Spotify e YouTube: i numeri di Spotify e YouTube si aggiornano da soli ogni notte. I video TikTok sono contati a parte, fuori dal totale. Apple Music e Amazon Music non sono pubblici: tocca la riga per inserirli. Elenco dei brani: le playlist “Matteo Milita”.`;
disegnaTesta(); disegnaPiattaforme(); disegnaArtisti(); disegnaLista();

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
