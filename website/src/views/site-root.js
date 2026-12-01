import View from "@lightstart/light";
import { html } from "@lightstart/light/html";
import { MUSTACHE, WORDMARK } from "../lib/brand.js";

const GITHUB = "https://github.com/android2linux/android2linux";

const footerBrand = {
  name: "",
  href: "#top",
  logo: `<svg viewBox="0 0 256 256" width="34" height="34" aria-hidden="true"><rect width="256" height="256" fill="#0abfbc"/><path d="${MUSTACHE}" fill="#29221f" transform="translate(128 120) scale(.74) translate(-128 -127)"/></svg>`
    + `<svg viewBox="${WORDMARK.viewBox}" height="22" width="${Math.round(WORDMARK.width * 22 / WORDMARK.height)}" fill="#fcf7c5" role="img" aria-label="carlOS">${WORDMARK.letters.map((letter) => `<path transform="${letter.transform}" d="${letter.d}"/>`).join("")}</svg>`,
};

const footerColumns = [
  { title: "Explore", links: [{ label: "Why", href: "#why" }, { label: "Start", href: "#tiles" }, { label: "Apps", href: "#apps" }, { label: "Looks", href: "#yours" }, { label: "Status", href: "#web" }] },
  { title: "Try it", links: [{ label: "The live demo", href: "#top" }] },
  { title: "Code", links: [{ label: "GitHub", href: GITHUB }] },
];

class SiteRoot extends View {
  render() {
    return html`
      <header class="bar">
        <a class="brand" href="#top" aria-label="carlOS" data-no-router>
          <span class="tile" aria-hidden="true"><site-mark></site-mark></span><site-wordmark height="22"></site-wordmark>
        </a>
        <a class="flag" href="#web" data-no-router title="carlOS is early, experimental software: try it in the browser, or on a phone you can spare">Experimental</a>
        <nav><a href="#why" data-no-router>Why</a><a href="#tiles" data-no-router>Start</a><a href="#apps" data-no-router>Apps</a><a href="#yours" data-no-router>Looks</a><a href="#web" data-no-router>Status</a></nav>
        <a class="go" href="#top" data-no-router>Try it</a>
      </header>
      <app-container></app-container>
      <lc-footer .brand=${footerBrand} .columns=${footerColumns} copyright="A personal project. Set in Montserrat by Julieta Ulanovsky and others."></lc-footer>
    `;
  }
}

View.register("site-root", SiteRoot);
