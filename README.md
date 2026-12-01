<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/lockup-dark.svg">
    <img src="docs/brand/lockup-light.svg" alt="carlOS" height="64">
  </picture>
</h1>

**Give your old Android a second life.**

<a href="https://trycarlos.dev"><img src="docs/images/carlos-hero.webp" alt="trycarlos.dev: carlOS running live in a phone beside the headline Give your old Android a second life"></a>

Your phone is a computer you paid for, and Google still decides what runs on it. carlOS takes it back: no Google account, and no company deciding which apps you can or can't install.

> **Experimental.** carlOS is a prototype, meant for advanced users for now. Try it in your browser at [trycarlos.dev](https://trycarlos.dev), and put it on a phone you can spare.

| Start | Search | Music | Messages |
|:---:|:---:|:---:|:---:|
| <img src="docs/images/carlos-start.webp" width="200" alt="Start: the person, messages, today's tasks, music and sites as live tiles"> | <img src="docs/images/carlos-ask.webp" width="200" alt="Search, with every app under the field"> | <img src="docs/images/carlos-music.webp" width="200" alt="Music"> | <img src="docs/images/carlos-messages.webp" width="200" alt="Messages"> |

| | |
|---|---|
| replaces | Android, on phones you already own |
| theme | Something new, or something you already know |
| apps | Whatever you want: built in, from the web, or your own |
| next | Ask the phone for an app, and it makes one |
| status | Prototype |

carlOS runs on Linux: [postmarketOS](https://postmarketos.org) on the phone, NixOS in its own images. Getting Linux onto a phone in the first place is half the work, so this repository holds both: carlOS itself, and the guides, phone notes and agent skill for turning an Android phone into a Linux pocket computer you control.

This repository was **android2linux** until the project was renamed carlOS: its guides, phone notes and apps carry on here, and its agent skill is now [`skills/carlos`](skills/carlos/SKILL.md).

## Contents

- [What's in this repository](#whats-in-this-repository)
- [Phones](#phones)
- [Getting started](#getting-started)
- [Safety](#safety)
- [Guides](#guides)
- [Apps](#apps)
- [Building carlOS](#building-carlos)
- [Contributing](#contributing)
- [License](#license)

## What's in this repository

| | |
|---|---|
| [`shell/`](shell/) | carlOS's interface: [`shell/app/`](shell/app/) is the page (a [Light](https://github.com/alantriesagain/lightstart) app), the rest is the backend that runs Chromium and talks to the system |
| [`phone/`](phone/) | carlOS on a postmarketOS phone: the build, the session and the checks |
| [`nixos/`](nixos/), [`pkgs/`](pkgs/), [`kernel/`](kernel/), [`keys/`](keys/) | carlOS's own images: NixOS, sealed and signed, with Secure Boot on carlOS's keys |
| [`scripts/`](scripts/) | Building, signing, booting and checking the images |
| [`website/`](website/) | [trycarlos.dev](https://trycarlos.dev), with the live demo |
| [`design/`](design/) | The guidelines, the design system and the screens' canvases |
| [`skills/carlos/`](skills/carlos/SKILL.md) | An agent skill for putting Linux on a phone: the method, the safety rules, and which guide to read when |
| [Guides](skills/carlos/references/guides/) | The method step by step, for any phone, and a list of [gotchas](skills/carlos/references/gotchas.md) |
| [`phones/`](phones/) | One folder per phone: what runs on it, how to install it, what works, the fixes it needs |
| [`apps/`](apps/) | Web apps reworked for phone screens, with one installer |
| [`AWESOME.md`](AWESOME.md) | The systems, tools, apps and communities this builds on |

## Phones

| Phone | Chip | Linux | Status |
|---|---|---|---|
| [Xiaomi Redmi Note 9 Pro Max](phones/xiaomi-excalibur/) (`excalibur`) | Snapdragon 720G | Ubuntu Touch 24.04; postmarketOS v26.06 | Both run. postmarketOS needs two fixes for this variant; no charger driver, but it charges from USB-C chargers with a device-tree fix; only the macro camera, with a device tree of its own |
| [Xiaomi Poco X8 Pro Max](phones/xiaomi-dash/) (`dash`) | Dimensity 9500s | none yet | No Linux port; Linux runs only inside Android |

The full list, generated from each phone's `phone.json`, is in [`phones/`](phones/).

| Ubuntu Touch 24.04 | | postmarketOS v26.06 |
|:---:|:---:|:---:|
| <img src="docs/images/ubuntu-touch-home.png" width="220" alt="Ubuntu Touch home screen with the launcher"> | <img src="docs/images/ubuntu-touch-apps.png" width="220" alt="Ubuntu Touch app drawer"> | <img src="docs/images/postmarketos-apps.png" width="220" alt="The Phosh app grid on postmarketOS: Console, Chromium, Firefox, Lichess and the standard apps"> |
| Home screen | App drawer | App grid in Phosh |

## Getting started

**With an AI assistant.** Install the skill so the assistant uses it when you talk about Linux on phones. Link it from a clone rather than copying it: the skill reads the `phones/` and `apps/` folders next to it, and `git pull` keeps everything current. For Claude Code:

```sh
git clone https://github.com/trycarlos/carlos ~/carlos
mkdir -p ~/.claude/skills
ln -s ~/carlos/skills/carlos ~/.claude/skills/carlos
```

Then start a session in a working folder and describe what you want, for example "I have a Redmi Note 9 Pro, can it run Linux?" or "my SIM doesn't work on postmarketOS". Other assistants that support agent skills can load the same folder.

**Without one.** Start with [Assess your phone](skills/carlos/references/guides/assess-your-phone.md) and follow the links.

## Safety

Flashing a phone can destroy it and its data. The skill and the guides keep to a few rules: never relock a bootloader on modified software, never flash an image for another codename, never go below the phone's anti-rollback index, and back up before anything that wipes. The assistant explains each step before running it; if it doesn't, ask. You are responsible for your device.

## Guides

### Process

| Guide | Covers |
|---|---|
| [Assess your phone](skills/carlos/references/guides/assess-your-phone.md) | Whether it can run Linux: codename, ports, unlock policy |
| [Unlock a Xiaomi from Linux](skills/carlos/references/guides/xiaomi-unlock-from-linux.md) | Mi Unlock binding, MiUnlockTool with browser login |
| [Safe flashing](skills/carlos/references/guides/safe-flashing.md) | Read-only checks, verifying ROMs, anti-rollback, never relock |
| [Ubuntu Touch](skills/carlos/references/guides/ubuntu-touch.md) | Installer, access, the read-only system, notch fix |
| [postmarketOS on an unsupported variant](skills/carlos/references/guides/postmarketos-unsupported-variant.md) | pmbootstrap from git, the U-Boot match patch, flashing |
| [Working from your PC](skills/carlos/references/guides/working-from-your-pc.md) | SSH, adb, screenshots, sudo, pitfalls |
| [Communities and AI](skills/carlos/references/guides/communities-and-ai.md) | Each project's rules, and how to report bugs |

### Hardware, by area

| Guide | Area | Covers |
|---|---|---|
| [Qualcomm modem debugging](skills/carlos/references/guides/qualcomm-modem-debugging.md) | Modem | From `DeviceNotReady` to a working modem |
| [Charging on a mainline Qualcomm kernel](skills/carlos/references/guides/charging-without-a-driver.md) | Charging, USB | No charger driver, and a USB-C port set to source only |
| [Cameras on a mainline Qualcomm kernel](skills/carlos/references/guides/mainline-camera.md) | Cameras | Why no camera shows, which sensors can work, a fix booted from a second entry |

### Interface

| Guide | Covers |
|---|---|
| [Chromium kiosk, and Chromium in Phosh](skills/carlos/references/guides/chromium-kiosk.md) | Full-screen web UIs with cage; web apps that fit the screen |
| [Your own interface, as a session on the login screen](skills/carlos/references/guides/your-own-session.md) | An interface of your own as a session next to Phosh, with a log out back |

Pitfalls from all of them, one line each: [Gotchas](skills/carlos/references/gotchas.md).

## Apps

Many services have no Linux app, only a web app made for a desktop screen. Each folder in [`apps/`](apps/) turns one into a phone app: the site in a Chromium window that fits the screen, an extension that adapts the layout where needed, and an icon in the app grid. So far: [WhatsApp](apps/whatsapp/), with an extension for a one-pane phone layout, and [Lichess](apps/lichess/), which fits as it is. [`apps/dev/`](apps/dev/) has the tools to build more.

## Building carlOS

- **Try the interface** in a browser: `cd shell/app && pnpm install && npx light serve`, then open it with `?backend=demo`. [`shell/app/README.md`](shell/app/README.md) has the rest.
- **On a postmarketOS phone:** [`phone/PLAN.md`](phone/PLAN.md) and [`phone/build.sh`](phone/build.sh) (the backend cross-compiles on a Mac or Linux machine) and [`phone/install.sh`](phone/install.sh), which adds carlOS as a session on the login screen next to Phosh.
- **carlOS's own images** are NixOS, built by [`scripts/builder`](scripts/builder) in a Linux builder VM and checked headless by [`scripts/boot-check.py`](scripts/boot-check.py). [`PLAN.md`](PLAN.md) is what is being built and why, [`ROADMAP.md`](ROADMAP.md) what comes next, and [`measurements.md`](measurements.md) what it costs.

## Contributing

Phones, apps, guide fixes and scripts are welcome, including a phone that can't run Linux yet. A change starts with an [issue](https://github.com/trycarlos/carlos/issues/new/choose) and arrives as a pull request; [CONTRIBUTING.md](CONTRIBUTING.md) has the workflow, what to test and what to leave out. Contributions made with an AI assistant are welcome here; postmarketOS forbids them in its own spaces ([Communities and AI](skills/carlos/references/guides/communities-and-ai.md)).

## License

MIT, see [LICENSE](LICENSE). The projects this builds on (postmarketOS, Ubuntu Touch, U-Boot, the Linux kernel, tqftpserv and others) have their own licenses. This repository contains no firmware: vendor firmware is proprietary and stays on your own machine.
