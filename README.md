# YT-Debloater

<p align="center">
  <img src="icons/icon128.png" width="96" height="96" alt="YT Debloat Logo" />
</p>

<h1 align="center">yt-debloater</h1>

I got sick of sharing a 15-second YouTube video and sending my friends a link that looked like an entire encrypted nuclear launch code just because YouTube loves sticking `?si=tracker_garbage` and `&pp=more_garbage` at the end of every URL.

So I made this. It sits in your browser, strips out tracking junk automatically, converts annoying Shorts links back into normal video links if you want, and lets you hide annoying UI stuff (Shorts reels, comments, sidebar recommendations, end-screen clutter) when you just want to watch a video in peace.

## Локальная сборка: удаление `start_radio`

Это форк проекта [b00skit/YT-Debloat](https://github.com/b00skit/YT-Debloat). В исходной версии параметр YouTube `start_radio` оставался в адресе. Здесь он удаляется, когда включён переключатель **Strip Extra Bloat**. Параметры плейлиста `list` и `index` также удаляются; **Detach Playlists** включён по умолчанию. ID видео (`v`) и время начала (`t`) сохраняются.

## Установка в Chrome

1. Открой страницу этого форка на GitHub, нажми **Code** → **Download ZIP**.
2. В Проводнике нажми правой кнопкой на скачанный ZIP и выбери **Извлечь все...**.
3. Перемести распакованную папку в постоянное место, например `Документы\Chrome Extensions\YT-Debloater`. Не удаляй и не перемещай её после установки: Chrome загружает расширение из этой папки.
4. Открой `chrome://extensions` и включи **Режим разработчика**.
5. Нажми **Загрузить распакованное расширение** и выбери папку, внутри которой находится `manifest.json` (не ZIP-файл).
6. Отключи установленную из магазина копию YT Debloater, но не удаляй её. Так расширения не будут одновременно обрабатывать одну ссылку.
7. Обнови открытые вкладки YouTube. Для проверки открой ссылку с `&start_radio=1`: параметр должен исчезнуть, а `v=...` остаться.

Эта локальная сборка не обновляется автоматически из Chrome Web Store. Для обновления скачай новую версию форка, распакуй её в постоянную папку и нажми **Обновить** на странице `chrome://extensions`.

---

## What it strips & blocks

### URL Cleaning
- **Trackers**: Removes `si`, `pp`, `feature`, and random attribution junk (`ab_channel`, `attr_tag`, etc.).
- **Shorts to Normal Player**: Optional switch that auto-redirects `/shorts/<id>` to the regular `/watch?v=<id>` desktop player.
- **Playlists & Timestamps**: Optional toggles if you want clean links without playlist tags (`list=`, `index=`) or time offsets (`t=`).

### UI Distractions (Toggles in popup)
- Shorts shelves and sidebar buttons
- Comments section
- Related videos sidebar
- End screen cards (those boxes that pop up over the last 10 seconds of a video)
- Live chat replay/stream chat

### Quick Link Cleaner Tool
If you just want to paste a messy link from your clipboard and get a clean one without changing your browser settings, open the popup, go to the **Stats** tab, paste the link, and click **Clean & Copy**.

---

## How to test it locally

1. Download or clone this repo.
2. Go to `chrome://extensions/` in Chrome.
3. Turn on **Developer mode** (top right switch).
4. Click **Load unpacked** (top left button).
5. Pick this project folder.
6. Open YouTube and you're good to go.

---

## Testing

If you want to run the test script:

```bash
node verify_extension.js
```

---

## pls no sue lol

YouTube is a trademark of Google LLC. This is an independent little project made out of mild annoyance with URL bloat and has zero affiliation with Google or YouTube.
