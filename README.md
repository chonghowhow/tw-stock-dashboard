# 台股儀表板（手機＋電腦網頁）

- `src/`：原始碼。`python3 tools/build.py` 會產生 `docs/`（網站本體）。
- `tools/pack.mjs`：用 `docs/keys.json` 裡的公鑰把資料加密到 `docs/data/`。
- 明文資料和密碼都不放進這個 repo。`docs/data/*.enc` 只有輸入密碼才能解開。
