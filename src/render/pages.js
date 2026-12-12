// Convierte una revista en páginas (HTML) para el lector:
// portada → editorial (entradilla + índice) → una página por bloque →
// cronología (si hace falta para cuadrar las páginas) → contraportada.
import { profile, ui } from '../data/cv.js';
import { L, dateRange, yearRange, email, pad2, itemName, itemNote, escapeHtml as e } from '../lib/format.js';

function head(mag, idx, lang) {
  return `<header class="pg__head"><span>${e(L(mag.title, lang))} · ${pad2(idx + 1)}</span><span>${e(profile.name)}</span></header>`;
}

function foot(n, lang) {
  return `<footer class="pg__foot"><span>${e(ui[lang].edition)}</span><span>${n}</span></footer>`;
}

function entryBody(b, lang) {
  const meta = [dateRange(b, lang), L(b.place, lang)].filter(Boolean).join(' · ');
  return `<article class="pg__entry">
    ${meta ? `<p class="pg__kicker">${e(meta)}</p>` : ''}
    <h3 class="pg__org">${e(L(b.org, lang))}</h3>
    <p class="pg__role">${e(L(b.role, lang))}</p>
    ${b.summary ? `<p class="pg__summary">${e(L(b.summary, lang))}</p>` : ''}
    ${b.points?.length ? `<ul class="pg__points">${b.points.map((p) => `<li>${e(L(p, lang))}</li>`).join('')}</ul>` : ''}
  </article>`;
}

function listBody(b, lang) {
  return `<section class="pg__list">
    <h3 class="pg__label">${e(L(b.heading, lang))}</h3>
    ${b.note ? `<p class="pg__listNote">${e(L(b.note, lang))}</p>` : ''}
    <ul>${b.items
      .map((i) => {
        const note = itemNote(i, lang);
        return `<li>${e(itemName(i, lang))}${note ? `<small>${e(note)}</small>` : ''}</li>`;
      })
      .join('')}</ul>
  </section>`;
}

function lede(mag, lang) {
  return mag.intro ? `<p class="pg__lede">${e(L(mag.intro, lang))}</p>` : '';
}

/** Agrupa bloques en páginas: entradas sin detalle y listas van de dos en dos. */
function groupBlocks(blocks) {
  const groups = [];
  for (const b of blocks) {
    const light = b.type === 'list' || (b.type === 'entry' && !b.summary && !(b.points?.length > 1));
    const last = groups[groups.length - 1];
    if (light && last && last.light && last.items.length < 2 && last.type === b.type) last.items.push(b);
    else groups.push({ type: b.type, light, items: [b] });
  }
  return groups;
}

function pagesFor(g) {
  return 1 + (g.type === 'contact' || (g.type === 'text' && g.items[0].facts?.length) ? 1 : 0);
}

/**
 * @returns {{kind:string, html:string, label:string}[]}
 */
