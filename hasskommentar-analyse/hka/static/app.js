'use strict'
// Fremde Texte gelangen nur als Textknoten in die Seite, nie als HTML.
function h(tag, a, ...kinder) {
  const [name, ...kl] = tag.split('.')
  const e = document.createElement(name || 'div')
  if (kl.length) e.className = kl.join(' ')
  for (const [k, v] of Object.entries(a || {})) {
    if (v === null || v === undefined || v === false) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') e[k] = v
    else e.setAttribute(k, v === true ? '' : v)
  }
  e.append(...kinder.flat(9).filter(x => x !== null && x !== undefined && x !== false).map(x => x instanceof Node ? x : String(x)))
  return e
}
const $ = s => document.querySelector(s)
const inhalt = $('#inhalt')
let Z = {}, ich = localStorage.getItem('codierer') || '', seite = '', takt = null, lauf = 0

function melde(t, fehler) {
  const e = h('div', { class: fehler ? 'fehler' : '' }, t)
  $('#meldungen').append(e)
  setTimeout(() => e.remove(), fehler ? 9000 : 4000)
}
async function api(pfad, o = {}) {
  const k = { 'X-HKA': '1', 'X-Codierer': encodeURIComponent(ich) }
  let body = o.form
  if (o.json !== undefined) { body = JSON.stringify(o.json); k['Content-Type'] = 'application/json' }
  let r
  try { r = await fetch('/api/' + pfad, { method: o.methode || (body ? 'POST' : 'GET'), headers: k, body }) }
  catch { throw new Error('Das Programm antwortet nicht. Läuft es noch?') }
  if (o.blob && r.ok) return r.blob()
  const d = await r.json().catch(() => ({ fehler: 'Unerwartete Antwort' }))
  if (r.status === 401 && pfad !== 'entsperren') { start(); throw new Error(d.fehler) }
  if (!r.ok) throw new Error(d.fehler || 'Fehler')
  return d
}
const tue = f => async ev => {
  ev?.preventDefault?.()
  const b = ev?.submitter || ev?.currentTarget
  if (b && 'disabled' in b) b.disabled = true
  try { await f(ev) } catch (e) { melde(e.message, true) } finally { if (b && 'disabled' in b) b.disabled = false }
}
const knopf = (t, f, kl = '') => h('button' + (kl ? '.' + kl : ''), { type: 'button', onclick: tue(f) }, t)
const feld = (t, e, klein) => h('label.feld', {}, h('span', {}, t), e, klein && h('small', {}, klein))
const wahl = (optionen, wert, a = {}) => h('select', a, optionen.map(([v, t]) => h('option', { value: v, selected: String(v) === String(wert ?? '') }, t)))
const haken = (t, an, a = {}) => { const i = h('input', { type: 'checkbox', checked: !!an, ...a }); const l = h('label.haken', {}, i, h('span', {}, t)); l.i = i; return l }
const zahl = (x, s = 0) => x === null || x === undefined ? '–' : Number(x).toLocaleString('de-DE', { minimumFractionDigits: s, maximumFractionDigits: s })
const pz = x => x === null || x === undefined ? '–' : zahl(100 * x, 1) + ' %'
const datum = z => z ? new Date(z).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–'
const kat = k => Z.kategorien[k] || k
const sicher = l => /^https?:\/\//i.test(l || '') ? l : null
const extern = (l, t) => sicher(l) ? h('a', { href: l, target: '_blank', rel: 'noopener noreferrer' }, t) : null
const laden = (pfad, t, kl = '') => h('a.knopf' + (kl ? '.' + kl : ''), { href: '/api/' + pfad, download: '' }, t)
function tabelle(kopf, zeilen) {
  const num = kopf.map((_, i) => zeilen.length && zeilen.every(z => z[i] === null || typeof z[i] === 'number'))
  return h('div.tabelle', {}, h('table', {}, h('thead', {}, h('tr', {}, kopf.map((k, i) => h('th', { class: num[i] ? 'zahl' : '' }, k)))),
    h('tbody', {}, zeilen.map(z => h('tr', {}, z.map((x, i) => h('td', { class: num[i] ? 'zahl' : '' }, typeof x === 'number' ? x.toLocaleString('de-DE') : x ?? '–')))))))
}
function dialog(kl, ...k) {
  const d = h('dialog' + (kl ? '.' + kl : ''), { onclose: () => d.remove() }, k)
  document.body.append(d); d.showModal(); return d
}
const abbrechen = () => h('button', { type: 'button', onclick: e => e.target.closest('dialog').close() }, 'Abbrechen')

// ---------- Anmeldung ----------
async function start() {
  clearInterval(takt); seite = ''
  Z = await api('zustand')
  if (Z.offen) return haupt()
  $('#kopf').hidden = true
  inhalt.replaceChildren(h('div.schmal', {}, h('h1', {}, 'Hasskommentar-Analyse'),
    h('p.leise', {}, 'Alles bleibt auf diesem Rechner, verschlüsselt mit deinem Passwort.'),
    Z.wolke && h('div.hinweis', {}, 'Der Datenordner liegt offenbar in einem Cloud-Speicher (' + Z.ordner + '). Bitte einen Ordner außerhalb der Synchronisierung nutzen.'),
    Z.projekte.map(p => {
      const pw = h('input', { type: 'password', required: true, autocomplete: p.vorhanden ? 'current-password' : 'new-password', minlength: p.vorhanden ? null : 10 })
      const pw2 = h('input', { type: 'password', required: true, autocomplete: 'new-password' })
      return h('form.karte', { onsubmit: tue(async () => {
        if (!p.vorhanden && pw.value !== pw2.value) throw new Error('Die Passwörter stimmen nicht überein.')
        await api('entsperren', { json: { projekt: p.name, passwort: pw.value, neu: !p.vorhanden } })
        Z = await api('zustand'); haupt()
      }) }, h('h2', {}, p.titel),
      !p.vorhanden && (p.name === 'demo' ? h('p.leise', {}, 'Zum Ausprobieren. Getrennt vom Forschungsprojekt.')
        : h('div.hinweis', {}, 'Bewahre das Passwort sicher auf. Ohne Passwort sind die Daten verloren, niemand kann es zurücksetzen.')),
      feld(p.vorhanden ? 'Passwort' : 'Neues Passwort (mindestens 10 Zeichen)', pw), !p.vorhanden && feld('Passwort wiederholen', pw2),
      h('button.haupt', {}, p.vorhanden ? 'Öffnen' : 'Projekt anlegen'))
    }), h('p.leise', {}, 'Datenordner: ' + Z.ordner)))
}

const SEITEN = { uebersicht: ['Übersicht', uebersicht], sammeln: ['Sammeln', sammeln], pruefen: ['Prüfen', pruefen], erkennen: ['Regeln und KI', erkennen],
  auswerten: ['Auswerten', auswerten], belegen: ['Belege und Export', belegen], einstellungen: ['Einstellungen', einstellungen] }
let E = {}
async function haupt() {
  E = await api('einstellungen')
  if (!E.codierer.includes(ich)) ich = E.codierer[0]
  gehe(SEITEN[location.hash.slice(1)] ? location.hash.slice(1) : 'uebersicht')
}
function kopf() {
  const k = $('#kopf'); k.hidden = false
  k.replaceChildren(h('nav', {}, Object.entries(SEITEN).map(([s, [t]]) => h('button', { type: 'button', 'aria-current': s === seite ? 'page' : null, onclick: () => gehe(s) }, t))),
    h('div.rechts', {}, Z.projekt === 'demo' && h('span.uebung', {}, 'Übungsprojekt'),
      h('label', {}, h('span.leise', {}, 'Es codiert '), wahl([...E.codierer, Z.konsens].map(c => [c, c === Z.konsens ? 'Konsens (gemeinsam)' : c]), ich, { id: 'codierer', onchange: e => { ich = e.target.value; localStorage.setItem('codierer', ich); gehe(seite) } })),
      knopf('Sperren', async () => { await api('sperren', { methode: 'POST' }); start() }),
      knopf('Beenden', async () => {
        await api('sperren?beenden=1', { methode: 'POST' }); clearInterval(takt); k.hidden = true
        inhalt.replaceChildren(h('div.karte.schmal', {}, h('h1', {}, 'Beendet'), h('p', {}, 'Das Projekt ist gesperrt. Du kannst diesen Tab schließen. Zum Weiterarbeiten das Programm neu starten.')))
      })))
}
async function gehe(s, ...a) {
  clearInterval(takt); seite = s; const n = ++lauf
  history.replaceState(null, '', '#' + s); kopf()
  inhalt.replaceChildren(h('p.leise', {}, 'Lädt …'))
  try { const k = await SEITEN[s][1](...a); if (n === lauf && k) inhalt.replaceChildren(...[k].flat(9).filter(Boolean)) }
  catch (e) { if (n === lauf) inhalt.replaceChildren(h('div.hinweis.schlecht', {}, e.message)) }
  window.scrollTo(0, 0)
}

