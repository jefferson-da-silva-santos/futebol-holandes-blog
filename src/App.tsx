// ═════════════════════════════════════════════════════════════════════════════
//  SEO — estratégia de palavras-chave (ver também <meta name="keywords"> e o
//  JSON-LD em index.html). Usadas naturalmente nos H1/H2 e textos das páginas,
//  nunca empilhadas — cada H1 abaixo já carrega uma delas.
//
//  Principal:    futebol holandês
//  Secundárias:  eredivisie, seleção holandesa, notícias eredivisie,
//                transferências eredivisie, classificação eredivisie
//  Cauda longa:  notícias do futebol holandês em português,
//                classificação da eredivisie atualizada,
//                próximos jogos da seleção holandesa
// ═════════════════════════════════════════════════════════════════════════════
import { useState, useEffect, useRef, useCallback, useMemo, createContext, useContext, type ReactNode } from "react";
import { Routes, Route, Link, NavLink, useNavigate, useParams, Outlet } from "react-router-dom";
import {
  articlesApi, standingsApi, convocationApi, fixturesApi, nationsApi,
  scorersApi, configApi, menuApi, normalizeArticle, oembedApi,
  type Article, type Standing, type Convocation, type Fixture,
  type NationsGroup, type TopScorer, type SiteConfig, type MenuItem, type TweetFull,
} from "./api";
import { useToast, ToastProvider } from "./utils/toast";
import { resolveLink } from "./utils/links";
import { useArticlesPage } from "./hooks/useArticlesPage";
import { usePageSeo } from "./hooks/usePageSeo";
import PaginationBar from "./components/PaginationBar";
import Admin from "./Admin";

// ═════════════════════════════════════════════════════════════════════════════
//  DATA CONTEXT — carrega tudo uma vez e compartilha entre as páginas
//  IMPORTANTE: `articles` foi REMOVIDO deste contexto de propósito. Antes,
//  a lista global era buscada uma única vez com `limit: 50` e todas as
//  páginas recortavam essa mesma lista (slice). Isso fazia com que qualquer
//  artigo além dos ~23 primeiros nunca aparecesse em lugar nenhum do site,
//  não importa quantos artigos novos fossem publicados. Agora cada página
//  busca exatamente os artigos que precisa, paginados de verdade.
// ═════════════════════════════════════════════════════════════════════════════
interface DataContextValue {
  standing: Standing | null;
  nations: NationsGroup | null;
  scorers: TopScorer[];
  convocation: Convocation | null;
  fixtures: Fixture[];
  config: SiteConfig;
  menu: MenuItem[];
  loading: boolean;
  reload: () => Promise<void>;
}
const DataContext = createContext<DataContextValue | null>(null);

function DataProvider({ children }: { children: ReactNode }) {
  const [standing, setStanding] = useState<Standing | null>(null);
  const [nations, setNations] = useState<NationsGroup | null>(null);
  const [scorers, setScorers] = useState<TopScorer[]>([]);
  const [convocation, setConvocation] = useState<Convocation | null>(null);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [config, setConfig] = useState<SiteConfig>({});
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const notyf = useToast();

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [st, nat, sc, conv, fix, cfg, mnu] = await Promise.all([
        standingsApi.get(), nationsApi.get(), scorersApi.list(),
        convocationApi.get(), fixturesApi.list(), configApi.get(), menuApi.get(),
      ]);
      setStanding(st); setNations(nat); setScorers(sc);
      setConvocation(conv); setFixtures(fix); setConfig(cfg); setMenu(mnu);
    } catch {
      notyf.error("Erro ao carregar dados. Verifique a conexão com a API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  return (
    <DataContext.Provider value={{ standing, nations, scorers, convocation, fixtures, config, menu, loading, reload }}>
      {children}
    </DataContext.Provider>
  );
}

function useSiteData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useSiteData deve ser usado dentro de <DataProvider>");
  return ctx;
}

// ═════════════════════════════════════════════════════════════════════════════
//  LIGHTBOX — modal de visualização de imagem
// ═════════════════════════════════════════════════════════════════════════════
interface LightboxData { src: string; alt: string; }

