import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { SITE_BASE_URL } from "../config";

const DEFAULT_TITLE = "Futebol Holandês | Tudo sobre o futebol da Holanda em português";
const DEFAULT_DESCRIPTION =
  "Acompanhe as últimas notícias da Eredivisie, Seleção Holandesa, Nations League e muito mais. O melhor do futebol dos Países Baixos em português.";

function setMeta(attr: "name" | "property", key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    document.head.append(tag);
  }
  tag.content = content;
}

interface PageSeo { title?: string; description?: string; image?: string; path?: string }

/** Título, descrição e endereço próprios de cada página: sem isso, o Google vê toda notícia como cópia da inicial. */
export function usePageSeo({ title = DEFAULT_TITLE, description = DEFAULT_DESCRIPTION, image, path }: PageSeo, ready = true) {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!ready) return;
    const url = `${SITE_BASE_URL}${path ?? pathname}`;
    document.title = title;
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.append(canonical);
    }
    canonical.href = url;
    setMeta("name", "description", description);
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", description);
    setMeta("property", "og:url", url);
    if (image) setMeta("property", "og:image", image);
  }, [title, description, image, path, pathname, ready]);
}