// ---------- Übersicht ----------
async function uebersicht() {
  const d = await api('uebersicht'), k = d.kennzahlen
  const test = d.stichproben.find(s => s.zweck === 'test'), zweit = d.stichproben.find(s => s.zweck === 'zweitcodierung')
  const fertig = s => s && Object.values(s.fortschritt).some(n => n >= s.umfang)
  const schritt = (ok, t, s, hin) => h('tr', {}, h('td', {}, h('span.marke' + (ok ? '.gut' : ''), {}, ok ? 'erledigt' : 'offen')), h('td', {}, t), h('td', {}, h('button.link', { type: 'button', onclick: () => gehe(hin) }, s)))
  return [h('h1', {}, 'Übersicht'), h('p.leise', {}, d.frage),
    h('div.zahlen', {}, [[zahl(k.kommentare), 'Kommentare'], [zahl(k.hass), 'als Hass eingestuft'], [pz(k.anteil), 'Anteil (Rohwert)'], [zahl(k.verdacht), 'Verdachtsfälle'],
      [zahl(k.geprueft), 'von Hand geprüft'], [zahl(k.uneinig), 'Codierer uneinig'], [zahl(d.ohne_screenshot), 'Hass ohne Screenshot']].map(([w, t]) => h('div', {}, h('b', {}, w), h('span', {}, t)))),
    h('div.karte', {}, h('h2', {}, 'Nächste Schritte'), h('div.tabelle', {}, h('table', {}, h('tbody', {},
      schritt(k.kommentare > 0, 'Kommentare sammeln, importieren oder von Hand erfassen', 'Sammeln', 'sammeln'),
      schritt(!!test, 'Teststichprobe ziehen, bevor das Prüfen beginnt', 'Prüfen', 'pruefen'),
      schritt(fertig(test), 'Teststichprobe codieren' + (test ? ` (${Math.max(0, ...Object.values(test.fortschritt))} von ${test.umfang})` : ''), 'Prüfen', 'pruefen'),
      schritt(fertig(zweit), 'Zweitcodierung durch eine zweite Person', 'Prüfen', 'pruefen'),
      schritt(k.hass > 0 && d.ohne_screenshot === 0, 'Screenshots zu Hasskommentaren ablegen', 'Prüfen', 'pruefen'),
      schritt(false, 'Auswerten und Methodenteil erzeugen', 'Auswerten', 'auswerten'))))),
    d.laeufe.length ? h('div.karte', {}, h('h2', {}, 'Letzte Läufe'), tabelle(['Start', 'Status', 'Neu', 'Meldung'], d.laeufe.map(l => [datum(l.start), l.status, l.neu, l.meldung || '']))) : null]
}

// ---------- Sammeln ----------
async function sammeln() {
  const d = await api('auftraege')
  const art = wahl(Object.entries(d.arten), 'eigene', { onchange: () => zeige() }), felder = h('div')
  const f = { name: h('input', { type: 'text', placeholder: 'z. B. Eigene Beiträge, stündlich' }), kanal: h('input', { type: 'text', placeholder: 'kontoname' }), hashtag: h('input', { type: 'text', placeholder: 'hashtag' }),
    beitrag: h('input', { type: 'url', placeholder: 'https://www.instagram.com/p/…' }), stichwort: h('input', { type: 'text' }), von: h('input', { type: 'date', value: E.beginn || '' }), bis: h('input', { type: 'date' }),
    beitraege_ab: h('input', { type: 'date' }), minuten: wahl([[0, 'nur einmal'], [60, 'stündlich'], [360, 'alle 6 Stunden'], [1440, 'täglich'], [10080, 'wöchentlich']], 1440), voll: haken('Alle Beiträge jedes Mal vollständig abgleichen (aktualisiert Likes, braucht mehr Abrufe)') }
  function zeige() {
    const a = art.value
    felder.replaceChildren(...[
      a !== 'eigene' && h('div.hinweis', {}, 'Meta gibt hier nur die Beiträge aus, nicht die Kommentare. Die gefundenen Beiträge erscheinen unten als Arbeitsliste für die Handerfassung. Nötig ist ein Zugang über den Facebook-Login' + (a === 'hashtag' ? ' und eine Freischaltung durch Meta. Es gibt nur Beiträge der letzten 24 Stunden.' : '.')),
      a === 'kanal' && feld('Konto', f.kanal), a === 'hashtag' && feld('Hashtag', f.hashtag),
      a !== 'hashtag' && feld('Nur dieser Beitrag (freiwillig)', f.beitrag),
      feld('Stichwörter (freiwillig, mit Komma getrennt)', f.stichwort, a === 'eigene' ? 'Achtung: Mit Stichwörtern fehlen die übrigen Kommentare. Ein Anteil an allen Kommentaren ist dann nicht mehr berechenbar.' : null),
      h('div.reihe', {}, feld('Von', f.von), feld('Bis', f.bis), a === 'eigene' && feld('Nur Beiträge ab', f.beitraege_ab)), a === 'eigene' && f.voll].filter(Boolean))
  }
  zeige()
  const neu = h('form.karte', { onsubmit: tue(async () => {
    const i = { art: art.value, von: f.von.value, bis: f.bis.value, stichwort: f.stichwort.value, beitrag: art.value === 'hashtag' ? '' : f.beitrag.value, vollabgleich: f.voll.i.checked }
    if (i.art === 'kanal') i.kanal = f.kanal.value
    if (i.art === 'hashtag') i.hashtag = f.hashtag.value
    if (i.art === 'eigene') i.beitraege_ab = f.beitraege_ab.value
    await api('auftraege', { json: { name: f.name.value || d.arten[i.art], inhalt: i, minuten: +f.minuten.value } })
    melde('Auftrag angelegt, der erste Lauf startet.'); gehe('sammeln')
  }) }, h('h2', {}, 'Automatisch abrufen'), d.demo ? h('p', {}, 'Im Übungsprojekt gibt es keine echten Abrufe.') : [
    !E.instagram.token && h('div.hinweis', {}, 'Es fehlt noch der Instagram-Zugang. ', h('button.link', { type: 'button', onclick: () => gehe('einstellungen') }, 'Jetzt einrichten')),
    feld('Was?', art), felder, h('div.reihe.ende', {}, feld('Bezeichnung', f.name), feld('Wie oft?', f.minuten), h('button.haupt', {}, 'Anlegen und starten'))])
  const auftraege = h('div'), arbeit = h('div')
  function zeichne(d) {
    auftraege.replaceChildren(d.auftraege.length ? h('div.karte', {}, h('h2', {}, 'Aufträge'),
      h('p.leise', {}, 'Geplante Läufe starten, solange das Programm geöffnet und entsperrt ist. Verpasste Läufe werden beim nächsten Öffnen nachgeholt.'),
      h('div.tabelle', {}, h('table', {}, h('thead', {}, h('tr', {}, ['Auftrag', 'Letzter Lauf', 'Neu', 'Nächster Lauf', ''].map(x => h('th', {}, x)))), h('tbody', {}, d.auftraege.map(a => {
        const l = a.lauf, los = async x => { await api(`auftraege/${a.nr}/${x}`, { methode: 'POST' }); zeichne(await api('auftraege')) }
        return h('tr', {}, h('td', {}, a.name, h('div.leise', {}, d.arten[a.inhalt.art])),
          h('td', {}, a.wartend ? 'startet …' : l ? h('span.marke' + ({ fertig: '.gut', läuft: '.info', fehler: '.hass' }[l.status] || '.warn'), {}, l.status) : '–', l && h('div.leise', {}, `${zahl(l.beitraege)} Beiträge, ${zahl(l.bekannt)} schon bekannt, ${zahl(l.gefiltert)} gefiltert`), l?.meldung && h('div', {}, l.meldung)),
          h('td.zahl', {}, l ? zahl(l.neu) : '–'), h('td', {}, !a.aktiv ? 'pausiert' : l?.fortsetzen_ab ? 'Fortsetzung ' + datum(l.fortsetzen_ab) : a.minuten ? datum(a.naechster) : '–'),
          h('td', {}, h('div.reihe', {}, l?.status === 'läuft' ? knopf('Anhalten', () => los('stopp')) : knopf(['unterbrochen', 'wartet'].includes(l?.status) ? 'Fortsetzen' : 'Jetzt abrufen', () => los('start')),
            knopf(a.aktiv ? 'Pausieren' : 'Aktivieren', () => los(a.aktiv ? 'aus' : 'an')), knopf('Entfernen', () => los('entfernen')))))
      }))))) : '')
    arbeit.replaceChildren(d.beitraege.length ? h('div.karte', {}, h('h2', {}, 'Beiträge'), h('div.tabelle', {}, h('table', {}, h('thead', {}, h('tr', {}, ['Beitrag', 'Datum', 'Kommentare laut Instagram', 'Erfasst', ''].map(x => h('th', {}, x)))),
      h('tbody', {}, d.beitraege.map(b => h('tr', {}, h('td', {}, (b.text || 'ohne Text').slice(0, 90), h('div.leise', {}, b.kanal || '')), h('td', {}, datum(b.zeit)), h('td.zahl', {}, zahl(b.kommentarzahl)), h('td.zahl', {}, zahl(b.erfasst)),
        h('td', {}, h('div.reihe', {}, extern(b.link, 'Öffnen'), h('button.link', { type: 'button', onclick: () => { kopie.link.value = b.link; kopie.kanal.value = b.kanal || ''; kopie.beitrag.value = b.text || ''; hand.open = true; hand.scrollIntoView(); kopie.text.focus() } }, 'Von Hand erfassen'))))))))) : '')
  }
  // Handerfassung
  const kopie = { link: h('input', { type: 'url', required: true, placeholder: 'https://www.instagram.com/p/…' }), kanal: h('input', { type: 'text' }), beitrag: h('textarea', { rows: 2 }), text: h('textarea', { rows: 8 }) }
  const kv = h('div')
  const hand = h('details.karte', { open: true }, h('summary', {}, 'Von Hand erfassen (für Beiträge fremder Konten)'),
    h('p', {}, 'Öffne den Beitrag im Browser, klappe alle Kommentare auf, markiere sie, kopiere sie mit Strg+C (Mac: Cmd+C) und füge sie hier ein. Vor dem Speichern siehst du, was erkannt wurde.'),
    feld('Link zum Beitrag', kopie.link), feld('Konto', kopie.kanal), feld('Text des Beitrags', kopie.beitrag), feld('Kopierte Kommentare', kopie.text),
    h('div.reihe', {}, knopf('Vorschau', async () => zeigeKopie((await api('kopie/vorschau', { json: { text: kopie.text.value } })).zeilen), 'haupt'), knopf('Einzelnen Kommentar eintippen', () => zeigeKopie([{ verfasser: '', text: '', zeit: '', likes: '' }]))), kv)
  function zeigeKopie(zeilen) {
    if (!zeilen.length) return kv.replaceChildren(h('div.hinweis', {}, 'Es wurden keine Kommentare erkannt. Bitte den ganzen Block mit Kontoname und Zeitangabe kopieren oder Kommentare einzeln eintippen.'))
    const e = zeilen.map(z => ({ z, an: h('input', { type: 'checkbox', checked: true, 'aria-label': 'übernehmen' }), r: h('input', { type: 'checkbox', disabled: z === zeilen[0], 'aria-label': 'Antwort auf den Kommentar darüber' }), v: h('input', { type: 'text', value: z.verfasser, 'aria-label': 'Konto' }), t: h('textarea', { rows: 2, value: z.text, 'aria-label': 'Text' }),
      d: h('input', { type: 'text', value: z.zeit ? new Date(z.zeit).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '') : '', placeholder: 'TT.MM.JJJJ HH:MM', 'aria-label': 'Zeit' }), l: h('input', { type: 'text', value: z.likes, 'aria-label': 'Likes' }), k: h('input', { type: 'text', placeholder: 'freiwillig', 'aria-label': 'Direktlink' }) }))
    for (const x of e) x.d0 = x.d.value
    kv.replaceChildren(h('h3', {}, `${zeilen.length} Kommentare erkannt`), h('p.leise', {}, 'Zeiten stammen aus Angaben wie „3 Tage“ und gelten als ungefähr, solange du sie nicht änderst. Setze bei „Antwort“ einen Haken, wenn die Zeile auf den letzten Kommentar ohne Haken darüber antwortet.'),
      h('div.tabelle', {}, h('table', {}, h('thead', {}, h('tr', {}, ['', 'Antwort', 'Konto', 'Text', 'Zeit', 'Likes', 'Direktlink'].map(x => h('th', {}, x)))), h('tbody', {}, e.map(x => h('tr', {}, [x.an, x.r, x.v, x.t, x.d, x.l, x.k].map(y => h('td', {}, y))))))),
      knopf('Speichern', async () => {
        const r = await api('kopie', { json: { beitrag_link: kopie.link.value, kanal: kopie.kanal.value, beitrag_text: kopie.beitrag.value,
          zeilen: e.filter(x => x.an.checked).map(x => ({ verfasser: x.v.value, text: x.t.value, zeit: x.d.value === x.d0 ? x.z.zeit : x.d.value, _zeit_ungenau: x.d.value === x.d0 && x.z._zeit_ungenau ? 1 : 0, likes: x.l.value, link: x.k.value, antwort: x.r.checked })) } })
        ergebnis(kv, r); kopie.text.value = ''; zeichne(await api('auftraege'))
      }, 'haupt'))
  }
  const ergebnis = (wo, r) => wo.replaceChildren(h('div.hinweis' + (r.fehler.length ? '' : '.gut'), {}, `${r.neu} neu, ${r.bekannt} schon bekannt, ${r.fehler.length} fehlerhaft.`, r.fehler.length ? h('details', {}, h('summary', {}, 'Fehler anzeigen'), r.fehler.slice(0, 100).map(f => h('div', {}, f))) : null))
  // Import
  const iv = h('div'), dat = h('input', { type: 'file', accept: '.csv,.json,.jsonl,.txt,.tsv', onchange: tue(async () => {
    if (!dat.files[0]) return
    const fd = new FormData(); fd.append('datei', dat.files[0])
    const v = await api('import/vorschau', { form: fd }), z = {}
    const namen = { text: 'Kommentartext', extern: 'Kommentar-ID', verfasser: 'Konto', zeit: 'Zeit', likes: 'Likes', link: 'Link zum Kommentar', eltern: 'Antwort auf (ID)', beitrag_id: 'Beitrags-ID', beitrag_link: 'Link zum Beitrag', beitrag_text: 'Text des Beitrags', kanal: 'Konto des Beitrags' }
    for (const x of v.felder) z[x] = wahl([['', '– nicht vorhanden –'], ...v.spalten.map(s => [s, s])], v.zuordnung[x])
    iv.replaceChildren(h('h3', {}, `${zahl(v.anzahl)} Zeilen gefunden. Stimmt die Zuordnung?`), h('div.reihe.ende', {}, v.felder.map(x => feld(namen[x], z[x]))), h('br'),
      tabelle(v.spalten, v.beispiel.map(b => v.spalten.map(s => b[s] ?? ''))), h('br'),
      knopf('Importieren', async () => { ergebnis(iv, await api('import', { json: { schluessel: v.schluessel, zuordnung: Object.fromEntries(v.felder.map(x => [x, z[x].value])) } })); zeichne(await api('auftraege')) }, 'haupt'))
  }) })
  zeichne(d)
  takt = setInterval(async () => { try { const n = await api('auftraege'); if (seite === 'sammeln') zeichne(n) } catch { clearInterval(takt) } }, 4000)
  return [h('h1', {}, 'Sammeln'), h('div.hinweis', {}, 'Metas offizielle Schnittstelle gibt Kommentartexte nur zu Beiträgen des eigenen Business- oder Creator-Kontos aus. Für fremde Konten: Handerfassung, Import oder ein Antrag bei der Meta Content Library.'),
    auftraege, neu, hand, h('div.karte', {}, h('h2', {}, 'CSV oder JSON importieren'), dat, iv), arbeit]
}

