// HTML semántico con todo el currículum. Se inyecta en index.html al compilar
// (buscadores, lectores sin JavaScript) y se regenera al cambiar de idioma.
import { profile, magazines, ui } from '../data/cv.js';
import { L, dateRange, itemName, itemNote, escapeHtml as e } from '../lib/format.js';

function block(b, lang) {
  switch (b.type) {
    case 'text':
      return `<div class="sc-text">${b.paragraphs.map((p) => `<p>${e(L(p, lang))}</p>`).join('')}${
        b.facts
          ? `<dl>${b.facts.map((f) => `<dt>${e(L(f.label, lang))}</dt><dd>${e(L(f.value, lang))}</dd>`).join('')}</dl>`
          : ''
      }${
        b.now
          ? `<h3>${e(L(b.now.heading, lang))}</h3><dl>${b.now.items
              .map((f) => `<dt>${e(L(f.label, lang))}</dt><dd>${e(L(f.value, lang))}</dd>`)
              .join('')}</dl>`
          : ''
      }</div>`;
    case 'entry': {
      const dates = dateRange(b, lang);
      const meta = [dates, L(b.place, lang)].filter(Boolean).join(' · ');
      return `<article class="sc-entry">
  <h3>${e(L(b.role, lang))} — ${e(L(b.org, lang))}</h3>
  ${meta ? `<p class="sc-meta">${e(meta)}</p>` : ''}
  ${b.summary ? `<p>${e(L(b.summary, lang))}</p>` : ''}
  ${b.points?.length ? `<ul>${b.points.map((p) => `<li>${e(L(p, lang))}</li>`).join('')}</ul>` : ''}
</article>`;
    }
    case 'list':
      return `<div class="sc-list"><h3>${e(L(b.heading, lang))}</h3>${b.note ? `<p>${e(L(b.note, lang))}</p>` : ''}<ul>${b.items
        .map((i) => `<li>${e(itemName(i, lang))}${itemNote(i, lang) ? ` (${e(itemNote(i, lang))})` : ''}</li>`)
        .join('')}</ul></div>`;
    case 'contact':
      return `${b.note ? `<p>${e(L(b.note, lang))}</p>` : ''}<ul class="sc-contact">
  <li>${e(ui[lang].email)}: <span data-email>${e(profile.emailParts[0])} [at] ${e(profile.emailParts[1])}</span></li>
  <li><a href="${e(profile.linkedin)}" rel="me noopener">LinkedIn</a></li>
  <li><a href="${e(profile.github)}" rel="me noopener">GitHub</a></li>
  <li><a href="${e(profile.cvPdf)}" download>${e(ui[lang].downloadCv)}</a></li>
</ul>`;
    default:
      return '';
  }
}

export function renderStatic(lang = 'es') {
  return `<header class="sc-header">
  <h1>${e(profile.name)}</h1>
  <p>${e(L(profile.headline, lang))} · ${e(L(profile.location, lang))}</p>
</header>
${magazines
  .map(
    (m) => `<section class="sc-section" id="s-${e(m.id)}" aria-labelledby="h-${e(m.id)}">
  <h2 id="h-${e(m.id)}">${e(L(m.title, lang))}</h2>
  ${m.intro ? `<p class="sc-intro">${e(L(m.intro, lang))}</p>` : ''}
  ${m.blocks.map((b) => block(b, lang)).join('\n')}
</section>`
  )
  .join('\n')}`;
}
