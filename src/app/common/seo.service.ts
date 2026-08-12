import { Injectable } from "@angular/core";
import { Meta, Title } from "@angular/platform-browser";

import { Page } from "../pages/page";

const CANONICAL_ORIGIN = "https://krescentcarasso.com";
const SITE_NAME = "Krescent Carasso Photography";
const DEFAULT_DESCRIPTION =
  "Bay Area food and portrait photographer Krescent Carasso. Commercial and " +
  "editorial work for restaurants, wineries and publications including " +
  "The New York Times, Forbes and GQ.";
const DEFAULT_IMAGE =
  CANONICAL_ORIGIN + "/wp-content/uploads/2016/12/arca-52-1024x683.jpg";
// The homepage is titled "Home" in WordPress, which is a wasted title tag. The
// root route keeps the branded one instead.
const HOME_TITLE = `${SITE_NAME} | San Francisco Food Photographer`;
const HOME_SLUGS = ["home", "home-old"];

/**
 * Keeps the document head in step with the current route.
 *
 * Apache serves one static index.html for every URL, so the shell can't carry
 * per-page metadata and deliberately ships without a canonical. Everything that
 * varies by route is set here instead, after bootstrap.
 */
@Injectable()
export class SeoService {

  constructor(private title: Title, private meta: Meta) {
  }

  /** Called on every NavigationEnd, before page content has necessarily loaded. */
  setForUrl(url: string) {
    const canonical = this.canonicalUrl(url);
    this.setCanonical(canonical);
    this.meta.updateTag({ property: "og:url", content: canonical });
  }

  /** Called once the page's content is available, to fill in the specifics. */
  setForPage(page: Page, url: string) {
    if (!page) {
      return;
    }
    const isHome = HOME_SLUGS.indexOf(page.slug) !== -1;
    const name = this.plainText(page.title && page.title.rendered);
    const description =
      this.summarise(page.content && page.content.rendered) || DEFAULT_DESCRIPTION;

    this.title.setTitle(
      isHome ? HOME_TITLE : name ? `${name} | ${SITE_NAME}` : SITE_NAME
    );
    this.meta.updateTag({ name: "description", content: description });
    this.meta.updateTag({ property: "og:title", content: isHome ? SITE_NAME : name || SITE_NAME });
    this.meta.updateTag({ property: "og:description", content: description });
    this.meta.updateTag({ property: "og:image", content: this.heroImage(page) });
    this.setForUrl(url);
  }

  /**
   * Collapses the many ways this site can be reached (www, trailing slashes,
   * query strings) onto one address, so the duplicate hosts stop competing.
   */
  private canonicalUrl(url: string): string {
    const path = (url || "/").split("?")[0].split("#")[0].replace(/\/+$/, "");
    return CANONICAL_ORIGIN + (path === "" ? "/" : path);
  }

  private setCanonical(href: string) {
    // TypeScript 2.3's querySelector has no generic overload; it returns Element.
    let link = document.head.querySelector("link[rel='canonical']") as HTMLLinkElement;
    if (!link) {
      link = document.createElement("link");
      link.setAttribute("rel", "canonical");
      document.head.appendChild(link);
    }
    link.setAttribute("href", href);
  }

  private heroImage(page: Page): string {
    const acf = page.acf || {};
    const hero = acf.hero_image || acf.grid_image;
    return (hero && (hero.sizes ? hero.sizes.large : hero.url)) || DEFAULT_IMAGE;
  }

  private plainText(html: string): string {
    if (!html) {
      return "";
    }
    const el = document.createElement("div");
    el.innerHTML = html;
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  /** Meta descriptions get truncated around 160 characters, so stop at a word. */
  private summarise(html: string): string {
    const text = this.plainText(html);
    if (text.length <= 160) {
      return text;
    }
    const clipped = text.substr(0, 160);
    return clipped.substr(0, clipped.lastIndexOf(" ")) + "…";
  }
}