// ---------- Prüfen ----------
const P = { filter: { urteil: '', status: 'offen', ordnung: 'neu' }, stichprobe: null, zeilen: [], anzahl: 0, i: 0, d: null, w: null, klar: false }
async function pruefen(vor) {
  if (vor) Object.assign(P, { stichprobe: null }, vor)
  const st = await api('stichproben')
  const f = P.filter, liste = h('div.liste', { 'aria-label': 'Kommentare' }), detail = h('div')
  P.liste = liste; P.detail = detail
  let uhr
  const setze = (k, v) => { f[k] = v; clearTimeout(uhr); uhr = setTimeout(() => ladeListe().catch(e => melde(e.message, true)), k === 'suche' ? 250 : 0) }
  const w = (k, o) => wahl(o, f[k], { 'aria-label': o[0][1], onchange: e => setze(k, e.target.value) })
  const filter = P.stichprobe ? h('div.hinweis', {}, h('b', {}, st.find(s => s.nr === P.stichprobe)?.name || 'Stichprobe'), ': Automatische Urteile und fremde Codierungen sind ausgeblendet. ', h('button.link', { type: 'button', onclick: () => { P.stichprobe = null; gehe('pruefen') } }, 'Stichprobe verlassen'))
    : h('div.filter', {}, h('input', { type: 'search', id: 'suche', placeholder: 'Volltextsuche', 'aria-label': 'Volltextsuche', value: f.suche || '', oninput: e => setze('suche', e.target.value) }),
      w('status', [['', 'Alle Stände'], ['offen', 'Noch nicht geprüft'], ['geprueft', 'Geprüft'], ['uneinig', 'Codierer uneinig']]),
      w('urteil', [['', 'Alle Urteile'], ['hass', 'Hass'], ['verdacht', 'Verdacht'], ['kein', 'Kein Hass']]),
      w('kategorie', [['', 'Alle Kategorien'], ...Object.entries(Z.kategorien)]), w('schwere', [['', 'Jeder Schweregrad'], ...[2, 3, 4, 5].map(n => [n, 'ab Grad ' + n])]),
      w('marker', [['', 'Alle Marker'], ...Object.entries(Z.marker)]), w('quelle', [['', 'Jede Herkunft'], ['Regeln', 'Urteil der Regeln'], ['KI', 'Urteil der KI'], ['geprüft', 'Handurteil']]),
      w('bild', [['', 'Screenshot egal'], ['mit', 'mit Screenshot'], ['ohne', 'ohne Screenshot']]),
      h('input', { type: 'date', 'aria-label': 'von', value: f.von || '', onchange: e => setze('von', e.target.value) }), h('input', { type: 'date', 'aria-label': 'bis', value: f.bis || '', onchange: e => setze('bis', e.target.value) }),
      w('ordnung', [['neu', 'Neueste zuerst'], ['alt', 'Älteste zuerst'], ['schwere', 'Schwerste zuerst'], ['unsicher', 'Unsicherste zuerst']]),
      (f.regel || f.beitrag) && knopf(f.regel ? 'Regelfilter aufheben' : 'Beitragsfilter aufheben', () => { delete f.regel; delete f.beitrag; gehe('pruefen') }))
  await ladeListe()
  return [h('div.reihe', {}, h('h1', {}, 'Prüfen'), h('span', {}, ' '), knopf('Tastenkürzel (?)', hilfe), knopf('Stichproben und Übereinstimmung', () => stichproben())), filter, h('div.pruefen', {}, liste, detail)]
}
async function ladeListe(ab = 0) {
  const q = new URLSearchParams({ codierer: ich, ab, ...(P.stichprobe ? { stichprobe: P.stichprobe } : Object.fromEntries(Object.entries(P.filter).filter(([, v]) => v))) })
  const d = await api('kommentare?' + q)
  P.zeilen = ab ? [...P.zeilen, ...d.zeilen] : d.zeilen; P.anzahl = d.anzahl
  if (!ab) { P.i = P.stichprobe ? Math.max(0, P.zeilen.findIndex(z => !z.von_mir)) : 0 }
  zeichneListe()
  if (!ab) await ladeDetail()
}
const urteilMarken = z => z.blind ? [z.von_mir ? h('span.marke.gut', {}, 'codiert') : h('span.marke', {}, 'offen')] : [
  z.hass ? h('span.marke.hass', {}, 'Hass, Grad ' + z.schwere) : z.verdacht ? h('span.marke.verdacht', {}, 'Verdacht') : h('span.marke', {}, 'kein Hass'),
  z.kategorien.map(k => h('span.marke', {}, kat(k))), Object.keys(Z.marker).filter(m => z[m]).map(m => h('span.marke.info', {}, Z.marker[m])),
  z.quelle === 'geprüft' && h('span.marke.gut', {}, 'geprüft'), z.uneinig ? h('span.marke.warn', {}, 'uneinig') : null]