export function buildPages(mag, idx, total, lang, coverUrl, next) {
  const T = ui[lang];
  const title = L(mag.title, lang);
  const pages = [];
  const add = (kind, inner, label) => {
    const n = pages.length + 1;
    pages.push({ kind, label: label || title, html: inner(n) });
  };

  add('cover', () => `<img class="pg__cover" src="${coverUrl}" alt="${e(title)}" draggable="false" />`, title);

  const groups = groupBlocks(mag.blocks);
  const entries = mag.blocks.filter((b) => b.type === 'entry');
  const dated = entries.filter((b) => b.start);
  const hasEditorial = mag.intro && mag.editorial !== false && entries.length > 0;
  const bodyPages = groups.reduce((n, g) => n + pagesFor(g), 0);
  const base = 1 + (hasEditorial ? 1 : 0) + bodyPages + 1;
  const withTimeline = base % 2 === 1 && dated.length > 0;
  let firstWithLede = !hasEditorial;

  // Editorial: entradilla + índice de la revista
  if (hasEditorial) {
    let p = pages.length + 2;
    const rows = [];
    for (const g of groups) {
      g.items.forEach((b) => rows.push({ name: b.type === 'entry' ? L(b.org, lang) : L(b.heading, lang), page: p }));
      p += pagesFor(g);
    }
    if (withTimeline) rows.push({ name: T.timeline, page: p });
    add(
      'editorial',
      (n) => `<div class="pg">${head(mag, idx, lang)}<div class="pg__body">
        <p class="pg__kicker">${e(T.editorial)}</p>
        <h2 class="pg__title">${e(title)}</h2>
        <p class="pg__lede pg__lede--big">${e(L(mag.intro, lang))}</p>
        <ol class="pg__toc">${rows
          .map(
            (r) =>
              `<li><button type="button" data-goto="${r.page - 1}"><span>${e(r.name)}</span><i></i><span>${r.page}</span></button></li>`
          )
          .join('')}</ol>
      </div>${foot(n, lang)}</div>`
    );
  }

  for (const g of groups) {
    const b = g.items[0];
    const ld = firstWithLede && b.type !== 'text' ? lede(mag, lang) : '';
    if (ld) firstWithLede = false;
    if (b.type === 'entry') {
      add('entry', (n) => `<div class="pg">${head(mag, idx, lang)}<div class="pg__body">${ld}${g.items.map((x) => entryBody(x, lang)).join('<hr class="pg__sep" />')}</div>${foot(n, lang)}</div>`, L(b.org, lang));
    } else if (b.type === 'list') {
      add('list', (n) => `<div class="pg">${head(mag, idx, lang)}<div class="pg__body">${ld}${g.items.map((x) => listBody(x, lang)).join('')}</div>${foot(n, lang)}</div>`, L(b.heading, lang));
    } else if (b.type === 'text') {
      firstWithLede = false;
      add(
        'text',
        (n) => `<div class="pg">${head(mag, idx, lang)}<div class="pg__body">
          <h2 class="pg__title">${e(L(b.heading, lang))}</h2>
          ${b.paragraphs.map((p) => `<p class="pg__para">${e(L(p, lang))}</p>`).join('')}
        </div>${foot(n, lang)}</div>`
      );
      if (b.facts?.length) {
        add(
          'facts',
          (n) => `<div class="pg">${head(mag, idx, lang)}<div class="pg__body">
            <dl class="pg__facts">${b.facts
              .map((f) => `<div><dt>${e(L(f.label, lang))}</dt><dd>${e(L(f.value, lang))}</dd></div>`)
              .join('')}</dl>
            ${
              b.now
                ? `<h3 class="pg__label pg__nowLabel">${e(L(b.now.heading, lang))}</h3>
            <dl class="pg__facts pg__facts--now">${b.now.items
              .map((f) => `<div><dt>${e(L(f.label, lang))}</dt><dd>${e(L(f.value, lang))}</dd></div>`)
              .join('')}</dl>`
                : ''
            }
            <p class="pg__links"><a href="${e(profile.linkedin)}" target="_blank" rel="me noopener">LinkedIn</a> · <a href="${e(profile.github)}" target="_blank" rel="me noopener">GitHub</a></p>
          </div>${foot(n, lang)}</div>`
        );
      }
    } else if (b.type === 'contact') {
      add(
        'contact',
        (n) => `<div class="pg">${head(mag, idx, lang)}<div class="pg__body">
          ${ld}
          ${b.note ? `<p class="pg__para pg__para--sm">${e(L(b.note, lang))}</p>` : ''}
          <ul class="pg__contact">
            <li><span class="pg__label">${e(T.email)}</span><a href="mailto:${e(email())}">${e(email())}</a></li>
            <li><span class="pg__label">LinkedIn</span><a href="${e(profile.linkedin)}" target="_blank" rel="me noopener">linkedin.com/in/carlosssainz</a></li>
            <li><span class="pg__label">GitHub</span><a href="${e(profile.github)}" target="_blank" rel="me noopener">github.com/carlosssainz</a></li>
          </ul>
        </div>${foot(n, lang)}</div>`
      );
      add(
        'download',
        (n) => `<div class="pg">${head(mag, idx, lang)}<div class="pg__body pg__body--center">
          <p class="pg__kicker">CV · PDF</p>
          <a class="pg__button" href="${e(profile.cvPdf)}" download>${e(T.downloadCv)}</a>
          <p class="pg__small">${e(L(profile.headline, lang))}</p>
        </div>${foot(n, lang)}</div>`
      );
    }
  }

  // Cronología: los mismos datos, ordenados en el tiempo
  if (withTimeline) {
    const sorted = [...dated].sort((a, b) => a.start.localeCompare(b.start));
    add(
      'timeline',
      (n) => `<div class="pg">${head(mag, idx, lang)}<div class="pg__body">
        <p class="pg__kicker">${e(title)}</p>
        <h2 class="pg__title">${e(T.timeline)}</h2>
        <ol class="pg__timeline">${sorted
          .map(
            (b) => `<li>
              <span class="tl__years">${e(yearRange(b, lang))}</span>
              <span class="tl__org">${e(L(b.org, lang))}</span>
              <span class="tl__role">${e(L(b.role, lang))}</span>
              <span class="tl__dates">${e(dateRange(b, lang))}</span>
            </li>`
          )
          .join('')}</ol>
      </div>${foot(n, lang)}</div>`,
      T.timeline
    );
  }

  // En doble página la contraportada debe quedar a la izquierda: total par.
  if ((pages.length + 1) % 2 === 1) {
    add('blank', (n) => `<div class="pg pg--blank">${head(mag, idx, lang)}<div class="pg__body pg__body--center"><p class="pg__mark">${e(title)}</p></div>${foot(n, lang)}</div>`);
  }

  add(
    'back',
    () => `<div class="pg pg--back"><div class="pg__body pg__body--center">
      <p class="pg__kicker">${e(T.nextMagazine)}</p>
      <button type="button" class="pg__next" data-next="${next.index}">${e(L(next.mag.title, lang))} <span aria-hidden="true">→</span></button>
      ${next.mag.intro ? `<p class="pg__small pg__nextIntro">${e(L(next.mag.intro, lang))}</p>` : ''}
    </div><footer class="pg__foot"><span>${e(profile.name)}</span><span>${pad2(idx + 1)} / ${pad2(total)}</span></footer></div>`
  );
  return pages;
}
