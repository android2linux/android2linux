/**
 * @file The Install page: the four ways to carlOS (in the browser, in a virtual machine, on a phone
 * or computer that already runs Alpine Linux or postmarketOS, and a fresh install), each saying what works today and what is
 * coming. The web installer will take the last one's place.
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
          <h1 class="h1">Four ways<br><strong>to carlOS.</strong></h1>
          <p class="lead">carlOS is experimental: try it in your browser or a virtual machine first, and put it only on a phone you can spare. Installing it on a phone erases what is on it.</p>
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
          <div><div class="eyebrow"><b>2</b>In a virtual machine</div><h2>The real thing,<br><strong>in a window.</strong></h2></div>
          <div>
            <p>carlOS's VM image is the same system a phone gets, with the same packages and updates. Download an image from the <a href=${REPO + "/releases/latest"}>latest release</a>: <code>x86_64</code> for carlOS's desktop layout, <code>x86_64-phone</code> for a phone's screen.</p>
            <p>In virt-manager, import it as an existing disk, with the plain UEFI firmware (not the Secure Boot one) and Virtio video. It starts carlOS by itself, with no password. The <a href=${REPO + "#install"}>README</a> has the steps. Images for Apple Silicon Macs are coming.</p>
          </div>
        </section>
        <section class="chapter">
          <div><div class="eyebrow"><b>3</b>From Alpine or postmarketOS</div><h2>A device that<br><strong>runs Linux already.</strong></h2></div>
          <div>
            <p>A computer with <a href="https://alpinelinux.org">Alpine Linux</a> 3.24 or a phone with <a href="https://postmarketos.org">postmarketOS</a> v26.06 (its OpenRC edition) becomes carlOS with three commands, from carlOS's own signed repository, and a restart; <code>apk upgrade</code> keeps it current. On Alpine, use <code>doas</code> where it says <code>sudo</code>.</p>
            <pre><code>sudo wget -O /etc/apk/keys/carlos-packages.rsa.pub https://packages.trycarlos.dev/carlos-packages.rsa.pub
echo https://packages.trycarlos.dev/alpine/v$(cut -d. -f1,2 /etc/alpine-release)/carlos | sudo tee -a /etc/apk/repositories
sudo apk add carlos carlos-autologin</code></pre>
          </div>
        </section>
        <section class="chapter">
          <div><div class="eyebrow"><b>4</b>A fresh install</div><h2>From Android<br><strong>to carlOS.</strong></h2></div>
          <div>
            <p>Ready-made images are coming for supported phones, starting with the Xiaomi Redmi Note 9 Pro Max, with an installer on this page that flashes them from Chrome over USB.</p>
            <p>Today it takes two steps: Linux first, with <a href=${REPO + "#getting-started"}>the guides</a> (an AI assistant can walk you through them for your exact phone), then carlOS as above. Unlocking the bootloader comes first either way.</p>
          </div>
        </section>
      </div>`;
  }
}

View.register("site-install", SiteInstall);