function zeichneListe() {
  const mitte = P.liste.scrollTop
  P.liste.replaceChildren(h('div.leise', {}, ` ${zahl(P.anzahl)} Kommentare`), ...P.zeilen.map((z, i) => h('button.eintrag', { type: 'button', 'aria-current': i === P.i ? 'true' : null, onclick: tue(() => waehle(i)) },
    h('div.leise', {}, `${z.id} · ${z.zeit}` + (z.antwort ? ' · Antwort' : '') + (z.bilder ? ' · Bild' : '')), h('div.auszug', {}, z.text), h('div', {}, urteilMarken(z)))),
    P.zeilen.length < P.anzahl ? knopf('Weitere laden', () => ladeListe(P.zeilen.length)) : '')
  P.liste.scrollTop = mitte
}
async function waehle(i) {
  if (i < 0) return
  if (i >= P.zeilen.length) { if (P.zeilen.length < P.anzahl) await ladeListe(P.zeilen.length); else return melde('Ende der Liste erreicht.') }
  P.i = i; zeichneListe()
  P.liste.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' })
  await ladeDetail()
}
async function ladeDetail() {
  const z = P.zeilen[P.i]
  if (!z) { P.d = null; return P.detail.replaceChildren(h('div.karte', {}, P.stichprobe ? 'Die Stichprobe ist leer.' : 'Keine Kommentare mit diesen Filtern.')) }
  const d = await api(`kommentare/${z.nr}?` + new URLSearchParams({ codierer: ich, ...(P.klar ? { klar: 1 } : {}), ...(P.stichprobe ? { stichprobe: P.stichprobe } : {}) }))
  if (P.zeilen[P.i]?.nr !== z.nr) return
  P.d = d
  const vor = d.eigene || (!d.blind && d.automatik.find(a => a.quelle === 'ki')) || (!d.blind && d.automatik[0])
  P.w = d.eigene ? { ...d.eigene, kategorien: [...d.eigene.kategorien] } : { hass: vor ? !!vor.hass : null, kategorien: vor && vor.hass ? [...vor.kategorien] : [], schwere: vor && vor.hass ? vor.schwere : 0,
    gegenrede: !!vor?.gegenrede, zitat: !!vor?.zitat, ironie: !!vor?.ironie, notiz: '' }
  zeichneDetail()
}
function markiert(t, funde) {
  // Positionen zählen Zeichen (Codepoints), nicht UTF-16-Einheiten
  const z = [...t], an = new Array(z.length).fill(false)
  for (const f of funde || []) for (const [a, b] of f.stellen) an.fill(true, a, b)
  const aus = []
  for (let i = 0; i < z.length;) { let j = i; while (j < z.length && an[j] === an[i]) j++; const s = z.slice(i, j).join(''); aus.push(an[i] ? h('mark', {}, s) : s); i = j }
  return aus
}
function zeichneDetail() {
  const d = P.d, w = P.w
  const an = (t, ist, f, taste) => h('button', { type: 'button', 'aria-pressed': String(!!ist), onclick: () => { f(); zeichneDetail() } }, t, h('kbd', {}, taste))
  const notiz = h('input', { type: 'text', value: w.notiz || '', placeholder: 'Notiz (freiwillig)', 'aria-label': 'Notiz', oninput: e => { w.notiz = e.target.value } })
  const zeile = (x, t) => h('div.kontext', {}, h('span.leise', {}, `${t} · ${x.person} · ${x.zeit}\n`), x.text)
  P.detail.replaceChildren(h('div.karte', {},
    h('div.reihe', {}, h('b', {}, d.id), h('span.leise', {}, `${d.person} · ${d.zeit}${d.zeit_ungenau ? ' (ungefähr)' : ''} · ${d.likes ?? '–'} Likes`), extern(d.link, 'Original öffnen'), knopf(P.klar ? 'Namen verbergen' : 'Namen zeigen', async () => { P.klar = !P.klar; await ladeDetail() }, 'link')),
    d.eltern && zeile(d.eltern, 'Antwort auf ' + d.eltern.id),
    h('p.kommentar', { id: 'kommentartext' }, markiert(d.text, d.funde)),
    h('h3', {}, 'Ist das ein Hasskommentar?'), h('div.wahl', {}, an('Ja', w.hass === true || w.hass === 1, () => { w.hass = true; w.schwere ||= 2 }, 'H'), an('Nein', w.hass === false || w.hass === 0, nein, 'N')),
    w.hass ? [h('h3', {}, 'Kategorien'), h('div.wahl', {}, Object.entries(Z.kategorien).map(([k, t], i) => { const b = an(t, w.kategorien.includes(k), () => kategorie(k), i + 1); b.title = Z.definitionen[k]; return b })),
      h('h3', {}, 'Schweregrad'), h('div.wahl', {}, [1, 2, 3, 4, 5].map(n => { const b = an(String(n), w.schwere === n, () => { w.schwere = n }, 'QWERT'[n - 1]); b.title = Z.schweregrade[n]; return b })), w.schwere ? h('p.leise', {}, Z.schweregrade[w.schwere]) : null] : null,
    h('h3', {}, 'Marker'), h('div.wahl', {}, Object.entries(Z.marker).map(([m, t]) => an(t, w[m], () => { w[m] = !w[m] }, t[0]))), notiz, h('br'), h('br'),
    h('div.reihe', {}, h('button.haupt', { type: 'button', id: 'speichern', onclick: tue(speichere) }, 'Speichern und weiter ', h('kbd', {}, 'Enter')), d.eigene && h('span.marke.gut', {}, 'von dir codiert'),
      d.eigene && knopf('Codierung zurücknehmen', async () => { await api(`kommentare/${d.nr}/codierung?codierer=` + encodeURIComponent(ich), { methode: 'DELETE' }); P.zeilen[P.i].von_mir = 0; await ladeDetail(); zeichneListe() }))),
  !d.blind && h('div.karte', {}, h('h2', {}, 'Bisherige Urteile'), d.automatik.map(a => h('div', {}, h('b', {}, a.quelle === 'ki' ? `KI (${a.modell}, Stand ${a.version})` : `Regeln (Stand ${a.version})`), ' ', urteilMarken({ ...a, verdacht: !a.hass && a.kategorien.length }), h('span.leise', {}, `Sicherheit ${pz(a.sicherheit)}`), h('p.leise', {}, a.begruendung))),
    d.codierungen.map(c => h('div', {}, h('b', {}, c.codierer), ' ', urteilMarken(c), c.notiz && h('p.leise', {}, c.notiz)))),
  h('div.karte', {}, h('h2', {}, 'Beleg'), ablage(d), d.bilder.length ? h('div.bilder', {}, d.bilder.map(b => h('figure', {}, h('a', { href: `/api/anhaenge/${b.nr}`, target: '_blank', rel: 'noopener' }, h('img', { src: `/api/anhaenge/${b.nr}`, alt: b.art === 'anonym' ? 'Geschwärzte Fassung' : 'Screenshot' })),
      h('figcaption', {}, b.art === 'anonym' ? 'Geschwärzt, für die Arbeit' : b.vollstaendig ? 'Original mit Name und Profilbild' : 'Original', h('div.reihe', {}, b.art === 'screenshot' ? knopf('Schwärzen', () => schwaerze(b.nr), 'link') : h('a', { href: `/api/anhaenge/${b.nr}?laden=1`, download: '' }, 'Laden'),
        knopf('Entfernen', () => frage('Bild entfernen?', 'Das Bild wird aus dem Archiv gelöscht. Prüfsumme und Vorgang bleiben im Protokoll.', 'Entfernen', async () => { await api('anhaenge/' + b.nr, { methode: 'DELETE' }); await ladeDetail() }), 'link')))))) : null,
    h('div.reihe', {}, laden('export/quellenbericht?ids=' + d.id, 'Quellenbericht (PDF)'), knopf('Anonyme Abbildung', () => abbildung(d)), knopf('Kommentar löschen', () => loesche(d), 'gefahr')),
    h('p.leise', {}, `Abgerufen ${d.abgerufen} · ${d.weg} · SHA-256 ${d.sha256.slice(0, 16)}…`)),
  (d.beitrag || d.antworten.length) ? h('div.karte', {}, h('h2', {}, 'Zusammenhang'), d.beitrag && h('div.kontext', {}, h('span.leise', {}, `Beitrag von ${d.beitrag.kanal || 'unbekannt'} · ${d.beitrag.zeit}\n`), d.beitrag.text || 'ohne Text', '\n', extern(d.beitrag.link, 'Beitrag öffnen'), ' ',
    !P.stichprobe && knopf('Alle Kommentare dazu', () => gehe('pruefen', { filter: { beitrag: d.beitrag.nr, ordnung: 'alt' } }), 'link')), d.antworten.map(a => zeile(a, 'Antwort ' + a.id))) : '')
  for (const n of [...P.detail.childNodes]) if (n.nodeType === 3) n.remove()
}
const nein = () => Object.assign(P.w, { hass: false, kategorien: [], schwere: 0 })
const kategorie = k => { const w = P.w; w.hass = true; w.schwere ||= 2; w.kategorien = w.kategorien.includes(k) ? w.kategorien.filter(x => x !== k) : [...w.kategorien, k] }
async function speichere() {
  if (P.w.hass === null) throw new Error('Bitte zuerst Ja oder Nein wählen.')
  const nr = P.d.nr, i = P.i
  await api(`kommentare/${nr}/codierung`, { json: { ...P.w, codierer: ich } })
  Object.assign(P.zeilen[i], P.stichprobe ? { von_mir: 1 } : { von_mir: 1, blind: false, hass: P.w.hass, verdacht: 0, kategorien: P.w.kategorien, schwere: P.w.schwere, quelle: 'geprüft', uneinig: 0, gegenrede: P.w.gegenrede, zitat: P.w.zitat, ironie: P.w.ironie })
  if (i + 1 >= P.anzahl) { melde('Gespeichert. Das war der letzte Kommentar der Liste.'); zeichneListe(); return ladeDetail() }
  await waehle(i + 1)
}
function ablage(d) {
  const voll = haken('Name und Profilbild sind auf dem Bild zu sehen', true), dat = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: () => sende(dat.files[0]) })
  const sende = async f => { if (!f) return; try { const fd = new FormData(); fd.append('datei', f); fd.append('vollstaendig', voll.i.checked ? '1' : '0'); await api(`kommentare/${d.nr}/screenshot`, { form: fd }); P.zeilen[P.i].bilder++; melde('Screenshot verschlüsselt abgelegt.'); await ladeDetail() } catch (e) { melde(e.message, true) } }
  P.sendeBild = sende
  return h('div', {}, h('div.ablage', { id: 'ablage', ondragover: e => { e.preventDefault(); e.currentTarget.classList.add('drueber') }, ondragleave: e => e.currentTarget.classList.remove('drueber'), ondrop: e => { e.preventDefault(); e.currentTarget.classList.remove('drueber'); sende(e.dataTransfer.files[0]) } },
    'Screenshot hierher ziehen, mit Strg+V einfügen oder ', h('button.link', { type: 'button', onclick: () => dat.click() }, 'Datei wählen'), dat), voll)
}
document.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (seite === 'pruefen' && P.d && f && !document.querySelector('dialog')) { e.preventDefault(); P.sendeBild(f) } })
// Neben der Ablage fallen gelassene Dateien nicht im Browser öffnen
for (const t of ['dragover', 'drop']) window.addEventListener(t, e => e.preventDefault())
function frage(titel, t, ja, f) { const x = dialog('klein', h('h2', {}, titel), h('p', {}, t), h('div.reihe', {}, knopf(ja, async () => { await f(); x.close() }, 'gefahr'), abbrechen())) }
function loesche(d) {
  const g = h('input', { type: 'text', placeholder: 'z. B. Löschwunsch der betroffenen Person' })
  const x = dialog('klein', h('h2', {}, d.id + ' endgültig löschen?'), h('p', {}, 'Text, Name, Codierungen und Bilder werden entfernt. Übrig bleiben die leere ID und der Protokolleintrag. Spätere Abrufe holen den Kommentar nicht zurück. Ältere Sicherungen enthalten ihn weiterhin.'), feld('Grund', g, 'Bitte ohne Namen, der Grund steht dauerhaft im Protokoll.'),
    h('div.reihe', {}, knopf('Endgültig löschen', async () => { await api(`kommentare/${d.nr}/loeschen`, { json: { grund: g.value } }); x.close(); await ladeListe() }, 'gefahr'), abbrechen()))
}
function schwaerze(nr) {
  const felder = [], m = h('div.maler', { id: 'maler' }, h('img', { src: `/api/anhaenge/${nr}`, alt: 'Screenshot', draggable: 'false' }))
  const zeichne = () => { m.querySelectorAll('i').forEach(x => x.remove()); for (const f of felder) { const i = h('i'); Object.assign(i.style, { left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%' }); m.append(i) } }
  let a = null
  const ort = e => { const r = m.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))] }
  m.addEventListener('pointerdown', e => { a = ort(e); felder.push({ x: a[0], y: a[1], w: 0, h: 0 }); m.setPointerCapture(e.pointerId) })
  m.addEventListener('pointermove', e => { if (!a) return; const b = ort(e); Object.assign(felder.at(-1), { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }); zeichne() })
  m.addEventListener('pointerup', () => { a = null; if (felder.at(-1).w < .003 || felder.at(-1).h < .003) felder.pop(); zeichne() })
  const x = dialog('', h('h2', {}, 'Name und Profilbild überdecken'), h('p.leise', {}, 'Mit gedrückter Maustaste Rechtecke ziehen. Denk auch an Namen in Antworten und Erwähnungen. Das Original bleibt im Archiv unverändert.'), m, h('br'),
    h('div.reihe', {}, knopf('Geschwärzte Fassung speichern', async () => { await api(`anhaenge/${nr}/schwaerzen`, { json: { felder } }); x.close(); await ladeDetail() }, 'haupt'), knopf('Letztes Rechteck zurück', () => { felder.pop(); zeichne() }), abbrechen()))
}
function abbildung(d) {
  const ps = h('input', { type: 'text', value: 'Person A' }), t = h('textarea', { rows: 4, value: d.text }), b = h('div.bild')
  const hole = f => api(`abbildung/${d.nr}.${f}`, { json: { pseudonym: ps.value, wortlaut: t.value }, blob: true })
  const zeige = async () => { const u = URL.createObjectURL(await hole('png')); b.replaceChildren(h('img', { src: u, alt: 'Vorschau der Abbildung' })) }
  const x = dialog('', h('h2', {}, 'Anonyme Abbildung'), h('p.leise', {}, 'Wörtliche Zitate lassen sich über Suchmaschinen finden. Eine leichte Umformulierung schützt die Person. Kennzeichne sie dann in der Arbeit als Paraphrase.'), feld('Bezeichnung', ps), feld('Wortlaut', t), b, h('br'),
    h('div.reihe', {}, knopf('Vorschau', zeige), ['png', 'pdf', 'svg'].map(f => knopf(f.toUpperCase() + ' laden', async () => { const a = h('a', { href: URL.createObjectURL(await hole(f)), download: `Abbildung_${d.id}.${f}` }); a.click() })), h('button', { type: 'button', onclick: () => x.close() }, 'Schließen')))
  zeige().catch(e => melde(e.message, true))
}
function hilfe() {
  const x = dialog('klein', h('h2', {}, 'Tastenkürzel'), tabelle(['Taste', 'Wirkung'], [['J oder ↓', 'nächster Kommentar'], ['K oder ↑', 'voriger Kommentar'], ['H / N', 'Hass: ja / nein'], ['1 bis 7', 'Kategorie an oder aus'], ['Q W E R T', 'Schweregrad 1 bis 5'], ['G / Z / I', 'Gegenrede / Zitat / Ironie'], ['Enter', 'speichern und weiter'], ['L', 'Original öffnen'], ['/', 'zur Suche'], ['Strg+V', 'Screenshot einfügen']]), h('br'), h('button', { type: 'button', onclick: () => x.close() }, 'Schließen'))
}
document.addEventListener('keydown', e => {
  if (seite !== 'pruefen' || document.querySelector('dialog') || e.ctrlKey || e.metaKey || e.altKey) return
  const z = e.target
  if (/^(TEXTAREA|SELECT)$/.test(z.tagName) || (z.tagName === 'INPUT' && z.type !== 'checkbox')) { if (e.key === 'Escape' || (e.key === 'Enter' && z.type === 'search')) z.blur(); return }
  if (e.key === '?') return hilfe()
  if (e.key === '/') { e.preventDefault(); return $('#suche')?.focus() }
  if (!P.d) return
  const t = e.key.toLowerCase(), k = Object.keys(Z.kategorien)
  const tu = f => { e.preventDefault(); f(); zeichneDetail() }
  if (t === 'j' || e.key === 'ArrowDown') { e.preventDefault(); tue(() => waehle(P.i + 1))() }
  else if (t === 'k' || e.key === 'ArrowUp') { e.preventDefault(); tue(() => waehle(P.i - 1))() }
  else if (t === 'h') tu(() => { P.w.hass = true; P.w.schwere ||= 2 })
  else if (t === 'n') tu(nein)
  else if (/^[1-7]$/.test(t)) tu(() => kategorie(k[t - 1]))
  else if ('qwert'.includes(t) && t.length === 1) tu(() => { P.w.hass = true; P.w.schwere = 'qwert'.indexOf(t) + 1 })
  else if (t === 'g') tu(() => { P.w.gegenrede = !P.w.gegenrede })
  else if (t === 'z') tu(() => { P.w.zitat = !P.w.zitat })
  else if (t === 'i') tu(() => { P.w.ironie = !P.w.ironie })
  else if (t === 'l') { if (sicher(P.d.link)) window.open(P.d.link, '_blank', 'noopener,noreferrer') }
  else if (e.key === 'Enter' && !e.repeat && (z.tagName !== 'BUTTON' || P.detail.contains(z) || P.liste.contains(z)) && z.tagName !== 'A' && z.tagName !== 'SUMMARY') { e.preventDefault(); if (!P.speichert) { P.speichert = true; tue(speichere)().finally(() => { P.speichert = false }) } }
})
async function stichproben() {
  const st = await api('stichproben')
  const zweck = wahl([['test', 'Güte messen (Precision, Recall, F1)'], ['zweitcodierung', 'Zweitcodierung (Cohens Kappa)']], 'test'), n = h('input', { type: 'number', min: 1, max: 5000, value: 200 }), m = wahl([['geschichtet', 'geschichtet (empfohlen)'], ['einfach', 'einfach']], 'geschichtet'), name = h('input', { type: 'text', value: 'Stichprobe ' + (st.length + 1) })
  const a = wahl(E.codierer.map(c => [c, c]), E.codierer[0]), b = wahl(E.codierer.map(c => [c, c]), E.codierer[1]), aus = h('div'), dat = h('input', { type: 'file', accept: '.xlsx' })
  const x = dialog('', h('div.reihe', {}, h('h2', {}, 'Stichproben und Übereinstimmung'), h('button', { type: 'button', onclick: () => x.close() }, 'Schließen')),
    st.length ? h('div.tabelle', {}, h('table', {}, h('tbody', {}, st.map(s => h('tr', {}, h('td', {}, h('b', {}, s.name), h('div.leise', {}, `${s.zweck === 'test' ? 'Gütemessung' : 'Zweitcodierung'}, ${s.methode}, ${s.umfang} aus ${zahl(s.grundgesamtheit)}`), s.zweck === 'test' && s.vorab_geprueft ? h('div.leise', {}, `Achtung: ${s.vorab_geprueft} davon waren vor der Ziehung schon geprüft.`) : null),
      h('td', {}, E.codierer.map(c => h('div', {}, `${c}: ${s.fortschritt[c] || 0} von ${s.umfang}`))), h('td', {}, h('div.reihe', {}, knopf('Codieren', () => { x.close(); P.stichprobe = s.nr; gehe('pruefen') }, 'haupt'), laden(`stichproben/${s.nr}/bogen`, 'Excel-Bogen')))))))) : null,
    h('h3', {}, 'Neue Stichprobe ziehen'), h('p.leise', {}, 'Ziehe die Teststichprobe, bevor du mit dem Prüfen beginnst. Ihre Fälle fließen nie in die Verbesserungsvorschläge ein. „Geschichtet“ nimmt je zur Hälfte auffällige und unauffällige Kommentare und rechnet das wieder heraus.'),
    h('div.reihe.ende', {}, feld('Name', name), feld('Zweck', zweck), feld('Umfang', n), feld('Methode', m), knopf('Ziehen', async () => { await api('stichproben', { json: { name: name.value, umfang: n.value, zweck: zweck.value, methode: m.value } }); x.close(); await stichproben() }, 'haupt')),
    h('h3', {}, 'Ausgefüllten Excel-Bogen einlesen'), h('div.reihe', {}, dat, h('span', {}, 'als'), wahl(E.codierer.map(c => [c, c]), E.codierer[1], { id: 'bogencodierer' }), knopf('Einlesen', async () => { if (!dat.files[0]) throw new Error('Bitte zuerst eine Datei wählen.'); const fd = new FormData(); fd.append('datei', dat.files[0]); fd.append('codierer', x.querySelector('#bogencodierer').value); const r = await api('bogen', { form: fd }); melde(`${r.uebernommen} übernommen, ${r.leer} leer, ${r.fehler.length} fehlerhaft. ` + r.fehler.slice(0, 3).join(' '), r.fehler.length > 0) })),
    h('h3', {}, 'Übereinstimmung berechnen'), h('div.reihe', {}, a, h('span', {}, 'und'), b, knopf('Berechnen', async () => {
      const r = await api('kappa?' + new URLSearchParams({ a: a.value, b: b.value }))
      aus.replaceChildren(!r.n ? h('div.hinweis', {}, 'Die beiden haben noch keine gemeinsamen Kommentare codiert.') : h('div', {}, h('p', {}, `${r.n} gemeinsam codierte Kommentare, davon ${r.blind} ohne Kenntnis des automatischen Urteils.`),
        tabelle(['Merkmal', 'n', 'Übereinstimmung', 'Kappa', '95-%-Intervall', 'Einordnung'], r.zeilen.map(z => [z.merkmal, z.n, pz(z.uebereinstimmung), zahl(z.kappa, 2), z.ki ? `${zahl(z.ki[0], 2)} bis ${zahl(z.ki[1], 2)}` : '–', z.deutung])),
        h('p.leise', {}, 'Einordnung nach Landis und Koch (1977). Bei seltenen Kategorien fällt Kappa auch bei hoher Übereinstimmung niedrig aus.'),
        r.uneinig.length ? h('p', {}, `${r.uneinig.length} abweichend codiert, ${r.uneinig.filter(u => u.geklaert).length} geklärt. `, h('button.link', { type: 'button', onclick: () => { x.close(); ich = Z.konsens; P.stichprobe = null; gehe('pruefen', { filter: { status: 'uneinig' } }) } }, 'Offene im Konsens entscheiden')) : null))
    })), aus)
}

// ---------- Regeln und KI ----------
async function erkennen() {
  const [r, k, v] = await Promise.all([api('regeln'), api('ki?modelle=1'), api('vorschlaege')])
  // KI
  const status = h('div'), umfang = wahl([['verdacht', `nur Regeltreffer (${zahl(k.verdacht)} offen)`], ['offen', `alle offenen (${zahl(k.offen)})`], ['neu', 'alle neu klassifizieren']], 'offen'), hoch = h('input', { type: 'number', min: 1, max: 2000, value: 100 })
  const zeige = z => status.replaceChildren(z.laeuft ? h('div', {}, h('p', {}, `${z.extern ? 'Externe' : 'Lokale'} KI arbeitet: ${z.fertig} von ${z.gesamt}`), h('progress', { max: z.gesamt || 1, value: z.fertig }), knopf('Anhalten', () => api('ki/stopp', { methode: 'POST' }))) : z.gesamt || z.meldung ? h('div.hinweis' + (z.meldung || z.fehler ? '' : '.gut'), {}, z.meldung || `Fertig: ${z.fertig} bearbeitet.`, z.fehler ? ` ${z.fehler} ohne Ergebnis (bleiben offen). Zuletzt: ${z.letzter_fehler}` : '') : '')
  const beobachte = () => { clearInterval(takt); takt = setInterval(async () => { try { const z = (await api('ki')).zustand; zeige(z); if (!z.laeuft) clearInterval(takt) } catch { clearInterval(takt) } }, 1500) }
  zeige(k.zustand); if (k.zustand.laeuft) beobachte()
  const modell = wahl([['', k.modelle.length ? 'Modell wählen' : 'kein Modell gefunden'], ...k.modelle.map(m => [m, m])], k.lokal, { onchange: tue(async e => { await api('einstellungen', { json: { ki: { ollama_modell: e.target.value } } }) }) })
  const kiKarte = h('div.karte', {}, h('h2', {}, 'KI-Klassifikation'), h('p.leise', {}, 'Die KI vergibt Kategorien, Schweregrad, Sicherheit und Begründung. Ihr Urteil geht dem Regelurteil vor, deine Prüfung geht beiden vor.'), status, feld('Welche Kommentare?', umfang),
    h('div.spalten', {}, h('div', {}, h('h3', {}, 'Lokal (empfohlen)'), h('p.leise', {}, 'Läuft über Ollama auf diesem Rechner. Nichts verlässt das Gerät.'), h('div.reihe', {}, modell, knopf('Lokal klassifizieren', async () => { if (!modell.value) throw new Error('Bitte zuerst ein lokales Modell wählen. Die Anleitung zeigt, wie du Ollama einrichtest.'); await api('ki/lokal', { json: { umfang: umfang.value } }); beobachte() }, 'haupt'))),
      h('div', {}, h('h3', {}, 'Extern (Claude-API)'), h('p.leise', {}, 'Sendet Texte ohne erkannte Namen an Anthropic. Du siehst vorher genau, was gesendet wird, und musst zustimmen.'), h('div.reihe', {}, h('label', {}, 'höchstens ', hoch), knopf('Vorschau ansehen', async () => freigabe(await api('ki/extern/vorschau', { json: { umfang: umfang.value, hoechstens: hoch.value } })))), !k.extern_schluessel && h('p.leise', {}, 'Es ist noch kein Schlüssel hinterlegt (Einstellungen).'))),
    h('details', {}, h('summary', {}, `Anweisung an die KI (Stand ${k.prompt.version}, ${k.prompt.beispiele.length} Beispiele)`), (() => {
      const t = h('textarea', { rows: 16, value: k.prompt.anweisung }), weg = new Set()
      return [t, k.prompt.beispiele.map(b => { const x = haken(`${b.text} → ${b.richtig.hass ? b.richtig.kategorien.map(kat).join(', ') || 'Hass' : 'kein Hass'}`, true); x.i.onchange = () => x.i.checked ? weg.delete(b.nr) : weg.add(b.nr); return x }), knopf('Als neuen Stand speichern', async () => { await api('ki/prompt', { json: { anweisung: t.value, ohne_beispiele: [...weg] } }); gehe('erkennen') })]
    })()),
    k.freigaben.length ? h('details', {}, h('summary', {}, 'Bisherige Freigaben'), tabelle(['Zeit', 'Wer', 'Modell', 'Freigegeben', 'Anfragen gesendet'], k.freigaben.map(f => [datum(f.zeit), f.wer, f.modell, f.anzahl, f.gesendet]))) : null)
  function freigabe(f) {
    const ok = haken('Ich habe die Texte geprüft, sie enthalten keine Namen, und ich stimme der Übermittlung an Anthropic (USA) zu.')
    const los = knopf(`${f.anzahl} Kommentare senden`, async () => { await api('ki/extern/start', { json: { schluessel: f.schluessel, zustimmung: ok.i.checked } }); x.close(); beobachte() }, 'haupt')
    los.disabled = true; ok.i.onchange = () => { los.disabled = !ok.i.checked }
    const x = dialog('', h('h2', {}, 'Diese Texte an die externe KI senden?'), h('p', {}, `${f.anzahl} von ${f.offen} offenen Kommentaren, Modell ${f.modell}, grob ${zahl(f.tokens)} Tokens` + (f.kosten !== null ? `, geschätzt ${zahl(f.kosten, 2)} US-Dollar.` : '.')),
      h('p', {}, 'Die automatische Entfernung findet nicht jeden Namen. Siehst du noch einen, brich ab, trage ihn unter Einstellungen in die Namensliste ein und öffne die Vorschau neu.'),
      h('div.gesendet', { tabindex: 0 }, f.faelle.map(z => h('p', {}, h('b', {}, z.id + ' '), z.inhalt))), h('details', {}, h('summary', {}, 'Mitgesendete Anweisung'), h('pre.gesendet', {}, f.system)), ok, h('div.reihe', {}, los, abbrechen()))
  }
  // Vorschläge
  const aw = { regeln: new Set(), begriffe: new Set(), beispiele: new Set() }
  const vh = (s, id, t) => { const x = haken(t); x.i.onchange = () => x.i.checked ? aw[s].add(id) : aw[s].delete(id); return x }
  const vorschlaege = h('div.karte', {}, h('h2', {}, 'Aus deinen Prüfungen lernen'), h('p.leise', {}, `Grundlage: ${v.geprueft} geprüfte Kommentare. ${v.test_ausgeschlossen} Fälle aus Teststichproben bleiben außen vor. Nichts ändert sich ohne deine Auswahl.`),
    !v.regeln.length && !v.begriffe.length && !v.beispiele.length ? h('p', {}, 'Noch keine Vorschläge. Sie entstehen, sobald du mehr Kommentare geprüft hast.') : [
      v.regeln.length ? [h('h3', {}, 'Regeln anpassen'), v.regeln.map(x => vh('regeln', x.nr, `„${x.muster}“: ${x.richtig} von ${x.geprueft} Treffern richtig → ${x.aktion === 'abschalten' ? 'abschalten' : `Sicherheit von ${zahl(x.sicherheit, 2)} auf ${zahl(x.neu, 2)}`}`))] : null,
      v.begriffe.length ? [h('h3', {}, 'Neue Stichwörter'), v.begriffe.map(x => vh('begriffe', x.begriff, `„${x.begriff}“: in ${x.hass} Hasskommentaren und ${x.ohne} anderen, ${x.uebersehen}-mal übersehen → ${x.kategorien.map(kat).join(', ')}, Grad ${x.schwere}`))] : null,
      v.beispiele.length ? [h('h3', {}, 'Korrigierte Fälle als Beispiele für die KI (höchstens 20)'), v.beispiele.map(x => vh('beispiele', x.nr, `${x.id}: ${x.text.slice(0, 160)} → ${x.richtig.hass ? x.richtig.kategorien.map(kat).join(', ') || 'Hass' : 'kein Hass'} (${x.quelle} lag falsch)`))] : null, h('br'),
      knopf('Auswahl übernehmen', async () => { const o = Object.fromEntries(Object.entries(aw).map(([s, m]) => [s, [...m]])); if (!Object.values(o).flat().length) throw new Error('Bitte zuerst etwas auswählen.'); const e = await api('vorschlaege', { json: o }); melde(`${e.regeln} Regeländerungen und ${e.beispiele} Beispiele übernommen.`); gehe('erkennen') }, 'haupt')])
  // Regeln
  const test = h('input', { type: 'text', placeholder: 'Text eingeben, z. B. „So ein 4bsch4um“' }), te = h('div')
  const suche = h('input', { type: 'search', placeholder: 'Regeln durchsuchen', oninput: () => male() }), tb = h('tbody')
  const male = () => tb.replaceChildren(...r.regeln.filter(x => (x.muster + x.notiz + x.kategorien.map(kat)).toLowerCase().includes(suche.value.toLowerCase())).map(x => h('tr', {}, h('td', {}, h('code', {}, x.muster), x.notiz && h('div.leise', {}, x.notiz)), h('td', {}, x.art), h('td', {}, x.marker ? h('span.marke.info', {}, Z.marker[x.marker]) : x.kategorien.map(c => h('span.marke', {}, kat(c)))),
    h('td.zahl', {}, x.marker ? '–' : x.schwere), h('td.zahl', {}, zahl(x.sicherheit, 2)), h('td.zahl', {}, x.treffer[0] ? h('button.link', { type: 'button', onclick: () => gehe('pruefen', { filter: { regel: x.nr } }) }, zahl(x.treffer[0])) : 0), h('td', {}, x.aktiv ? 'aktiv' : h('span.marke.warn', {}, 'aus')), h('td', {}, knopf('Bearbeiten', () => regel(x), 'link')))))
  male()
  function regel(x = { art: 'stichwort', muster: '', kategorien: [], marker: '', schwere: 2, sicherheit: .8, aktiv: 1, notiz: '' }) {
    const art = wahl(r.arten.map(a => [a, { stichwort: 'Stichwort (mit Schreibvarianten)', regex: 'Regulärer Ausdruck', emoji: 'Emoji', code: 'Code (genaue Zeichenfolge)', marker: 'Marker (Gegenrede, Zitat, Ironie)' }[a]]), x.art, { onchange: () => um() }), mu = h('input', { type: 'text', value: x.muster }), ks = Object.entries(Z.kategorien).map(([c, t]) => { const l = haken(t, x.kategorien.includes(c)); l.c = c; return l })
    const ma = wahl(Object.entries(Z.marker), x.marker), s = wahl([1, 2, 3, 4, 5].map(n => [n, `${n}: ${Z.schweregrade[n]}`]), x.schwere || 2), si = h('input', { type: 'number', min: .05, max: 1, step: .05, value: x.sicherheit }), ak = haken('Regel ist aktiv', x.aktiv), no = h('input', { type: 'text', value: x.notiz })
    const kb = h('div', {}, h('b', {}, 'Kategorien'), ks, feld('Schweregrad', s)), mb = feld('Marker', ma), um = () => { kb.hidden = art.value === 'marker'; mb.hidden = !kb.hidden }
    um()
    const g = dialog('klein', h('h2', {}, x.nr ? 'Regel bearbeiten' : 'Neue Regel'), feld('Art', art), feld('Muster', mu, 'Bei Stichwörtern steht * für beliebige Buchstaben, z. B. umvolk*.'), kb, mb, feld('Sicherheit (0 bis 1)', si, 'Ab 0,5 gilt ein Treffer als Hass, darunter als Verdacht.'), feld('Notiz', no), ak,
      h('div.reihe', {}, knopf('Speichern', async () => { await api('regeln', { json: { nr: x.nr, art: art.value, muster: mu.value, kategorien: ks.filter(l => l.i.checked).map(l => l.c), marker: ma.value, schwere: s.value, sicherheit: si.value, aktiv: ak.i.checked, notiz: no.value } }); g.close(); melde('Gespeichert. Alle Kommentare wurden neu bewertet.'); gehe('erkennen') }, 'haupt'), abbrechen()))
  }
  return [h('h1', {}, 'Regeln und KI'), kiKarte, vorschlaege, h('div.karte', {}, h('div.reihe', {}, h('h2', {}, `Regeln (Stand ${r.version})`), knopf('Neue Regel', () => regel())),
    h('p.leise', {}, 'Die Startliste ist ein Ausgangspunkt, kein geprüftes Lexikon. Passe sie an dein Material an und miss danach die Güte.'),
    h('form.reihe', { onsubmit: tue(async () => { const e = await api('regeln/testen', { json: { text: test.value } }); te.replaceChildren(h('p.kommentar', {}, markiert(test.value, e.funde)), urteilMarken({ ...e, verdacht: !e.hass && e.kategorien.length, ...Object.fromEntries(e.marker.map(m => [m, 1])) }).flat().filter(Boolean).reduce((p, c) => (p.append(c), p), h('div')), h('p.leise', {}, `Sicherheit ${pz(e.sicherheit)}. Treffer: ${e.funde.map(f => f.muster).join(', ') || 'keine'}`)) }) }, h('b', {}, 'Ausprobieren'), test, h('button', {}, 'Testen')), te, h('br'), suche,
    h('div.tabelle', {}, h('table', {}, h('thead', {}, h('tr', {}, ['Muster', 'Art', 'Kategorien', 'Grad', 'Sicherheit', 'Treffer', '', ''].map(x => h('th', {}, x)))), tb)), h('details', {}, h('summary', {}, 'Frühere Stände'), tabelle(['Stand', 'Zeit', 'Anlass'], r.staende.map(s => [s.version, datum(s.zeit), s.grund]))))]
}

// ---------- Auswerten ----------
let basis = 'alle'
async function auswerten() {
  const [d, st] = await Promise.all([api('auswertung?basis=' + basis), api('stichproben')]), k = d.kennzahlen
  const g = h('div'), test = st.filter(s => s.zweck === 'test'), sw = wahl(test.map(s => [s.nr, s.name]), test[0]?.nr, { onchange: tue(() => zeigeG()) })
  const formate = (n, q) => h('div.reihe', {}, h('span.leise', {}, 'Laden:'), ['png', 'pdf', 'svg'].map(f => h('a', { href: `/api/bild/${n}.${f}?${q}&laden=1`, download: '' }, f.toUpperCase())))
  async function zeigeG() {
    const x = await api('guete/' + sw.value), w = z => z === null ? '–' : zahl(z, 2), ki = z => z ? ` (${zahl(z[0], 2)}–${zahl(z[1], 2)})` : ''
    g.replaceChildren(...[!x.n && h('p', {}, 'Diese Stichprobe ist noch nicht codiert.'), x.offen && x.n ? h('div.hinweis', {}, `${x.offen} Fälle sind noch offen, die Werte sind vorläufig.`) : null, x.nicht_blind ? h('div.hinweis', {}, `${x.nicht_blind} Fälle wurden mit Kenntnis des automatischen Urteils geprüft. Das kann die Werte schönen.`) : null,
      x.schicht_fehlt?.length ? h('div.hinweis', {}, `Aus der Gruppe „${x.schicht_fehlt.join(', ')}“ ist noch nichts codiert. Bis dahin sind die Werte nicht aussagekräftig.`) : null,
      x.praevalenz && h('p', {}, h('b', {}, `Hochgerechneter Anteil der Hasskommentare: ${pz(x.praevalenz.anteil)}`), ` (95-%-Intervall ${pz(x.praevalenz.ki[0])} bis ${pz(x.praevalenz.ki[1])}, n = ${x.n})`),
      ...(x.verfahren || []).map(v => h('div', {}, h('h3', {}, `${v.name}: ${v.versionen.join('; ')}, n = ${v.n}`), tabelle(['Merkmal', 'Precision', 'Recall', 'F1', 'richtig erkannt', 'falscher Alarm', 'übersehen'], v.zeilen.map(z => [z.merkmal, w(z.precision) + ki(z.precision_ki), w(z.recall) + ki(z.recall_ki), w(z.f1) + ki(z.f1_ki), z.tp, z.fp, z.fn])))),
      x.n ? h('div.bild', {}, h('img', { src: `/api/bild/guete.svg?stichprobe=${sw.value}`, alt: 'Precision, Recall und F1 je Merkmal' }), formate('guete', 'stichprobe=' + sw.value)) : null].filter(Boolean))
  }
  if (test.length) await zeigeG()
  return [h('div.reihe', {}, h('h1', {}, 'Auswerten'), wahl([['alle', 'Alle Kommentare (Prüfung, sonst Automatik)'], ['geprueft', 'Nur von Hand geprüfte']], basis, { 'aria-label': 'Grundlage', onchange: e => { basis = e.target.value; gehe('auswerten') } })),
    basis === 'geprueft' && h('div.hinweis', {}, 'Geprüfte Kommentare sind meist keine Zufallsauswahl. Anteile daraus gelten nicht für alle Kommentare.'),
    h('div.zahlen', {}, [[zahl(k.kommentare), 'Kommentare'], [zahl(k.hass), 'Hasskommentare'], [pz(k.anteil), 'Anteil (Rohwert)'], ...Object.entries(k.marker).map(([m, n]) => [zahl(n), Z.marker[m]])].map(([w, t]) => h('div', {}, h('b', {}, w), h('span', {}, t)))),
    h('div.karte', {}, h('h2', {}, 'Güte der Erkennung'), test.length ? [h('label', {}, 'Stichprobe ', sw), g] : h('p', {}, 'Dafür brauchst du eine Teststichprobe: Prüfen → Stichproben und Übereinstimmung.')),
    d.bilder.map(b => { const t = d.tabellen[b.name], bild = h('div.bild', {}, h('img', { src: `/api/bild/${b.name}.svg?basis=${basis}`, alt: 'Diagramm: ' + b.titel, onerror: () => bild.replaceChildren(h('p.leise', {}, 'Dafür reichen die Daten noch nicht.')) }), formate(b.name, 'basis=' + basis))
      return h('div.karte', {}, h('h2', {}, b.titel), bild, b.name === 'themen' && h('p.leise', {}, d.themen_hinweis), t.zeilen.length ? h('details', {}, h('summary', {}, 'Als Tabelle'), tabelle(t.spalten, t.zeilen)) : null) })]
}

// ---------- Belege und Export ----------
async function belegen() {
  const m = await api('export/methodenteil?vorschau=1'), text = haken('Kommentartexte mit ausgeben (Namen ersetzt)', true), b = wahl([['alle', 'alle Kommentare'], ['geprueft', 'nur geprüfte']], 'alle'), ids = h('input', { type: 'text', placeholder: 'K000001, K000017' }), aus = h('div'), prot = h('div')
  const hole = u => { const a = h('a', { href: u, download: '' }); document.body.append(a); a.click(); a.remove() }
  return [h('h1', {}, 'Belege und Export'), h('div.spalten', {},
    h('div.karte', {}, h('h2', {}, 'Daten für die Arbeit'), h('p.leise', {}, 'ZIP mit CSV, Excel, SPSS-Datei, R-Skript und Variablenliste. Ohne Namen, Links und Plattform-IDs.'), feld('Umfang', b), text, knopf('Export laden', () => hole(`/api/export/paket?basis=${b.value}&text=${text.i.checked ? 1 : 0}`), 'haupt')),
    h('div.karte', {}, h('h2', {}, 'Quellenbericht'), h('div.hinweis', {}, 'Enthält Klarnamen und Profilbilder. Die PDF-Datei ist nicht mehr verschlüsselt: sicher aufbewahren, nicht in die Arbeit übernehmen.'), feld('Kommentar-IDs', ids), knopf('PDF laden', async () => { if (!/\d/.test(ids.value)) throw new Error('Bitte mindestens eine ID angeben.'); const bl = await api('export/quellenbericht?ids=' + encodeURIComponent(ids.value), { blob: true }); const a = h('a', { href: URL.createObjectURL(bl), download: 'Quellenbericht.pdf' }); a.click() }, 'haupt')),
    h('div.karte', {}, h('h2', {}, 'Archiv prüfen'), h('p.leise', {}, 'Rechnet alle Prüfsummen und die Kette des Änderungsprotokolls nach.'), knopf('Prüfen', async () => { const r = await api('archiv/pruefen', { methode: 'POST' }); aus.replaceChildren(h('div.hinweis' + (r.ok ? '.gut' : '.schlecht'), {}, r.ok ? `Unversehrt: ${r.kommentare} Kommentare, ${r.bilder} Bilder. Protokoll: ${r.protokoll}` : r.fehler.slice(0, 20).map(f => h('div', {}, f)))) }), aus),
    h('div.karte', {}, h('h2', {}, 'Sicherung'), h('p.leise', {}, 'Legt eine verschlüsselte Kopie des Projekts im Datenordner an. Kopiere sie auf einen zweiten Datenträger.'), knopf('Sicherung anlegen', async e => { const k = e.currentTarget.parentNode, r = await api('sicherung'); k.append(h('div.hinweis.gut', {}, `Gespeichert: ${r.datei} (${zahl(r.groesse / 1e6, 1)} MB)`)) }))), h('br'),
  h('div.karte', {}, h('div.reihe', {}, h('h2', {}, 'Entwurf für den Methodenteil'), laden('export/methodenteil', 'Als Word-Datei laden', 'haupt')), m.map(([a, i]) => a === 'h' ? h('h3', {}, i) : a === 'tabelle' ? tabelle(i[0], i.slice(1)) : a === 'offen' ? h('div.hinweis', {}, 'Ergänzen: ' + i) : h('p', {}, i))),
  h('div.karte', {}, h('h2', {}, 'Änderungsprotokoll'), knopf('Letzte 200 Einträge zeigen', async () => prot.replaceChildren(tabelle(['Nr.', 'Zeit', 'Wer', 'Vorgang', 'ID', 'Einzelheiten'], (await api('protokoll')).map(p => [p.nr, p.zeit, p.wer, p.aktion.replaceAll('_', ' '), p.id, p.details])))), prot)]
}

// ---------- Einstellungen ----------
async function einstellungen() {
  E = await api('einstellungen')
  const i = E.instagram, k = E.ki, speichern = async x => { await api('einstellungen', { json: x }); E = await api('einstellungen'); if (!E.codierer.includes(ich) && ich !== Z.konsens) ich = E.codierer[0]; melde('Gespeichert.'); gehe('einstellungen') }
  const fr = h('textarea', { rows: 2, value: E.forschungsfrage }), be = h('input', { type: 'date', value: E.beginn }), co = h('input', { type: 'text', value: E.codierer.join(', ') }), na = h('textarea', { rows: 3, value: E.namensliste.join('\n') })
  const zu = wahl([['instagram', 'Instagram-Login (eigene Beiträge)'], ['facebook', 'Facebook-Login (auch fremde Konten und Hashtags)']], i.zugang), to = h('input', { type: 'password', autocomplete: 'off', placeholder: i.token ? 'hinterlegt, zum Ersetzen neu eingeben' : '' }), ko = h('input', { type: 'text', value: i.konto_id, inputmode: 'numeric' }), ve = h('input', { type: 'text', value: i.version })
  const ol = h('input', { type: 'text', value: k.ollama_url }), au = haken('Nach jedem Abruf neue Verdachtsfälle automatisch lokal klassifizieren', k.nach_abruf_lokal), em = h('input', { type: 'text', value: k.extern_modell, list: 'modelle' }), es = h('input', { type: 'password', autocomplete: 'off', placeholder: k.extern_schluessel ? 'hinterlegt, zum Ersetzen neu eingeben' : '' })
  const p1 = h('input', { type: 'password', autocomplete: 'current-password' }), p2 = h('input', { type: 'password', autocomplete: 'new-password' })
  return [h('h1', {}, 'Einstellungen'), h('div.spalten', {},
    h('div.karte', {}, h('h2', {}, 'Untersuchung'), feld('Forschungsfrage', fr), feld('Beginn der Erhebung', be), feld('Codierende Personen (mit Komma getrennt)', co), feld('Namensliste (ein Name je Zeile)', na, 'Diese Namen werden vor externer KI und in allen Exporten zusätzlich ersetzt.'), knopf('Speichern', () => speichern({ forschungsfrage: fr.value, beginn: be.value, codierer: co.value.split(','), namensliste: na.value.split('\n') }), 'haupt')),
    h('div.karte', {}, h('h2', {}, 'Instagram-Zugang'), h('p.leise', {}, 'Wie du den Schlüssel bekommst, steht in der Anleitung, Abschnitt 4.'), feld('Art des Zugangs', zu), feld('Zugriffsschlüssel (Access Token)', to), feld('Instagram-Konto-ID', ko, 'Beim Facebook-Login nötig, sonst leer lassen.'), feld('API-Version', ve),
      h('div.reihe', {}, knopf('Speichern', () => speichern({ instagram: { zugang: zu.value, token: to.value, konto_id: ko.value.trim(), version: ve.value.trim() } }), 'haupt'), i.token && knopf('Verbindung testen', async () => { const r = await api('instagram/pruefen', { methode: 'POST' }); melde(`Verbunden mit @${r.konto}`) }), i.token && knopf('Schlüssel löschen', () => speichern({ instagram: { token_loeschen: true } }), 'gefahr'))),
    h('div.karte', {}, h('h2', {}, 'KI'), feld('Adresse von Ollama (lokale KI)', ol), au, feld('Externes Modell', em), h('datalist', { id: 'modelle' }, ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'].map(m => h('option', { value: m }))), feld('Schlüssel für die Claude-API', es, 'Wird verschlüsselt gespeichert. Gesendet wird erst nach deiner Zustimmung im Einzelfall.'),
      h('div.reihe', {}, knopf('Speichern', () => speichern({ ki: { ollama_url: ol.value.trim(), nach_abruf_lokal: au.i.checked, extern_modell: em.value.trim(), extern_schluessel: es.value } }), 'haupt'), k.extern_schluessel && knopf('Schlüssel löschen', () => speichern({ ki: { schluessel_loeschen: true } }), 'gefahr'))),
    h('div.karte', {}, h('h2', {}, 'Passwort ändern'), feld('Bisheriges Passwort', p1), feld('Neues Passwort (mindestens 10 Zeichen)', p2), knopf('Ändern', async () => { await api('passwort', { json: { alt: p1.value, neu: p2.value } }); p1.value = p2.value = ''; melde('Passwort geändert.') }), h('p.leise', {}, 'Ältere Sicherungen behalten ihr altes Passwort.')))]
}
start().catch(e => melde(e.message, true))