function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <button className="lightbox-close" onClick={onClose} aria-label="Fechar">
        <i className="bx bx-x" />
      </button>
      <img
        src={src}
        alt={alt}
        className="lightbox-img"
        onClick={e => e.stopPropagation()}
      />
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  WIDGETS
// ═════════════════════════════════════════════════════════════════════════════
function StandingsWidget({ standing }: { standing: Standing | null }) {
  if (!standing) return null;
  return (
    <div className="widget">
      <div className="widget-head"><i className="bx bxs-trophy widget-head-icon" /><span>{standing.title}</span></div>
      <div className="widget-table-wrap">
        <table className="wtable">
          <thead><tr><th>#</th><th className="tl">Time</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th><th>Pts</th></tr></thead>
          <tbody>
            {standing.entries.map(r => (
              <tr key={r.id} className={r.champion ? "row-champ" : r.relegation ? "row-rel" : ""}>
                <td className={`pos ${r.clSpot ? "cl" : r.elSpot ? "el" : r.relegation ? "rd" : ""}`}>{r.position}</td>
                <td className="tname tl">{r.team}{r.champion && " 🏆"}</td>
                <td>{r.played}</td><td>{r.wins}</td><td>{r.draws}</td><td>{r.losses}</td>
                <td className={r.goalDiff.startsWith("+") ? "pos-sg" : "neg-sg"}>{r.goalDiff}</td>
                <td className="pts">{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {standing.footer && <p className="widget-foot">{standing.footer}</p>}
    </div>
  );
}

function NationsWidget({ nations }: { nations: NationsGroup | null }) {
  if (!nations) return null;
  return (
    <div className="widget">
      <div className="widget-head"><i className="bx bx-flag widget-head-icon" /><span>{nations.title}</span></div>
      <div className="widget-table-wrap">
        <table className="wtable">
          <thead><tr><th>#</th><th className="tl">Time</th><th>J</th><th>V</th><th>E</th><th>D</th><th>Pts</th></tr></thead>
          <tbody>
            {nations.entries.map(r => (
              <tr key={r.id} className={r.highlight ? "row-champ" : ""}>
                <td className={`pos ${r.position === 1 ? "cl" : ""}`}>{r.position}</td>
                <td className="tname tl">{r.team}{r.highlight && " 🇳🇱"}</td>
                <td>{r.played}</td><td>{r.wins}</td><td>{r.draws}</td><td>{r.losses}</td>
                <td className="pts">{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nations.footer && <p className="widget-foot">{nations.footer}</p>}
    </div>
  );
}

function ScorersWidget({ scorers }: { scorers: TopScorer[] }) {
  if (!scorers.length) return null;
  return (
    <div className="widget">
      <div className="widget-head"><i className="bx bxs-star widget-head-icon" /><span>Artilheiros Históricos</span></div>
      <div className="scorers">
        {scorers.map(s => (
          <div key={s.id} className="scorer-row">
            <span className={`sc-rank${s.rank === 1 ? " sc-gold" : s.rank === 2 ? " sc-silver" : s.rank === 3 ? " sc-bronze" : ""}`}>{s.rank}</span>
            <span className="sc-name">{s.name}</span>
            <span className="sc-goals">{s.goals} <i className="bx bx-football" /></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ArticleCard({ article, onClick }: { article: Article; onClick: () => void }) {
  return (
    <article className="news-card" onClick={onClick} role="button" tabIndex={0} onKeyDown={e => e.key === "Enter" && onClick()}>
      <div className="news-thumb"><img src={article.image} alt={article.title} className="thumb-img" /></div>
      <div className="news-info">
        <h3 className="news-title">{article.title}</h3>
        <p className="news-date"><i className="bx bx-calendar" /> {article.date}</p>
      </div>
    </article>
  );
}

function HeroCard({ article, size, onClick }: { article: Article; size: "large" | "small"; onClick: () => void }) {
  return (
    <article className={`hero-${size}`} onClick={onClick} role="button" tabIndex={0} onKeyDown={e => e.key === "Enter" && onClick()}>
      <img src={article.image} alt={article.title} className="hero-img" />
      <div className="hero-overlay" />
      <div className="hero-body">
        {size === "large"
          ? <h2 className="hero-title">{article.title}</h2>
          : <h3 className="hero-sub-title">{article.title}</h3>}
        <p className="hero-meta"><i className="bx bx-time-five" /> {article.meta}</p>
      </div>
    </article>
  );
}

// ─── Skeleton primitivos ─────────────────────────────────────────────────────
function Sk({ className = "", style = {} }: { className?: string; style?: React.CSSProperties }) {
  return <div className={`sk ${className}`} style={style} />;
}

function SkSectionHead() {
  return (
    <div className="sk-section-head">
      <Sk className="sk-label" />
    </div>
  );
}

function SkHeroLarge() {
  return (
    <div className="sk-hero-large">
      <Sk className="sk-fill" />
      <div className="sk-hero-overlay">
        <Sk className="sk-badge" />
        <Sk className="sk-hero-title" />
        <Sk className="sk-hero-meta" />
      </div>
    </div>
  );
}

function SkHeroSmall() {
  return (
    <div className="sk-hero-small">
      <Sk className="sk-fill" />
      <div className="sk-hero-overlay">
        <Sk className="sk-badge sk-badge-sm" />
        <Sk className="sk-hero-title sk-hero-title-sm" />
        <Sk className="sk-hero-meta" />
      </div>
    </div>
  );
}

function SkCard() {
  return (
    <div className="sk-card">
      <Sk className="sk-card-thumb" />
      <div className="sk-card-body">
        <Sk className="sk-card-cat" />
        <Sk className="sk-card-title" />
        <Sk className="sk-card-title sk-card-title-short" />
        <Sk className="sk-card-date" />
      </div>
    </div>
  );
}

function SkWidget() {
  return (
    <div className="sk-widget">
      <div className="sk-widget-head">
        <Sk className="sk-widget-icon" />
        <Sk className="sk-widget-title" />
      </div>
      <div className="sk-widget-rows">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <div key={i} className="sk-widget-row">
            <Sk className="sk-wr-pos" />
            <Sk className="sk-wr-name" />
            <Sk className="sk-wr-num" />
            <Sk className="sk-wr-num" />
            <Sk className="sk-wr-num" />
            <Sk className="sk-wr-pts" />
          </div>
        ))}
      </div>
    </div>
  );
}

function SkArticlePage() {
  return (
    <div className="article-layout">
      <main className="main">
        <div className="sk-art-hero"><Sk className="sk-fill" /></div>
        <div className="sk-art-card">
          <div className="sk-art-badges"><Sk className="sk-badge" /></div>
          <Sk className="sk-art-title" />
          <Sk className="sk-art-title sk-art-title-short" />
          <div className="sk-art-meta"><Sk className="sk-art-meta-item" /><Sk className="sk-art-meta-item" /></div>
          <div className="sk-art-body">
            {[100, 90, 95, 80, 100, 75, 88].map((w, i) => <Sk key={i} style={{ width: `${w}%`, height: "16px", marginBottom: "0.6rem" }} />)}
          </div>
        </div>
      </main>
      <aside className="sidebar">
        <SkWidget />
      </aside>
    </div>
  );
}

function PageSkeleton({ variant = "home" }: { variant?: "home" | "eredivisie" | "selecao" | "article" }) {
  if (variant === "article") return <SkArticlePage />;

  return (
    <div className="layout-grid">
      <main className="main">
        <SkSectionHead />
        <div className="sk-hero-grid">
          <SkHeroLarge />
          <div className="sk-hero-sub">
            <SkHeroSmall />
            <SkHeroSmall />
          </div>
        </div>
        <SkSectionHead />
        <div className="news-grid">
          <SkCard /><SkCard /><SkCard />
        </div>
      </main>
      <aside className="sidebar">
        <SkWidget />
        {variant === "home" && <SkWidget />}
      </aside>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  PÁGINAS
// ═════════════════════════════════════════════════════════════════════════════
function HomePage() {
  usePageSeo({ path: "/" });
  const { standing, nations } = useSiteData();
  const navigate = useNavigate();

  // Destaques: busca própria e independente, sempre os 3 mais recentes
  // marcados como featured — não depende mais da lista geral.
  const [highlights, setHighlights] = useState<Article[]>([]);
  const [highlightsLoaded, setHighlightsLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    articlesApi.list({ published: true, featured: true, limit: 3, page: 1 })
      .then(res => { if (alive) setHighlights(res.articles.map(normalizeArticle)); })
      .catch(() => { if (alive) setHighlights([]); })
      .finally(() => { if (alive) setHighlightsLoaded(true); });
    return () => { alive = false; };
  }, []);

  // Grade "Mais Notícias": paginada de verdade via API.
  const { articles: gridArticles, page, pages, loading: gridLoading, goToPage } = useArticlesPage({ limit: 12 });

  // Na primeira página, evita repetir nos dois blocos um artigo que já
  // apareceu nos Destaques.
  const highlightIds = new Set(highlights.map(h => h.id));
  const moreNews = page > 1 ? gridArticles : gridArticles.filter(a => !highlightIds.has(a.id));

  const openArticle = (slug: string) => navigate(`/noticia/${slug}`);

  if (!highlightsLoaded && gridLoading) return <PageSkeleton variant="home" />;

  return (
    <div className="layout-grid">
      <main className="main">
        {/* H1 único da home — oculto visualmente (o design não tem um título
            grande na home), mas presente no HTML pra Google e leitores de tela. */}
        <h1 className="sr-only">Futebol Holandês — Notícias da Eredivisie e da Seleção Holandesa</h1>
        <section className="page-section">
          <div className="sec-head"><h2 className="sec-label"><i className="bx bxs-star" /> Destaques</h2></div>
          {highlights.length > 0 ? (
            <div className="hero-grid">
              <HeroCard article={highlights[0]} size="large" onClick={() => openArticle(highlights[0].slug)} />
              {highlights.length > 1 && (
                <div className="hero-sub">
                  {highlights.slice(1).map(h => <HeroCard key={h.id} article={h} size="small" onClick={() => openArticle(h.slug)} />)}
                </div>
              )}
            </div>
          ) : (
            <div className="empty-state"><i className="bx bx-news" /><p>Nenhum artigo publicado ainda.</p></div>
          )}
        </section>

        <section className="page-section">
          <div className="sec-head"><h2 className="sec-label"><i className="bx bx-news" /> Mais Notícias</h2></div>
          {gridLoading ? (
            <div className="news-grid"><SkCard /><SkCard /><SkCard /></div>
          ) : moreNews.length > 0 ? (
            <>
              <div className="news-grid">{moreNews.map(n => <ArticleCard key={n.id} article={n} onClick={() => openArticle(n.slug)} />)}</div>
              <PaginationBar page={page} pages={pages} onChange={goToPage} />
            </>
          ) : (
            <div className="empty-state"><i className="bx bx-news" /><p>Nenhuma notícia encontrada.</p></div>
          )}
        </section>
      </main>
      <aside className="sidebar">
        <StandingsWidget standing={standing} />
        <NationsWidget nations={nations} />
      </aside>
    </div>
  );
}

function EredivisieePage() {
  usePageSeo({
    title: "Eredivisie: notícias e classificação | Futebol Holandês",
    description: "Eredivisie em português: notícias, classificação e tudo sobre Ajax, PSV, Feyenoord e os clubes do campeonato holandês.",
  });
  const { standing, config } = useSiteData();
  const navigate = useNavigate();
  const [news, setNews] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    articlesApi.list({ published: true, category: "Eredivisie", limit: 50 })
      .then(res => { if (alive) setNews(res.articles.map(normalizeArticle)); })
      .catch(() => { if (alive) setNews([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const openArticle = (slug: string) => navigate(`/noticia/${slug}`);

  if (loading) return <PageSkeleton variant="eredivisie" />;

  return (
    <div className="layout-grid">
      <main className="main">
        <section className="page-section">
          <div className="sec-head"><h1 className="sec-label"><i className="bx bxs-trophy" /> {standing?.title || "Eredivisie"}</h1></div>
          {config.eredivisie_intro && (
            <p className="page-intro" dangerouslySetInnerHTML={{ __html: config.eredivisie_intro.replace(/PSV Eindhoven/g, "<strong>PSV Eindhoven</strong>") }} />
          )}
        </section>
        <section className="page-section">
          <div className="sec-head"><h2 className="sec-label"><i className="bx bx-news" /> Notícias</h2></div>
          {news.length > 0
            ? <div className="news-grid">{news.map(n => <ArticleCard key={n.id} article={n} onClick={() => openArticle(n.slug)} />)}</div>
            : <div className="empty-state"><i className="bx bx-news" /><p>Nenhuma notícia da Eredivisie.</p></div>}
        </section>
        {standing && (
          <section className="page-section">
            <div className="sec-head"><h2 className="sec-label"><i className="bx bx-bar-chart-alt-2" /> Classificação Final</h2></div>
            <div className="table-wrap">
              <table className="full-table">
                <thead><tr><th>#</th><th className="tl">Time</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th><th>Pts</th></tr></thead>
                <tbody>
                  {standing.entries.map(r => (
                    <tr key={r.id} className={r.champion ? "row-champ" : r.relegation ? "row-rel" : ""}>
                      <td className={`pos ${r.clSpot ? "cl" : r.elSpot ? "el" : r.relegation ? "rd" : ""}`}>{r.position}</td>
                      <td className="tname tl">{r.team}{r.champion && " 🏆"}</td>
                      <td>{r.played}</td><td>{r.wins}</td><td>{r.draws}</td><td>{r.losses}</td>
                      <td className={r.goalDiff.startsWith("+") ? "pos-sg" : "neg-sg"}>{r.goalDiff}</td>
                      <td className="pts">{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="table-legend">
                <span><span className="leg cl" /> Champions League</span>
                <span><span className="leg el" /> Europa League</span>
                <span><span className="leg rd" /> Rebaixamento</span>
              </div>
            </div>
          </section>
        )}
      </main>
      <aside className="sidebar"><StandingsWidget standing={standing} /></aside>
    </div>
  );
}

function SelecaoPage() {
  usePageSeo({
    title: "Seleção Holandesa: notícias e jogos | Futebol Holandês",
    description: "Seleção Holandesa em português: notícias da Oranje, convocação, próximos jogos, artilheiros e Nations League.",
  });
  const { nations, scorers, convocation, fixtures } = useSiteData();
  const navigate = useNavigate();
  const [news, setNews] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    articlesApi.list({ published: true, category: "Seleção Holandesa", limit: 50 })
      .then(res => { if (alive) setNews(res.articles.map(normalizeArticle)); })
      .catch(() => { if (alive) setNews([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const openArticle = (slug: string) => navigate(`/noticia/${slug}`);

  if (loading) return <PageSkeleton variant="selecao" />;

  return (
    <div className="layout-grid">
      <main className="main">
        <section className="page-section">
          <div className="sec-head"><h1 className="sec-label"><i className="bx bx-flag" /> Seleção Holandesa</h1></div>
          {news.length > 0
            ? <div className="news-grid">{news.map(n => <ArticleCard key={n.id} article={n} onClick={() => openArticle(n.slug)} />)}</div>
            : <div className="empty-state"><i className="bx bx-news" /><p>Nenhuma notícia da Seleção Holandesa.</p></div>}
        </section>

        {convocation && convocation.groups.length > 0 && (
          <section className="page-section">
            <div className="sec-head"><h2 className="sec-label"><i className="bx bxs-group" /> {convocation.title}</h2></div>
            <div className="conv-grid">
              {convocation.groups.map(g => (
                <div key={g.id} className="conv-group">
                  <h4 className="conv-pos"><i className="bx bx-chevron-right" /> {g.position}</h4>
                  <ul>{g.players.map(j => <li key={j}><i className="bx bx-user" /> {j}</li>)}</ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {fixtures.length > 0 && (
          <section className="page-section">
            <div className="sec-head"><h2 className="sec-label"><i className="bx bx-calendar-event" /> Próximos Jogos</h2></div>
            <div className="fixtures">
              {fixtures.map(f => (
                <div key={f.id} className="fixture">
                  <div className="fx-date"><span className="fx-day">{f.day}</span><span className="fx-month">{f.month}</span></div>
                  <div className="fx-mid">
                    <span className="fx-comp"><i className="bx bx-trophy" /> {f.competition}</span>
                    <div className="fx-teams">
                      <span className={f.homeTeam === "Holanda" ? "fx-team hl" : "fx-team"}>{f.homeTeam}</span>
                      <span className="fx-vs">vs</span>
                      <span className={f.awayTeam === "Holanda" ? "fx-team hl" : "fx-team"}>{f.awayTeam}</span>
                    </div>
                  </div>
                  <div className="fx-time"><i className="bx bx-time" /> {f.time}</div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      <aside className="sidebar">
        <NationsWidget nations={nations} />
        <ScorersWidget scorers={scorers} />
      </aside>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  EMBEDS DE TWITTER/X E INSTAGRAM — implementação v3
//
//  Reescrita do zero com uma arquitetura diferente da anterior. Antes, o
//  código injetava HTML manualmente num container via `ref` + `useEffect` +
//  `querySelectorAll` DEPOIS do React já ter renderizado o `bodyHtml` cru
//  (via dangerouslySetInnerHTML). Isso funcionava na teoria, mas por algum
//  motivo não reproduzível esse efeito simplesmente não rodava em produção
//  em alguns casos — sem nenhum erro, sem nenhuma pista.
//
//  Agora o `bodyHtml` é CORTADO em pedaços antes de renderizar: texto normal
//  (ainda via dangerouslySetInnerHTML, pedaço por pedaço) e marcadores de
//  embed, que viram COMPONENTES REACT DE VERDADE (<TweetEmbed>,
//  <InstagramEmbed>) dentro da árvore do React — com seu próprio useState e
//  useEffect, exatamente como qualquer outro componente que busca dados.
//  Isso elimina de vez a dependência de manipulação manual de DOM fora do
//  controle do React.
// ═════════════════════════════════════════════════════════════════════════════

type BodySegment =
  | { type: "html"; content: string }
  | { type: "tweet"; url: string }
  | { type: "instagram"; url: string };

// Corta o bodyHtml nos marcadores `<div data-tweet-url="...">` e
// `<div data-instagram-url="...">` que o editor grava, preservando tudo o
// resto como HTML normal.
function splitBodyIntoSegments(html: string): BodySegment[] {
  const markerRe = /<div[^>]*\bdata-(tweet-url|instagram-url)="([^"]*)"[^>]*>\s*<\/div>/g;
  const segments: BodySegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = markerRe.exec(html)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "html", content: html.slice(lastIndex, match.index) });
    }
    const kind = match[1] === "tweet-url" ? "tweet" : "instagram";
    segments.push({ type: kind, url: match[2] } as BodySegment);
    lastIndex = markerRe.lastIndex;
  }
  if (lastIndex < html.length) {
    segments.push({ type: "html", content: html.slice(lastIndex) });
  }
  return segments;
}

// Cache simples em memória: se o leitor já viu esse tweet nesta sessão do
// navegador (voltou pra mesma matéria, por exemplo), não busca de novo.
const tweetFullCache = new Map<string, TweetFull>();

// Formata a data no padrão clássico do Twitter ("Sun Aug 30 12:00:00 +0000 2026").
function formatTweetDate(raw: string | null): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" }).format(d);
}

// O texto que vem da API costuma trazer, no final, o link t.co que só serve
// pra apontar pra própria foto do post — como já mostramos a foto de verdade
// abaixo, esse link solto no fim do texto fica redundante e é removido.
function stripTrailingMediaLink(text: string): string {
  return text.replace(/\s*https:\/\/t\.co\/\w+\s*$/i, "");
}

// Extrai o ID numérico do post a partir de qualquer formato de link
// (x.com, twitter.com, mobile., /statuses/, com ?s=20 etc.).
function getTweetId(url: string): string | null {
  const m = url.match(/(?:twitter\.com|x\.com)\/(?:[^/?#]+\/)?status(?:es)?\/(\d+)/i);
  return m ? m[1] : null;
}

// Rejeita a promise se ela não resolver dentro de `ms` — evita que o leitor
// fique preso no esqueleto se o backend ou o X travarem.
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error("timeout")), ms);
    p.then(v => { window.clearTimeout(t); resolve(v); },
           e => { window.clearTimeout(t); reject(e); });
  });
}

// Carrega o widgets.js oficial do X uma única vez por página. Ele roda no
// navegador do leitor, então não depende do backend (que costuma ser
// bloqueado/limitado pelo X por estar num IP de datacenter).
let twitterScriptPromise: Promise<any> | null = null;
function loadTwitterScript(): Promise<any> {
  const win = window as any;
  if (win.twttr?.widgets?.createTweet) return Promise.resolve(win.twttr);
  if (twitterScriptPromise) return twitterScriptPromise;
  twitterScriptPromise = new Promise((resolve, reject) => {
    const done = () => {
      const tw = (window as any).twttr;
      if (!tw) { reject(new Error("twttr indisponível")); return; }
      // `ready` garante que a API `widgets` já foi inicializada.
      if (typeof tw.ready === "function") tw.ready((t: any) => resolve(t));
      else if (tw.widgets?.createTweet) resolve(tw);
      else reject(new Error("twttr.widgets indisponível"));
    };
    const id = "twitter-wjs";
    let s = document.getElementById(id) as HTMLScriptElement | null;
    if (s) {
      if ((window as any).twttr) done();
      else s.addEventListener("load", done, { once: true });
      return;
    }
    s = document.createElement("script");
    s.id = id;
    s.src = "https://platform.twitter.com/widgets.js";
    s.async = true;
    s.charset = "utf-8";
    s.onload = done;
    s.onerror = () => reject(new Error("falha ao carregar widgets.js"));
    document.body.appendChild(s);
  }).catch(err => {
    // Libera nova tentativa numa próxima matéria (ex.: rede instável).
    twitterScriptPromise = null;
    document.getElementById("twitter-wjs")?.remove();
    throw err;
  });
  return twitterScriptPromise;
}

// Ordem de tentativas:
//   1. Cartão próprio a partir do backend (/oembed/twitter-full) — timeout 6s
//   2. Embed oficial do X via widgets.js, direto no navegador — timeout 10s
//   3. Botão "Ver publicação no X" (só se as duas falharem)
type TweetState =
  | { status: "loading" }
  | { status: "ready"; tweet: TweetFull }
  | { status: "widget" }
  | { status: "error" };

function TweetEmbed({ url }: { url: string }) {
  const tweetId = getTweetId(url);
  const widgetRef = useRef<HTMLDivElement>(null);
  const [widgetLoaded, setWidgetLoaded] = useState(false);
  const [state, setState] = useState<TweetState>(() => {
    const cached = tweetFullCache.get(url);
    return cached ? { status: "ready", tweet: cached } : { status: "loading" };
  });

  // Passo 1 — backend
  useEffect(() => {
    if (tweetFullCache.has(url)) { setState({ status: "ready", tweet: tweetFullCache.get(url)! }); return; }
    let cancelled = false;
    setState({ status: "loading" });
    setWidgetLoaded(false);
    withTimeout(oembedApi.twitterFull(url), 6000)
      .then(tweet => {
        // Resposta "vazia" (sem autor e sem texto) também conta como falha.
        if (!tweet || (!tweet.text && !tweet.authorName)) throw new Error("tweet vazio");
        tweetFullCache.set(url, tweet);
        if (!cancelled) setState({ status: "ready", tweet });
      })
      .catch(err => {
        if (cancelled) return;
        console.warn("[TweetEmbed] backend falhou, usando embed oficial do X:", err);
        setState(tweetId ? { status: "widget" } : { status: "error" });
      });
    return () => { cancelled = true; };
  }, [url, tweetId]);

  // Passo 2 — widgets.js oficial
  useEffect(() => {
    if (state.status !== "widget" || !tweetId) return;
    const el = widgetRef.current;
    if (!el) return;
    let cancelled = false;
    el.innerHTML = "";
    withTimeout(
      loadTwitterScript().then(tw =>
        tw.widgets.createTweet(tweetId, el, { lang: "pt", dnt: true, align: "center" })
      ),
      10000
    )
      .then((node: HTMLElement | undefined) => {
        if (cancelled) { node?.remove(); return; }
        // createTweet resolve `undefined` quando o post foi apagado/é privado.
        if (!node) throw new Error("post indisponível");
        setWidgetLoaded(true);
      })
      .catch(err => {
        if (cancelled) return;
        console.warn("[TweetEmbed] embed oficial do X falhou:", err);
        el.innerHTML = "";
        setState({ status: "error" });
      });
    return () => { cancelled = true; el.innerHTML = ""; };
  }, [state.status, tweetId]);

  const skeleton = (
    <div className="tweet-embed-skeleton">
      <div className="tweet-skeleton-avatar" />
      <div className="tweet-skeleton-lines">
        <div className="tweet-skeleton-line" />
        <div className="tweet-skeleton-line short" />
      </div>
    </div>
  );

  if (state.status === "ready") {
    const t = state.tweet;
    const dateLabel = formatTweetDate(t.createdAt);
    return (
      <a className="tweet-card" href={t.url || url} target="_blank" rel="noopener noreferrer">
        <div className="tweet-card-head">
          <span className="tweet-card-avatar-wrap">
            {t.authorImage
              ? <img className="tweet-card-avatar" src={t.authorImage} alt={t.authorName} />
              : <span className="tweet-card-avatar tweet-card-avatar-placeholder" />}
            <span className="tweet-card-brand">𝕏</span>
          </span>
          <span className="tweet-card-author">
            <span className="tweet-card-name">{t.authorName}</span>
            {t.authorHandle && <span className="tweet-card-handle">@{t.authorHandle}</span>}
          </span>
        </div>
        {t.text && <p className="tweet-card-text">{stripTrailingMediaLink(t.text)}</p>}
        {t.photos?.length > 0 && (
          <div className="tweet-card-photos" data-count={t.photos.length}>
            {t.photos.map((src, i) => (
              <img key={i} src={src} alt="" className="tweet-card-photo" loading="lazy" />
            ))}
          </div>
        )}
        {dateLabel && <span className="tweet-card-date">{dateLabel}</span>}
      </a>
    );
  }
  if (state.status === "widget") {
    return (
      <div className="tweet-embed-wrap tweet-embed-official">
        {!widgetLoaded && skeleton}
        {/* O X injeta o iframe do post aqui dentro; o React não mexe nesse nó. */}
        <div ref={widgetRef} className="tweet-embed-official-slot" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="tweet-embed-wrap">
        <a className="tweet-embed-fallback" href={url} target="_blank" rel="noopener noreferrer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.74l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          <span>Ver publicação no X</span>
        </a>
      </div>
    );
  }
  return <div className="tweet-embed-wrap">{skeleton}</div>;
}

// Carrega o embed.js do Instagram uma única vez por página.
let instagramScriptPromise: Promise<void> | null = null;
function loadInstagramScript(): Promise<void> {
  const win = window as any;
  if (win.instgrm?.Embeds?.process) return Promise.resolve();
  if (instagramScriptPromise) return instagramScriptPromise;
  instagramScriptPromise = new Promise(resolve => {
    const id = "instagram-wjs";
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.id = id;
    s.src = "https://www.instagram.com/embed.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => resolve();
    document.body.appendChild(s);
  });
  return instagramScriptPromise;
}

function InstagramEmbed({ url }: { url: string }) {
  const ref = useRef<HTMLQuoteElement>(null);

  useEffect(() => {
    let cancelled = false;
    loadInstagramScript().then(() => {
      if (cancelled) return;
      (window as any).instgrm?.Embeds?.process();
    });
    return () => { cancelled = true; };
  }, [url]);

  return (
    <div className="instagram-embed-wrap">
      <blockquote
        ref={ref}
        className="instagram-media"
        data-instgrm-captioned=""
        data-instgrm-permalink={url}
        data-instgrm-version="14"
        style={{ margin: "0 auto" }}
      >
        <a href={url} target="_blank" rel="noopener noreferrer">Ver publicação no Instagram</a>
      </blockquote>
    </div>
  );
}

// Renderiza o corpo do artigo: pedaços de HTML normal + embeds como
// componentes React de verdade, e abre o lightbox ao clicar em imagens.
function ArticleBody({
  bodyHtml, body, onImageClick,
}: {
  bodyHtml: string;
  body: string[];
  onImageClick: (img: LightboxData) => void;
}) {
  const segments = useMemo(() => (bodyHtml ? splitBodyIntoSegments(bodyHtml) : []), [bodyHtml]);

  function handleClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target.tagName === "IMG" && target.classList.contains("re-img")) {
      const img = target as HTMLImageElement;
      onImageClick({ src: img.currentSrc || img.src, alt: img.alt || "" });
    }
  }

  if (bodyHtml) {
    return (
      <div className="art-body" onClick={handleClick}>
        {segments.map((seg, i) => {
          if (seg.type === "tweet") return <TweetEmbed key={i} url={seg.url} />;
          if (seg.type === "instagram") return <InstagramEmbed key={i} url={seg.url} />;
          return <div key={i} dangerouslySetInnerHTML={{ __html: seg.content }} />;
        })}
      </div>
    );
  }
  return (
    <div className="art-body">
      {body.map((p, i) => <p key={i}>{p}</p>)}
    </div>
  );
}

function ArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const { standing, nations } = useSiteData();
  const navigate = useNavigate();

  // Busca o artigo diretamente pelo slug — não depende mais de uma lista
  // global limitada, então artigos "fora dos primeiros N" continuam
  // abrindo normalmente mesmo que não apareçam nas grades.
  // undefined = carregando · null = não encontrado · Article = carregado
  const [article, setArticle] = useState<Article | null | undefined>(undefined);
  const [related, setRelated] = useState<Article[]>([]);
  const [lightbox, setLightbox] = useState<LightboxData | null>(null);

  const summary = useMemo(() => {
    if (!article) return undefined;
    const html = article.bodyHtml || (article.body ?? []).join(" ");
    const text = new DOMParser().parseFromString(html, "text/html").body.textContent?.replace(/\s+/g, " ").trim();
    return text ? text.slice(0, 154) : undefined;
  }, [article]);
  usePageSeo({ title: article?.title, description: summary, image: article?.image }, Boolean(article));

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (!slug) { setArticle(null); return; }
    let alive = true;
    setArticle(undefined);
    articlesApi.get(slug)
      .then(a => { if (alive) setArticle(normalizeArticle(a)); })
      .catch(() => { if (alive) setArticle(null); });
    return () => { alive = false; };
  }, [slug]);

  useEffect(() => {
    if (!article) { setRelated([]); return; }
    const firstCat = article.categories[0]?.slug;
    if (!firstCat) { setRelated([]); return; }
    let alive = true;
    articlesApi.list({ published: true, category: firstCat, limit: 4 })
      .then(res => {
        if (!alive) return;
        const list = res.articles.map(normalizeArticle).filter(a => a.id !== article.id).slice(0, 2);
        setRelated(list);
      })
      .catch(() => { if (alive) setRelated([]); });
    return () => { alive = false; };
  }, [article]);

  if (article === undefined) return <PageSkeleton variant="article" />;

  if (!article) {
    return (
      <div className="layout-grid">
        <main className="main">
          <div className="empty-state">
            <i className="bx bx-error-circle" />
            <p>Artigo não encontrado.</p>
            <button className="back-btn" onClick={() => navigate("/")}><i className="bx bx-arrow-back" /> Voltar ao início</button>
          </div>
        </main>
      </div>
    );
  }

  // bodyHtml para novos artigos, body legado para artigos antigos
  const rawText = article.bodyHtml
    ? article.bodyHtml.replace(/<[^>]+>/g, " ")
    : article.body.join(" ");
  const readTime = Math.max(1, Math.ceil(rawText.split(" ").filter(Boolean).length / 200));

  return (
    <div className="article-layout">
      <main className="main">
        <nav className="breadcrumb">
          <button className="bread-link" onClick={() => navigate("/")}><i className="bx bx-home-alt" /> Início</button>
          <i className="bx bx-chevron-right bread-sep" />
          <span className="bread-current">{article.categories.map(c => c.name).join(" · ")}</span>
        </nav>
        <div className="art-hero-img">
          <img
            src={article.image}
            alt={article.title}
            onClick={() => setLightbox({ src: article.image, alt: article.title })}
          />
          <div className="art-hero-gradient" />
        </div>
        <article className="art-card">
          <header className="art-header">
            <div className="art-badges">
              {article.categories.map(cat => (
                <span key={cat.id} className={`badge ${cat.badgeClass}`} style={{ background: cat.color }}>{cat.name}</span>
              ))}
              {article.club && <span className="badge badge-grey">{article.club}</span>}
            </div>
            <h1 className="art-title">{article.title}</h1>
            <div className="art-meta-row">
              <span className="art-meta-item"><i className="bx bx-calendar" /> {article.date}</span>
              <span className="art-meta-item"><i className="bx bx-time-five" /> {readTime} min de leitura</span>
            </div>
          </header>
          <ArticleBody bodyHtml={article.bodyHtml} body={article.body} onImageClick={setLightbox} />
          <footer className="art-footer">
            <div className="art-tags">
              {article.tags.map(t => <span key={t} className="art-tag"><i className="bx bx-hash" />{t}</span>)}
            </div>
            <button className="back-btn" onClick={() => navigate(-1)}><i className="bx bx-arrow-back" /> Voltar</button>
          </footer>
        </article>
        {related.length > 0 && (
          <section className="related-section">
            <div className="sec-head"><h2 className="sec-label"><i className="bx bx-news" /> Relacionadas</h2></div>
            <div className={`news-grid cols-${related.length}`}>
              {related.map(n => <ArticleCard key={n.id} article={n} onClick={() => navigate(`/noticia/${n.slug}`)} />)}
            </div>
          </section>
        )}
      </main>
      <aside className="sidebar">
        <StandingsWidget standing={standing} />
        <NationsWidget nations={nations} />
      </aside>

      {lightbox && (
        <Lightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  CATEGORY PAGE — agora paginada de verdade e alimentada pelo menu via SPA
// ═════════════════════════════════════════════════════════════════════════════
function CategoryPage() {
  const { categorySlug } = useParams<{ categorySlug: string }>();
  const { standing, nations } = useSiteData();
  const navigate = useNavigate();

  const { articles, page, pages, loading, goToPage } = useArticlesPage({
    category: categorySlug,
    limit: 12,
  });

  const [realName, setRealName] = useState(
    categorySlug ? decodeURIComponent(categorySlug.replace(/-/g, " ")) : ""
  );

  usePageSeo({
    title: `${realName}: notícias em português | Futebol Holandês`,
    description: `Notícias de ${realName} em português no Futebol Holandês: jogos, transferências e bastidores do futebol da Holanda.`,
  });

  useEffect(() => {
    const cat = articles.flatMap(a => a.categories).find(c => c.slug === categorySlug);
    if (cat) setRealName(cat.name);
  }, [articles, categorySlug]);

  const openArticle = (slug: string) => navigate(`/noticia/${slug}`);

  if (loading && articles.length === 0) return <PageSkeleton />;

  return (
    <div className="layout-grid">
      <main className="main">
        <section className="page-section">
          <div className="sec-head">
            <h1 className="sec-label">
              <i className="bx bx-purchase-tag" /> {realName}
            </h1>
          </div>
          {articles.length > 0 ? (
            <>
              <div className="news-grid">
                {articles.map(n => <ArticleCard key={n.id} article={n} onClick={() => openArticle(n.slug)} />)}
              </div>
              <PaginationBar page={page} pages={pages} onChange={goToPage} />
            </>
          ) : (
            <div className="empty-state">
              <i className="bx bx-news" />
              <p>Nenhuma notícia encontrada para esta categoria.</p>
            </div>
          )}
        </section>
      </main>
      <aside className="sidebar">
        <StandingsWidget standing={standing} />
        <NationsWidget nations={nations} />
      </aside>
    </div>
  );
}

// Filtra notícias por clube/time (usado pelos itens de menu de "Eredivisie")
function TeamPage() {
  const { clubSlug } = useParams<{ clubSlug: string }>();
  const { standing, nations } = useSiteData();
  const navigate = useNavigate();

  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [realClub, setRealClub] = useState(
    clubSlug ? decodeURIComponent(clubSlug.replace(/-/g, " ")) : ""
  );

  usePageSeo({
    title: `${realClub}: notícias em português | Futebol Holandês`,
    description: `Notícias de ${realClub} em português no Futebol Holandês: jogos, transferências e bastidores do futebol da Holanda.`,
  });

  function toSlug(str: string) {
    return str.toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .trim().replace(/\s+/g, "-");
  }

  useEffect(() => {
    let alive = true;
    setLoading(true);
    // A API não filtra por clube diretamente; busca um lote amplo de
    // publicados e filtra no cliente. Suficiente para o volume atual do
    // site — se crescer muito, dá para expor `?club=` na API depois.
    articlesApi.list({ published: true, limit: 200 })
      .then(res => {
        if (!alive) return;
        const all = res.articles.map(normalizeArticle);
        const slug = (clubSlug ?? "").toLowerCase();
        const filtered = all.filter(a => a.club && toSlug(a.club) === slug);
        setArticles(filtered);
        if (filtered[0]?.club) setRealClub(filtered[0].club);
      })
      .catch(() => { if (alive) setArticles([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [clubSlug]);

  const openArticle = (s: string) => navigate(`/noticia/${s}`);

  if (loading) return <PageSkeleton />;

  return (
    <div className="layout-grid">
      <main className="main">
        <section className="page-section">
          <div className="sec-head"><h1 className="sec-label"><i className="bx bx-football" /> {realClub}</h1></div>
          {articles.length > 0 ? (
            <div className="news-grid">
              {articles.map(n => <ArticleCard key={n.id} article={n} onClick={() => openArticle(n.slug)} />)}
            </div>
          ) : (
            <div className="empty-state">
              <i className="bx bx-news" />
              <p>Nenhuma notícia encontrada para este time.</p>
            </div>
          )}
        </section>
      </main>
      <aside className="sidebar">
        <StandingsWidget standing={standing} />
        <NationsWidget nations={nations} />
      </aside>
    </div>
  );
}

function Layout() {
  const { config, menu } = useSiteData();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<number | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const today = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) { setOpenDropdownId(null); setMenuOpen(false); }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const siteName = config.site_name || "Futebol Holandês";
  const siteSub = config.site_sub || "tudo sobre o futebol da Holanda";
  const footerTag = config.site_tagline || "Tudo sobre o futebol da Holanda em português";
  const footerCopy = config.footer_copy || "© 2026 Futebol Holandês · Todos os direitos reservados";

  function closeMenus() { setMenuOpen(false); setOpenDropdownId(null); }

  // ── Menu responsivo ──────────────────────────────────────────────────────
  // O menu tem muitos itens longos ("COMPETIÇÕES INTERNACIONAIS" etc.) com
  // white-space: nowrap. Antes, entre 769px e ~1400px eles não cabiam e
  // empurravam a página para os lados, criando scroll horizontal. Agora
  // medimos a largura real dos itens e, se não couberem, trocamos para o
  // botão hambúrguer — funciona mesmo que o cliente adicione novos itens.
  const navInnerRef = useRef<HTMLDivElement>(null);
  const navLinksRef = useRef<HTMLDivElement>(null);
  const [compactNav, setCompactNav] = useState(false);

  useEffect(() => {
    const inner = navInnerRef.current;
    const links = navLinksRef.current;
    if (!inner || !links) return;

    function measure() {
      if (!inner || !links) return;
      // No mobile (≤768px) o CSS já esconde os links: sempre compacto.
      if (getComputedStyle(links).display === "none") { setCompactNav(true); return; }
      const needed = Array.from(links.children).reduce((sum, el) => sum + (el as HTMLElement).offsetWidth, 0);
      const cs = getComputedStyle(inner);
      const available = inner.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      setCompactNav(needed > available);
    }

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(inner);
    window.addEventListener("resize", measure);
    // Reajusta quando as fontes terminam de carregar (mudam a largura do texto).
    (document as any).fonts?.ready?.then(measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [menu]);

  // Ao voltar para o modo desktop, fecha o drawer mobile.
  useEffect(() => { if (!compactNav) setMenuOpen(false); }, [compactNav]);

  return (
    <div className="app">
      <div className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="logo-btn" onClick={closeMenus}>
            <img src="logo.png" alt={siteName} className="logo-img" />
            <div className="logo-text">
              <span className="logo-title">{siteName}</span>
              <span className="logo-sub">{siteSub}</span>
            </div>
          </Link>
          <div className="topbar-right">
            <span className="topbar-date"><i className="bx bx-calendar" /> {today}</span>
            <button className="adm-trigger-btn" onClick={() => navigate("/admin")} title="Painel Admin">
              <i className="bx bxs-dashboard" />
            </button>
          </div>
        </div>
      </div>

      <nav className={`navbar${compactNav ? " nav-compact" : ""}`} ref={navRef}>
        <div className="nav-inner" ref={navInnerRef}>
          <div className="nav-links" ref={navLinksRef} aria-hidden={compactNav || undefined}>
            {menu.map(item => {
              const hasChildren = item.children && item.children.length > 0;

              if (hasChildren) {
                return (
                  <div className="nav-dropdown" key={item.id}>
                    <button className="nav-btn" onClick={() => setOpenDropdownId(o => o === item.id ? null : item.id)}>
                      <i className={item.icon} /> {item.label}
                      <i className={`bx ${openDropdownId === item.id ? "bx-chevron-up" : "bx-chevron-down"} chevron-icon`} />
                    </button>
                    {openDropdownId === item.id && (
                      <div className="dropdown">
                        {item.children.map(child => {
                          // Resolução DEFINITIVA: qualquer link que aponte pro
                          // próprio domínio navega via <Link> (SPA, sem reload),
                          // mesmo que tenha sido salvo como URL absoluta ou com
                          // formato antigo. Só links de outros sites viram <a>.
                          const { internal, to } = resolveLink(child.path);
                          return internal ? (
                            <Link key={child.id} to={to} onClick={closeMenus}>
                              <i className={child.icon} /> {child.label}
                            </Link>
                          ) : (
                            <a key={child.id} href={child.path} target="_blank" rel="noreferrer" onClick={closeMenus}>
                              <i className={child.icon} /> {child.label}
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              const { internal, to } = resolveLink(item.path);
              return internal ? (
                <NavLink
                  key={item.id}
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) => `nav-btn${isActive ? " nav-active" : ""}`}
                  onClick={closeMenus}
                >
                  <i className={item.icon} /> {item.label}
                </NavLink>
              ) : (
                <a key={item.id} href={item.path} target="_blank" rel="noreferrer" className="nav-btn" onClick={closeMenus}>
                  <i className={item.icon} /> {item.label}
                </a>
              );
            })}
          </div>
          <button className="hamburger" onClick={() => { setMenuOpen(o => !o); setOpenDropdownId(null); }} aria-label="Menu">
            <i className={`bx ${menuOpen ? "bx-x" : "bx-menu"}`} />
          </button>
        </div>
        {menuOpen && (
          <div className="mobile-drawer">
            {menu.map(item => {
              const hasChildren = item.children && item.children.length > 0;

              if (hasChildren) {
                return (
                  <div key={item.id}>
                    <span className="mob-link" style={{ opacity: 0.6, cursor: "default" }}><i className={item.icon} /> {item.label}</span>
                    {item.children.map(child => {
                      const { internal, to } = resolveLink(child.path);
                      return internal ? (
                        <NavLink
                          key={child.id}
                          to={to}
                          className={({ isActive }) => `mob-link${isActive ? " mob-active" : ""}`}
                          style={{ paddingLeft: "2.5rem" }}
                          onClick={closeMenus}
                        >
                          <i className={child.icon} /> {child.label}
                        </NavLink>
                      ) : (
                        <a key={child.id} href={child.path} target="_blank" rel="noreferrer" className="mob-link" style={{ paddingLeft: "2.5rem" }} onClick={closeMenus}>
                          <i className={child.icon} /> {child.label}
                        </a>
                      );
                    })}
                  </div>
                );
              }

              const { internal, to } = resolveLink(item.path);
              return internal ? (
                <NavLink
                  key={item.id}
                  to={to}
                  end={to === "/"}
                  className={({ isActive }) => `mob-link${isActive ? " mob-active" : ""}`}
                  onClick={closeMenus}
                >
                  <i className={item.icon} /> {item.label}
                </NavLink>
              ) : (
                <a key={item.id} href={item.path} target="_blank" rel="noreferrer" className="mob-link" onClick={closeMenus}>
                  <i className={item.icon} /> {item.label}
                </a>
              );
            })}
            <button className="mob-link" onClick={() => { closeMenus(); navigate("/admin"); }}><i className="bx bxs-dashboard" /> Painel Admin</button>
          </div>
        )}
      </nav>

      <div className="container">
        <Outlet />
      </div>

      <footer className="footer">
        <div className="footer-inner">
          <img src="logo.png" alt={siteName} className="footer-logo-img" />
          <p className="footer-title">{siteName}</p>
          <p className="footer-tagline">{footerTag}</p>
          <p className="footer-copy">{footerCopy}</p>
        </div>
      </footer>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
//  ROOT APP — Rotas em português
// ═════════════════════════════════════════════════════════════════════════════
export default function App() {
  return (
    <ToastProvider>
      <DataProvider>
        <Routes>
          <Route path="/admin/*" element={<Admin />} />
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/eredivisie" element={<EredivisieePage />} />
            <Route path="/selecao-holandesa" element={<SelecaoPage />} />
            <Route path="/noticia/:slug" element={<ArticlePage />} />
            <Route path="/categoria/:categorySlug" element={<CategoryPage />} />
            <Route path="/time/:clubSlug" element={<TeamPage />} />
            <Route path="*" element={<HomePage />} />
          </Route>
        </Routes>
      </DataProvider>
    </ToastProvider>
  );
}