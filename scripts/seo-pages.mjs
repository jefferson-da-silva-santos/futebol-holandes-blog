/* Uma página por notícia, categoria e clube, com os dados da API na hora do build. */
const API = (process.env.API_URL || 'https://deeppink-chimpanzee-322958.hostingersite.com').replace(/\/$/, '');
const plain = (html) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const cut = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/[\s,;:.]+\S*$/, '')}…`);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const slugOf = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
const get = async (path) => {
  const res = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(20000) });
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(json.error ?? res.statusText);
  return json.data;
};

export default async function pages(SITE) {
  const articles = [];
  let categories = [];
  try {
    for (let page = 1, total = 1; page <= total; page += 1) {
      const data = await get(`/articles?published=true&page=${page}&limit=100`);
      articles.push(...(data.articles ?? []));
      total = data.pagination?.pages ?? 1;
    }
    categories = await get('/categories');
  } catch (error) {
    console.warn(`SEO: API fora do ar (${error.message}); as notícias seguem abrindo pelo app.`);
  }
  const list = (items) => `<ul>${items.map((a) => `<li><a href="/noticia/${a.slug}">${esc(a.title)}</a></li>`).join('')}</ul>`;
  const group = (path, name, items) => ({
    path,
    title: cut(`${name}: notícias em português | Futebol Holandês`, 60),
    description: cut(`Notícias de ${name} em português no Futebol Holandês: jogos, transferências e bastidores do futebol da Holanda.`, 155),
    content: `<main><h1>${esc(name)}</h1>${list(items.slice(0, 40))}</main>`,
  });
  const clubs = new Map();
  for (const a of articles) if (a.club) clubs.set(slugOf(a.club), a.club);
  return [
    ...articles.map((a) => {
      const body = a.bodyHtml || (a.body ?? []).map((p) => `<p>${p}</p>`).join('');
      const path = `/noticia/${a.slug}`;
      const description = cut(plain(body) || a.meta || a.title, 155);
      const image = /^https?:/.test(a.image ?? '') ? a.image : undefined;
      return {
        path,
        title: cut(a.title, 70),
        description,
        image,
        content: `<main><article><h1>${esc(a.title)}</h1>${body}</article><p><a href="/">Mais notícias</a></p></main>`,
        jsonLd: {
          '@context': 'https://schema.org', '@type': 'NewsArticle', headline: cut(a.title, 110), description, image,
          datePublished: a.publishedAt || a.createdAt, dateModified: a.updatedAt || a.publishedAt || a.createdAt, inLanguage: 'pt-BR',
          mainEntityOfPage: `${SITE}${path}`, author: { '@type': 'Organization', name: 'Futebol Holandês', url: `${SITE}/` },
          publisher: { '@type': 'NewsMediaOrganization', name: 'Futebol Holandês', logo: { '@type': 'ImageObject', url: `${SITE}/logo.png` } },
        },
      };
    }),
    ...categories.map((c) => group(`/categoria/${c.slug}`, c.name, articles.filter((a) => a.categories?.some((x) => x.slug === c.slug)))),
    ...[...clubs].map(([slug, name]) => group(`/time/${slug}`, name, articles.filter((a) => a.club === name))),
  ];
}
