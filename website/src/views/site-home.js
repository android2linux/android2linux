import View from "@lightstart/light";
import { html } from "@lightstart/light/html";

/**
 * @param {number} y the note's height as a share of the screen
 * @param {string} title
 * @param {string} text
 */
const note = (y, title, text) => html`<li style=${"--y: " + y + "%"}><b>${title}</b>${text}</li>`;

class SiteHome extends View {
  hero() {
    return html`
      <section class="hero" id="top">
        <div class="left"><site-phone></site-phone></div>
        <div class="right">
          <site-mark class="big"></site-mark>
          <h1 class="h1"><span class="nowrap">Give your old Android</span><br><strong>a second life.</strong></h1>
          <p class="lead"><strong>carlOS</strong> is a web-first mobile operating system, built on Linux. Its interface makes websites and Progressive Web Apps look and feel like native apps, with no app store between you and them. Think of it as an open-source ChromeOS for phones, without the Google account.</p>
          <dl class="spec">
            <dt>replaces</dt><dd>Android, on the phone you already own.</dd>
            <dt>apps</dt><dd>Any website or web app, made to feel native.</dd>
            <dt>security</dt><dd>Every app in Chromium's battle-tested sandbox, with only what you allow.</dd>
            <dt>looks</dt><dd>Live tiles, solid or glass, in your colours.</dd>
            <dt>next</dt><dd>Ask the phone for an app, and it makes one.</dd>
            <dt>status</dt><dd>Experimental. For advanced users, for now.</dd>
          </dl>
          <div class="actions"><a class="btn line" href="#why" data-no-router>Why carlOS? ↓</a></div>
        </div>
      </section>`;
  }

  why() {
    return html`
      <div class="why" id="why">
        <section class="chapter">
          <div><div class="eyebrow">Why</div><h2>Why<br><strong>carlOS?</strong></h2></div>
          <div>
            <p>A phone is a computer. You paid for it, you carry it all day, and it holds more of your life than any other machine you own.</p>
            <p>But you don't decide what runs on it. Google and Apple do: which apps you may install, what those apps may do, and the day your phone stops getting updates. After that it goes in a drawer, still working.</p>
            <p>carlOS turns that around. It replaces Android on the phone you already have, with no Google account and no company in the middle. You install what you want, change what you don't like, and keep a good phone in use for years more.</p>
          </div>
        </section>
      </div>`;
  }

  tour() {
    return html`
      <section class="tour" id="tiles">
        <h2>Check your phone<br><strong>without opening anything.</strong></h2>
        <div class="tour-stage">
          <ul class="notes left">
            ${note(16, "You and today", "The date, the weather, a hello.")}
            ${note(37, "What's left to do", "Tick it off right on the tile.")}
            ${note(60, "Sites as tiles", "Hacker News, GitHub, anything.")}
          </ul>
          <img class="tour-shot" src="/screens/start.webp" alt="Start, with the person, messages, today's tasks, music and sites as tiles">
          <ul class="notes right">
            ${note(16, "Who wrote", "And how many are waiting.")}
            ${note(51, "What's playing", "Pause or skip without leaving.")}
            ${note(88, "Search, call, camera", "Always one thumb away.")}
          </ul>
        </div>
      </section>`;
  }

  chapters() {
    return html`
      <section class="chapter" id="ask">
        <div class="shot shots"><img src="/screens/ask.webp" alt="Search, with every app under the field"></div>
        <div>
          <div class="eyebrow"><b>2</b>Search</div>
          <h2>One field<br><strong>for everything.</strong></h2>
          <p>Type an app's name and it opens. Type an address and you're there. Anything else, it searches.</p>
          <p>Next, the same field is where you'll ask the phone itself, including for an app that doesn't exist yet.</p>
        </div>
      </section>
      <section class="chapter" id="apps">
        <div class="shot shots three"><img src="/screens/music.webp" alt="Music"><img src="/screens/messages.webp" alt="Messages"></div>
        <div>
          <div class="eyebrow"><b>3</b>Apps</div>
          <h2>Install what<br><strong>you want.</strong></h2>
          <p>Phone, Messages, Music, Camera, Photos, Files, Tasks and a browser come built in.</p>
          <p>For anything else, nobody has to approve it and nobody takes a cut. Any website can sit on Start as an app. Underneath it's Linux, and the terminal is a real one.</p>
        </div>
      </section>
      <section class="chapter" id="yours">
        <div class="shot shots three"><img src="/screens/theme-solid.webp" alt="Solid"><img src="/screens/theme-tinted.webp" alt="Tinted"><img src="/screens/start.webp" alt="Dark glass"></div>
        <div>
          <div class="eyebrow"><b>4</b>Looks</div>
          <h2>Change<br><strong>how it looks.</strong></h2>
          <p>Solid tiles, glass, tinted, or dark glass over a photo, with real photographs for the background and five typefaces.</p>
          <p>It asks the first time it starts, and you can change it whenever you like.</p>
        </div>
      </section>`;
  }

  status() {
    return html`
      <div class="band" id="web">
        <section class="chapter">
          <div>
            <div class="eyebrow"><b>5</b>Status</div>
            <h2>Already on<br><strong>a real phone.</strong></h2>
            <p>carlOS runs today on a Redmi Note 9 Pro Max and in virtual machines. For now it's for people who are happy to flash a phone.</p>
            <p>Next: more phones, and an assistant that can make the app you ask for.</p>
          </div>
        </section>
      </div>`;
  }

  render() {
    return html`${this.hero()}${this.why()}${this.tour()}${this.chapters()}${this.status()}`;
  }
}

View.register("site-home", SiteHome);
