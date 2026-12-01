/**
 * @file The Install page: the three ways to carlOS (in the browser, on a phone already running
 * postmarketOS, and a fresh install), each saying what works today and what is coming. The web
 * installer will take the last one's place.
 */
import View from "@lightstart/light";
import { html } from "@lightstart/light/html";

const REPO = "https://github.com/trycarlos/carlos";

class SiteInstall extends View {
  render() {
    return html`
      <section class="hero install-hero" id="top">
        <div class="right">
          <div class="eyebrow">Install</div>
          <h1 class="h1">Three ways<br><strong>to carlOS.</strong></h1>
          <p class="lead">carlOS is experimental: try it in your browser first, and put it on a phone you can spare. Installing it on a phone erases what is on it.</p>
        </div>
      </section>
      <div class="install-ways">
        <section class="chapter">
          <div><div class="eyebrow"><b>1</b>In your browser</div><h2>Try it<br><strong>right now.</strong></h2></div>
          <div>
            <p>The phone on the <a href="/" data-no-router>home page</a> is carlOS itself, running in the page on demo data. <a href="https://os.trycarlos.dev">os.trycarlos.dev</a> runs it on its own: open it on your phone, or at a phone's size on a computer.</p>
            <p>Nothing is installed, and nothing leaves the tab.</p>
          </div>
        </section>
        <section class="chapter">
          <div><div class="eyebrow"><b>2</b>On postmarketOS</div><h2>A phone that<br><strong>runs Linux already.</strong></h2></div>
          <div>
            <p>On a phone with <a href="https://postmarketos.org">postmarketOS</a>, carlOS installs as a session next to Phosh, and you pick it on the login screen.</p>
            <p>Signed packages from carlOS's own repository are coming: <code>apk add carlos</code> to install it, <code>apk upgrade</code> to keep it current. Until then it installs from a build, as <a href=${REPO + "/blob/main/DEVELOPMENT.md#on-a-phone"}>DEVELOPMENT.md</a> describes.</p>
          </div>
        </section>
        <section class="chapter">
          <div><div class="eyebrow"><b>3</b>A fresh install</div><h2>From Android<br><strong>to carlOS.</strong></h2></div>
          <div>
            <p>Ready-made images are coming for supported phones, starting with the Xiaomi Redmi Note 9 Pro Max, with an installer on this page that flashes them from Chrome over USB.</p>
            <p>Today it takes two steps: Linux first, with <a href=${REPO + "#getting-started"}>the guides</a> (an AI assistant can walk you through them for your exact phone), then carlOS as above. Unlocking the bootloader comes first either way.</p>
          </div>
        </section>
      </div>`;
  }
}

View.register("site-install", SiteInstall);
