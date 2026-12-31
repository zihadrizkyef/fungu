<p align="center">
  <img src="design/ikon/pratinjau-256.png" width="128" alt="Fungu icon: a leaping yellow mushroom">
</p>

<h1 align="center">Fungu</h1>

<p align="center">
  <b>An AI workspace that feels like play.</b><br>
  All your projects on one map. Click, type, and let the AI do the work.
</p>

<p align="center">
  <a href="https://github.com/zihadrizkyef/fungu/releases/latest"><b>⬇️ Download for Windows</b></a>
  &nbsp;·&nbsp; Free &nbsp;·&nbsp;
  <a href="README.md">Bahasa Indonesia</a> | English
</p>

<p align="center">
  <a href="docs/fungu/media/fungu-en.mp4">
    <img src="docs/fungu/media/fungu-en.webp" width="960" alt="Fungu video: the project map, starting a chat, many chats running at once, answering the AI, saving a draft, focusing on one branch, picking a model, and resuming when the quota returns">
  </a>
  <br>
  <sub>Click the picture for the sharp version (1 minute, no sound).</sub>
</p>

## What is Fungu?

You already use AI to get things done. It starts with one chat. Then five. Then twenty, across several projects, and you lose track: which ones are finished? Which ones are waiting for you?

Fungu puts everything on **one map**. Each project is a mushroom with its own color, and each chat is a branch. One look tells you what the AI is working on and what needs you.

The AI works right inside your project folder: it reads files, writes code, runs commands, and reports back.

## What you can do

### 🗺️ See every project at once
Pan, zoom, and arrange the map however you like. Group projects, say "Work" and "Fun", or stick notes on it like a whiteboard.

### ⚡ Run lots of work at the same time
Click **+** on a project, type what you want, send. While the AI works, start the next one. Running chats have a band of light circling them.

### 💡 Know when you are needed
When the AI needs a decision, its chat **lights up** and Fungu plays a sound. Pick an answer and the AI carries on. No interruptions at night? Set quiet hours.

### 📝 Save ideas without running them
Got an idea while you are busy? Just type it. It is saved as a draft automatically, waits on the map, and uses no quota until you send it.

### 🎯 Focus on one thing
Enter one branch and the rest disappears from view. Side projects won't tempt you while you work.

### 🔑 Use the AI plan you already have
Have a Claude subscription? Use it here, no API key needed. Fungu also works with GLM, Qwen, free models from opencode, or your own API key.

### ⏳ Resume when the quota returns
Claude quota ran out halfway? Tick one box. Once the quota is back, Fungu picks the work up again. Just leave the app open.

## Get started in 3 steps

1. **[Download Fungu](https://github.com/zihadrizkyef/fungu/releases/latest)**: get the `.exe` file and open it.
2. **Connect your AI** in **Settings → Model**. For a Claude subscription, install [Claude Code](https://code.claude.com/docs/en/setup) and log in first.
3. **Add your project folder**, click **+**, and type what you want.

After that, new versions show up in the app. No need to download again.

## Common questions

**Windows warns me when I open the installer. Why?**
The Fungu installer does not have a paid digital signature yet, so Windows does not recognize it. Make sure you downloaded it from the release page above, then choose **More info → Run anyway**.

**Is it really free?**
Fungu is free and its code is open. AI usage follows the subscription or API key you connect.

**Where does my data go?**
Your projects and map stay on your computer. Chats, along with the parts of files the AI reads, are sent to the AI provider you choose. More in [NOTICE.md](NOTICE.md).

**What about Mac and Linux?**
For now, ready-to-use releases are only available for Windows.

**Can the AI change my files without asking?**
That is up to you. You can have the AI ask before it changes anything, or give it full access.

## Behind Fungu

Fungu is built on [ZCode](https://github.com/zai-org/ZCode), an open source AI coding app, but it is not an official ZCode product. Both use the [Apache 2.0](LICENSE) license. Legal and third-party notices are in [NOTICE.md](NOTICE.md) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

Want to contribute or build it yourself? Start with the [development guide](docs/fungu/pengembangan.en.md) and the [full feature list](docs/fungu/fitur.en.md).
