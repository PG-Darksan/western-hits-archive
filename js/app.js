/* ==========================================================================
   洋楽名曲アーカイブ＆日本語歌詞ガイド（1960–2026）— メインアプリケーション
   ========================================================================== */

(function () {
  "use strict";

  const THEME_KEY = "western_hits_theme_v1";
  const FAVS_KEY = "western_hits_favorites_v1";
  const NOTES_KEY = "western_hits_personal_notes_v1";
  const QUIZ_BEST_KEY = "western_hits_quiz_best_v1";

  const DECADE_OBI_COLORS = {
    "1960s": "hsl(10, 56%, 36%)",
    "1970s": "hsl(24, 62%, 38%)",
    "1980s": "hsl(352, 56%, 40%)",
    "1990s": "hsl(190, 38%, 32%)",
    "2000s": "hsl(212, 42%, 34%)",
    "2010s": "hsl(154, 34%, 32%)",
    "2020s": "hsl(8, 66%, 42%)"
  };

  const COUNTRY_LABELS = {
    US: "アメリカ",
    UK: "イギリス",
    SE: "スウェーデン",
    CA: "カナダ",
    IE: "アイルランド",
    AU: "オーストラリア",
    NO: "ノルウェー",
    BB: "バルバドス",
    FR: "フランス",
    NZ: "ニュージーランド",
    PR: "プエルトリコ",
    KR: "韓国（全編英語）"
  };

  const songs = (window.WESTERN_SONGS || []).slice();
  const pdSongs = (window.PUBLIC_DOMAIN_SONGS || []).slice();
  const eraSummaries = window.ERA_SUMMARIES || {};

  /* ========================================================================
     Utilities
     ======================================================================== */
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadJsonStorage(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJsonStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function getJapaneseEra(year) {
    if (year >= 2019) return `令和${year === 2019 ? "元" : year - 2018}年`;
    if (year >= 1989) return `平成${year === 1989 ? "元" : year - 1988}年`;
    return `昭和${year - 1925}年`;
  }

  function buildOfficialLinks(song) {
    const query = encodeURIComponent(`${song.artist} ${song.title}`);
    const ytQuery = encodeURIComponent(`${song.artist} ${song.title} official video`);
    const lyricsQuery = encodeURIComponent(`${song.artist} ${song.title} lyrics`);
    return [
      {
        label: "YouTube 公式MV検索 ↗",
        url: `https://www.youtube.com/results?search_query=${ytQuery}`
      },
      {
        label: "Spotify で聴く ↗",
        url: `https://open.spotify.com/search/${query}`
      },
      {
        label: "Apple Music で聴く ↗",
        url: `https://music.apple.com/jp/search?term=${query}`
      },
      {
        label: "Genius 公式歌詞・解説 ↗",
        url: `https://genius.com/search?q=${query}`
      },
      {
        label: "Musixmatch 許諾歌詞 ↗",
        url: `https://www.musixmatch.com/search/${lyricsQuery}`
      }
    ];
  }

  /* ========================================================================
     State
     ======================================================================== */
  const state = {
    decade: "all",
    year: "all",
    genre: "all",
    mood: "all",
    query: "",
    onlyFavs: false,
    sort: "desc", // desc (2026 -> 1960) | asc (1960 -> 2026)
    view: "timeline", // timeline | grid
    favorites: new Set(loadJsonStorage(FAVS_KEY, [])),
    notes: loadJsonStorage(NOTES_KEY, {}),
    filteredSongs: [],
    activeSongId: null,
    activeModalTab: "lyrics", // lyrics | phrases | note
    largeModalText: false,
    activePdId: pdSongs[0] ? pdSongs[0].id : null,
    pdMode: "bilingual", // bilingual | jp | en
    quizMode: "year", // year | phrase
    quizQuestions: [],
    quizIndex: 0,
    quizScore: 0,
    quizStreak: 0,
    quizAnswered: false,
    quizBest: loadJsonStorage(QUIZ_BEST_KEY, { year: 0, phrase: 0 })
  };

  /* ========================================================================
     Theme Toggle
     ======================================================================== */
  function initTheme() {
    const btn = document.getElementById("theme-toggle-btn");
    const moon = document.getElementById("theme-icon-moon");
    const sun = document.getElementById("theme-icon-sun");

    function applyTheme(theme) {
      document.documentElement.setAttribute("data-theme", theme);
      if (moon && sun) {
        moon.style.display = theme === "dark" ? "none" : "block";
        sun.style.display = theme === "dark" ? "block" : "none";
      }
    }

    const saved = (function () {
      try {
        return window.localStorage.getItem(THEME_KEY);
      } catch (_) {
        return null;
      }
    })();

    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(saved === "dark" || saved === "light" ? saved : prefersDark ? "dark" : "light");

    if (btn) {
      btn.addEventListener("click", () => {
        const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        applyTheme(next);
        try {
          window.localStorage.setItem(THEME_KEY, next);
        } catch (_) {}
      });
    }
  }

  /* ========================================================================
     Filters & Controls Setup
     ======================================================================== */
  function populateFilterSelects() {
    const yearSelect = document.getElementById("year-select");
    const genreSelect = document.getElementById("genre-select");
    const moodSelect = document.getElementById("mood-select");

    if (yearSelect) {
      const years = [...new Set(songs.map((s) => s.year))].sort((a, b) => b - a);
      years.forEach((y) => {
        const opt = document.createElement("option");
        opt.value = String(y);
        opt.textContent = `${y}年（${getJapaneseEra(y)}）`;
        yearSelect.appendChild(opt);
      });
    }

    if (genreSelect) {
      const genres = [...new Set(songs.map((s) => s.genre))];
      genres.forEach((g) => {
        const opt = document.createElement("option");
        opt.value = g;
        opt.textContent = g;
        genreSelect.appendChild(opt);
      });
    }

    if (moodSelect) {
      const moods = [...new Set(songs.map((s) => s.mood))];
      moods.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m;
        opt.textContent = m;
        moodSelect.appendChild(opt);
      });
    }
  }

  function renderDecadeTabs() {
    const container = document.getElementById("decade-tabs");
    if (!container) return;

    const decades = ["all", "2020s", "2010s", "2000s", "1990s", "1980s", "1970s", "1960s"];
    container.innerHTML = decades
      .map((dec) => {
        const count =
          dec === "all" ? songs.length : songs.filter((s) => s.decade === dec).length;
        const label = dec === "all" ? "全年代（1960–2026）" : eraSummaries[dec] ? eraSummaries[dec].jaLabel : dec;
        const active = state.decade === dec ? " is-active" : "";
        return `
          <button
            type="button"
            class="decade-tab${active}"
            id="decade-tab-${dec}"
            data-decade="${dec}"
            aria-pressed="${state.decade === dec ? "true" : "false"}"
          >
            <span>${escapeHtml(label)}</span>
            <span class="decade-tab-count">${count}</span>
          </button>
        `;
      })
      .join("");
  }

  function renderEraBanner() {
    const banner = document.getElementById("era-banner");
    if (!banner) return;

    if (state.decade === "all" || !eraSummaries[state.decade]) {
      banner.hidden = true;
      return;
    }

    const era = eraSummaries[state.decade];
    banner.hidden = false;
    banner.innerHTML = `
      <div class="era-banner-top">
        <span class="era-banner-range">${escapeHtml(era.range)}</span>
        <h3 class="era-banner-title">${escapeHtml(era.jaLabel)} — ${escapeHtml(era.headline)}</h3>
      </div>
      <p class="era-banner-desc">${escapeHtml(era.summary)}</p>
    `;
  }

  function getFilteredSongs() {
    const q = state.query.trim().toLowerCase();
    const list = songs.filter((song) => {
      if (state.decade !== "all" && song.decade !== state.decade) return false;
      if (state.year !== "all" && String(song.year) !== state.year) return false;
      if (state.genre !== "all" && song.genre !== state.genre) return false;
      if (state.mood !== "all" && song.mood !== state.mood) return false;
      if (state.onlyFavs && !state.favorites.has(song.id)) return false;

      if (q) {
        const haystack = [
          String(song.year),
          song.title,
          song.jpTitle,
          song.artist,
          song.artistJp,
          song.genre,
          song.mood,
          song.chartHighlight,
          song.japanTieIn,
          song.story,
          ...(song.keyPhrases || []).map((k) => `${k.phrase} ${k.meaning} ${k.kana}`),
          ...(song.lyricFlow || []).map((l) => `${l.enNote} ${l.jpGuide}`)
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (a.year !== b.year) {
        return state.sort === "desc" ? b.year - a.year : a.year - b.year;
      }
      return a.id.localeCompare(b.id);
    });

    return list;
  }

  function updateFavCountUI() {
    const favCountEl = document.getElementById("fav-count-badge");
    if (favCountEl) favCountEl.textContent = String(state.favorites.size);
    const favBtn = document.getElementById("fav-filter-btn");
    if (favBtn) {
      favBtn.classList.toggle("is-active", state.onlyFavs);
      favBtn.setAttribute("aria-pressed", state.onlyFavs ? "true" : "false");
    }
  }

  function renderSongCard(song) {
    const isFav = state.favorites.has(song.id);
    const obiColor = DECADE_OBI_COLORS[song.decade] || "var(--accent)";
    const firstPhrase = song.keyPhrases && song.keyPhrases[0] ? song.keyPhrases[0] : null;
    const coreGuide =
      song.lyricFlow && song.lyricFlow[1]
        ? song.lyricFlow[1].jpGuide
        : song.lyricFlow && song.lyricFlow[0]
          ? song.lyricFlow[0].jpGuide
          : song.story;

    return `
      <article
        class="song-card"
        id="card-${escapeHtml(song.id)}"
        data-song-id="${escapeHtml(song.id)}"
        tabindex="0"
        role="button"
        aria-label="${escapeHtml(song.year)}年 ${escapeHtml(song.title)}（${escapeHtml(song.artistJp)}）の日本語歌詞ガイドを開く"
      >
        <div class="song-obi" style="--obi-color: ${obiColor};" aria-hidden="true">
          <span class="song-obi-year">${song.year}</span>
          <span class="song-obi-disc"></span>
        </div>
        <div class="song-body">
          <div class="song-top-row">
            <div class="song-tags">
              <span class="tag">${escapeHtml(song.genre)}</span>
              <span class="tag tag-mood">${escapeHtml(song.mood)}</span>
            </div>
            <button
              type="button"
              class="card-fav-btn${isFav ? " is-fav" : ""}"
              data-fav-id="${escapeHtml(song.id)}"
              aria-label="${isFav ? "マイレコード棚から外す" : "マイレコード棚に保存"}"
              aria-pressed="${isFav ? "true" : "false"}"
              title="${isFav ? "保存済み" : "マイレコード棚に保存"}"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="${isFav ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
              </svg>
            </button>
          </div>

          <h3 class="song-title-en">${escapeHtml(song.title)}</h3>
          <p class="song-title-jp">${escapeHtml(song.jpTitle)}</p>
          <p class="song-artist">${escapeHtml(song.artist)}（${escapeHtml(song.artistJp)}）</p>
          <p class="song-snippet">${escapeHtml(coreGuide)}</p>

          <div class="song-card-foot">
            <span class="song-phrase-chip" title="${firstPhrase ? escapeHtml(firstPhrase.phrase + " = " + firstPhrase.meaning) : ""}">
              ${firstPhrase ? `“${escapeHtml(firstPhrase.phrase)}”` : escapeHtml(song.chartHighlight)}
            </span>
            <span class="song-open-cta">日本語ガイドを読む →</span>
          </div>
        </div>
      </article>
    `;
  }

  function renderArchive() {
    state.filteredSongs = getFilteredSongs();
    const listContainer = document.getElementById("songs-container");
    const summaryEl = document.getElementById("results-summary");
    const resetBtn = document.getElementById("reset-filters-btn");
    const clearSearchBtn = document.getElementById("search-clear-btn");

    if (clearSearchBtn) clearSearchBtn.hidden = state.query.length === 0;

    const hasActiveFilter =
      state.decade !== "all" ||
      state.year !== "all" ||
      state.genre !== "all" ||
      state.mood !== "all" ||
      state.query.trim() !== "" ||
      state.onlyFavs;

    if (resetBtn) resetBtn.hidden = !hasActiveFilter;

    if (summaryEl) {
      const yearCount = new Set(state.filteredSongs.map((s) => s.year)).size;
      summaryEl.innerHTML = `全 <strong>${songs.length}</strong> 曲中 <strong>${state.filteredSongs.length}</strong> 曲（<strong>${yearCount}</strong> 年分）を表示中`;
    }

    renderEraBanner();
    updateFavCountUI();

    if (!listContainer) return;

    if (state.filteredSongs.length === 0) {
      listContainer.innerHTML = `
        <div class="empty-state">
          <h3>条件に合う洋楽が見つかりませんでした</h3>
          <p>検索キーワードや年代・ジャンル・お気に入り絞り込みを緩めてもう一度お試しください。</p>
          <button type="button" class="btn btn-secondary btn-sm" id="empty-reset-btn">絞り込みをリセット</button>
        </div>
      `;
      const emptyBtn = document.getElementById("empty-reset-btn");
      if (emptyBtn) emptyBtn.addEventListener("click", resetFilters);
      return;
    }

    if (state.view === "grid") {
      listContainer.innerHTML = `<div class="songs-grid is-flat">${state.filteredSongs
        .map(renderSongCard)
        .join("")}</div>`;
      return;
    }

    // Group by year (Timeline View)
    const grouped = [];
    let currentYear = null;
    let currentBucket = null;
    state.filteredSongs.forEach((song) => {
      if (song.year !== currentYear) {
        currentYear = song.year;
        currentBucket = { year: song.year, items: [] };
        grouped.push(currentBucket);
      }
      currentBucket.items.push(song);
    });

    listContainer.innerHTML = grouped
      .map(
        (group) => `
          <div class="year-group" id="year-${group.year}">
            <div class="year-group-header">
              <span class="year-badge">${group.year}</span>
              <span class="year-era-jp">${escapeHtml(getJapaneseEra(group.year))}</span>
              <span class="year-rule" aria-hidden="true"></span>
            </div>
            <div class="songs-grid">
              ${group.items.map(renderSongCard).join("")}
            </div>
          </div>
        `
      )
      .join("");
  }

  function resetFilters() {
    state.decade = "all";
    state.year = "all";
    state.genre = "all";
    state.mood = "all";
    state.query = "";
    state.onlyFavs = false;

    const searchInput = document.getElementById("search-input");
    const yearSelect = document.getElementById("year-select");
    const genreSelect = document.getElementById("genre-select");
    const moodSelect = document.getElementById("mood-select");
    if (searchInput) searchInput.value = "";
    if (yearSelect) yearSelect.value = "all";
    if (genreSelect) genreSelect.value = "all";
    if (moodSelect) moodSelect.value = "all";

    renderDecadeTabs();
    renderArchive();
  }

  function toggleFavorite(songId) {
    if (state.favorites.has(songId)) {
      state.favorites.delete(songId);
    } else {
      state.favorites.add(songId);
    }
    saveJsonStorage(FAVS_KEY, [...state.favorites]);
    renderArchive();
    if (state.activeSongId === songId) {
      updateModalFavButton();
    }
  }

  /* ========================================================================
     Song Liner-Notes Modal
     ======================================================================== */
  function findSongById(id) {
    return songs.find((s) => s.id === id) || null;
  }

  function updateModalFavButton() {
    const btn = document.getElementById("modal-fav-btn");
    if (!btn || !state.activeSongId) return;
    const isFav = state.favorites.has(state.activeSongId);
    btn.classList.toggle("is-fav", isFav);
    btn.setAttribute("aria-pressed", isFav ? "true" : "false");
    btn.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="${isFav ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
      </svg>
    `;
  }

  function renderModalBody(song) {
    const bodyEl = document.getElementById("modal-body");
    if (!bodyEl) return;

    bodyEl.classList.toggle("is-large-text", state.largeModalText);

    const countryName = COUNTRY_LABELS[song.country] || song.country;
    const metaStrip = `
      <div class="modal-meta-strip">
        <span class="tag">${song.year}年（${escapeHtml(getJapaneseEra(song.year))}）</span>
        <span class="tag">${escapeHtml(song.genre)}</span>
        <span class="tag tag-mood">${escapeHtml(song.mood)}</span>
        <span class="tag">出身：${escapeHtml(countryName)}</span>
        <span class="tag">${escapeHtml(song.chartHighlight)}</span>
      </div>
      <div class="modal-story-box">
        <div><strong>楽曲ストーリー：</strong>${escapeHtml(song.story)}</div>
        <div style="margin-top:6px;"><strong>日本での親しまれ方：</strong>${escapeHtml(song.japanTieIn)}</div>
      </div>
    `;

    let tabContent = "";
    if (state.activeModalTab === "lyrics") {
      tabContent = `
        <p class="lyric-flow-notice">
          ※著作権法（複製権・翻訳権）に配慮し、歌詞全文の転載は行わず、曲の構成に沿った独自の日本語ストーリー意訳ガイドを掲載しています。
        </p>
        <div class="lyric-flow-list">
          ${song.lyricFlow
            .map(
              (sec) => `
                <section class="lyric-section-card">
                  <div class="lyric-section-head">
                    <span class="lyric-section-badge">${escapeHtml(sec.section)}</span>
                    <span class="lyric-section-cue">${escapeHtml(sec.enNote)}</span>
                  </div>
                  <p class="lyric-section-jp">${escapeHtml(sec.jpGuide)}</p>
                </section>
              `
            )
            .join("")}
        </div>
      `;
    } else if (state.activeModalTab === "phrases") {
      tabContent = `
        <p class="lyric-flow-notice">
          タイトルや楽曲を象徴する短い英語表現・イディオムの読み方とニュアンス解説です。洋楽リスニングや英語学習にお役立てください。
        </p>
        <div class="phrase-list">
          ${song.keyPhrases
            .map(
              (kp) => `
                <article class="phrase-card">
                  <div class="phrase-head">
                    <span class="phrase-en">${escapeHtml(kp.phrase)}</span>
                    <span class="phrase-kana">発音目安：${escapeHtml(kp.kana)}</span>
                  </div>
                  <p class="phrase-meaning">和訳：${escapeHtml(kp.meaning)}</p>
                  <p class="phrase-nuance">${escapeHtml(kp.nuance)}</p>
                </article>
              `
            )
            .join("")}
        </div>
      `;
    } else {
      const savedNote = state.notes[song.id] || "";
      tabContent = `
        <div class="personal-note-box">
          <p class="personal-note-hint">
            自分だけの日本語訳メモや、聴いたときの思い出・好きなフレーズの勉強メモを書き留められます（データはお使いのブラウザ内 <code>localStorage</code> にのみ保存され、外部へ公開されません）。
          </p>
          <textarea
            id="personal-note-input"
            class="personal-note-textarea"
            placeholder="例：サビのこの表現が好き、自分の意訳メモ、この曲を聴いていた思い出など…"
          >${escapeHtml(savedNote)}</textarea>
          <div class="personal-note-foot">
            <span class="note-status" id="personal-note-status">${savedNote ? "保存済みのメモがあります" : ""}</span>
            <div style="display:flex; gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="personal-note-clear-btn">クリア</button>
              <button type="button" class="btn btn-primary btn-sm" id="personal-note-save-btn">メモを保存</button>
            </div>
          </div>
        </div>
      `;
    }

    const officialLinks = buildOfficialLinks(song);
    const linksHtml = `
      <div class="official-links-block">
        <p class="official-links-title">公式音源・許諾済みフル歌詞サービスで聴く／読む</p>
        <div class="official-links-row">
          ${officialLinks
            .map(
              (lk) => `
                <a class="official-link-btn" href="${lk.url}" target="_blank" rel="noopener noreferrer">
                  ${escapeHtml(lk.label)}
                </a>
              `
            )
            .join("")}
        </div>
      </div>
    `;

    bodyEl.innerHTML = metaStrip + tabContent + linksHtml;

    if (state.activeModalTab === "note") {
      const saveBtn = document.getElementById("personal-note-save-btn");
      const clearBtn = document.getElementById("personal-note-clear-btn");
      const textarea = document.getElementById("personal-note-input");
      const status = document.getElementById("personal-note-status");

      if (saveBtn && textarea) {
        saveBtn.addEventListener("click", () => {
          const val = textarea.value.trim();
          if (val) {
            state.notes[song.id] = val;
          } else {
            delete state.notes[song.id];
          }
          saveJsonStorage(NOTES_KEY, state.notes);
          if (status) status.textContent = "ブラウザに保存しました";
        });
      }
      if (clearBtn && textarea) {
        clearBtn.addEventListener("click", () => {
          textarea.value = "";
          delete state.notes[song.id];
          saveJsonStorage(NOTES_KEY, state.notes);
          if (status) status.textContent = "メモを消去しました";
        });
      }
    }
  }

  function openSongModal(songId) {
    const song = findSongById(songId);
    if (!song) return;

    state.activeSongId = song.id;
    state.activeModalTab = "lyrics";

    const backdrop = document.getElementById("song-modal-backdrop");
    const vinyl = document.getElementById("modal-vinyl-badge");
    const yearEl = document.getElementById("modal-year-pill");
    const titleEn = document.getElementById("modal-title-en");
    const titleJp = document.getElementById("modal-title-jp");
    const artistEl = document.getElementById("modal-artist-line");

    if (vinyl) vinyl.style.setProperty("--modal-obi", DECADE_OBI_COLORS[song.decade] || "var(--accent)");
    if (yearEl) yearEl.textContent = `${song.year} · ${getJapaneseEra(song.year)}`;
    if (titleEn) titleEn.textContent = song.title;
    if (titleJp) titleJp.textContent = song.jpTitle;
    if (artistEl) artistEl.textContent = `${song.artist}（${song.artistJp}）`;

    updateModalTabButtons();
    updateModalFavButton();
    renderModalBody(song);
    updateModalNavButtons();

    if (backdrop) {
      backdrop.classList.add("is-open");
      backdrop.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
    }

    try {
      window.history.replaceState(null, "", `#song=${encodeURIComponent(song.id)}`);
    } catch (_) {}
  }

  function closeSongModal() {
    const backdrop = document.getElementById("song-modal-backdrop");
    if (!backdrop) return;
    backdrop.classList.remove("is-open");
    backdrop.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    state.activeSongId = null;

    if (window.location.hash.startsWith("#song=")) {
      try {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      } catch (_) {}
    }
  }

  function updateModalTabButtons() {
    document.querySelectorAll(".modal-tab-btn").forEach((btn) => {
      const isActive = btn.dataset.modalTab === state.activeModalTab;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
    });
  }

  function updateModalNavButtons() {
    const prevBtn = document.getElementById("modal-prev-btn");
    const nextBtn = document.getElementById("modal-next-btn");
    const list = state.filteredSongs.length ? state.filteredSongs : songs;
    const idx = list.findIndex((s) => s.id === state.activeSongId);

    if (prevBtn) {
      prevBtn.disabled = idx <= 0;
      prevBtn.dataset.targetId = idx > 0 ? list[idx - 1].id : "";
    }
    if (nextBtn) {
      nextBtn.disabled = idx < 0 || idx >= list.length - 1;
      nextBtn.dataset.targetId = idx >= 0 && idx < list.length - 1 ? list[idx + 1].id : "";
    }
  }

  /* ========================================================================
     Public Domain Bilingual Lyrics Viewer
     ======================================================================== */
  function renderPublicDomainSection() {
    const listEl = document.getElementById("pd-song-list");
    const readerEl = document.getElementById("pd-reader");
    if (!listEl || !readerEl || !pdSongs.length) return;

    listEl.innerHTML = pdSongs
      .map((item) => {
        const active = item.id === state.activePdId ? " is-active" : "";
        return `
          <button
            type="button"
            class="pd-song-btn${active}"
            id="pd-btn-${escapeHtml(item.id)}"
            data-pd-id="${escapeHtml(item.id)}"
            aria-pressed="${item.id === state.activePdId ? "true" : "false"}"
          >
            <span class="pd-song-btn-year">${item.year} · PUBLIC DOMAIN</span>
            <span class="pd-song-btn-title">${escapeHtml(item.title)}</span>
            <span class="pd-song-btn-jp">${escapeHtml(item.jpTitle)}</span>
          </button>
        `;
      })
      .join("");

    const activeSong = pdSongs.find((s) => s.id === state.activePdId) || pdSongs[0];
    const modeClass =
      state.pdMode === "jp" ? " mode-jp-only" : state.pdMode === "en" ? " mode-en-only" : "";

    readerEl.innerHTML = `
      <div class="pd-reader-head">
        <div>
          <h3 class="pd-reader-title">${escapeHtml(activeSong.title)}</h3>
          <p class="pd-reader-jp">${escapeHtml(activeSong.jpTitle)}</p>
          <p class="pd-reader-meta">${escapeHtml(activeSong.author)} ／ ${escapeHtml(activeSong.pdNote)}</p>
        </div>
        <div class="segmented" role="group" aria-label="対訳表示切替">
          <button type="button" class="segmented-btn${state.pdMode === "bilingual" ? " is-active" : ""}" id="pd-mode-bilingual" data-pd-mode="bilingual">英語×日本語 対訳</button>
          <button type="button" class="segmented-btn${state.pdMode === "jp" ? " is-active" : ""}" id="pd-mode-jp" data-pd-mode="jp">日本語のみ</button>
          <button type="button" class="segmented-btn${state.pdMode === "en" ? " is-active" : ""}" id="pd-mode-en" data-pd-mode="en">英語原詩のみ</button>
        </div>
      </div>

      <p class="pd-japan-note">${escapeHtml(activeSong.japanNote)}</p>

      ${activeSong.stanzas
        .map(
          (stanza) => `
            <div class="pd-stanza">
              <h4 class="pd-stanza-label">${escapeHtml(stanza.label)}</h4>
              <div class="pd-lines">
                ${stanza.lines
                  .map(
                    (line) => `
                      <div class="pd-line-row${modeClass}">
                        ${state.pdMode !== "jp" ? `<div class="pd-line-en">${escapeHtml(line.en)}</div>` : ""}
                        ${state.pdMode !== "en" ? `<div class="pd-line-jp">${escapeHtml(line.jp)}</div>` : ""}
                      </div>
                    `
                  )
                  .join("")}
              </div>
            </div>
          `
        )
        .join("")}
    `;
  }

  /* ========================================================================
     Interactive Quiz (Year Quiz & Phrase Translation Quiz)
     ======================================================================== */
  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function startQuiz(mode) {
    state.quizMode = mode || state.quizMode;
    state.quizIndex = 0;
    state.quizScore = 0;
    state.quizStreak = 0;
    state.quizAnswered = false;

    const picked = shuffle(songs).slice(0, 10);
    state.quizQuestions = picked.map((song) => {
      if (state.quizMode === "year") {
        const wrongYears = new Set([song.year]);
        const offsets = shuffle([-12, -9, -6, -4, -3, -2, 2, 3, 4, 6, 9, 12]);
        for (const off of offsets) {
          if (wrongYears.size >= 4) break;
          const candidate = song.year + off;
          if (candidate >= 1960 && candidate <= 2026) {
            wrongYears.add(candidate);
          }
        }
        while (wrongYears.size < 4) {
          wrongYears.add(1960 + Math.floor(Math.random() * 67));
        }
        const options = shuffle([...wrongYears]).map((y) => ({
          value: String(y),
          label: `${y}年（${getJapaneseEra(y)}）`
        }));
        return {
          song,
          correctValue: String(song.year),
          promptLabel: `QUESTION · ヒット年代当て`,
          questionText: `「${song.title}」（${song.artistJp}）は何年の人気ヒット曲？`,
          hint: `邦題：${song.jpTitle} ／ ${song.chartHighlight} ／ ${song.japanTieIn}`,
          options,
          explain: `${song.year}年（${getJapaneseEra(song.year)}）のヒット曲です。${song.story}`
        };
      } else {
        const phraseObj = song.keyPhrases[0];
        const distractors = shuffle(
          songs
            .filter((s) => s.id !== song.id && s.keyPhrases && s.keyPhrases[0])
            .map((s) => s.keyPhrases[0].meaning)
        )
          .filter((m) => m !== phraseObj.meaning)
          .slice(0, 3);
        const options = shuffle([phraseObj.meaning, ...distractors]).map((m) => ({
          value: m,
          label: m
        }));
        return {
          song,
          correctValue: phraseObj.meaning,
          promptLabel: `QUESTION · 英語フレーズ和訳クイズ`,
          questionText: `${song.year}年「${song.title}」に登場する “${phraseObj.phrase}” の意味は？`,
          hint: `アーティスト：${song.artist}（${song.artistJp}） ／ 発音目安：${phraseObj.kana}`,
          options,
          explain: `正解は「${phraseObj.meaning}」。${phraseObj.nuance}`
        };
      }
    });

    renderQuiz();
  }

  function renderQuiz() {
    const stage = document.getElementById("quiz-stage");
    const bestEl = document.getElementById("quiz-best-score");
    const scoreEl = document.getElementById("quiz-current-score");
    const progressEl = document.getElementById("quiz-progress-label");

    document.querySelectorAll("[data-quiz-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.quizMode === state.quizMode);
    });

    if (bestEl) bestEl.textContent = `${state.quizBest[state.quizMode] || 0} / 10`;
    if (scoreEl) scoreEl.textContent = `${state.quizScore}`;

    if (!stage) return;

    if (state.quizIndex >= state.quizQuestions.length) {
      if (progressEl) progressEl.textContent = "完了";
      const pct = Math.round((state.quizScore / state.quizQuestions.length) * 100);
      const rank =
        pct >= 90
          ? "レコード店主マスター級！"
          : pct >= 70
            ? "洋楽ライナーノーツ通！"
            : pct >= 50
              ? "洋楽リスナー中級！"
              : "洋楽タイムトラベラー入門！";
      stage.innerHTML = `
        <div style="text-align:center; padding: 12px 0;">
          <p class="quiz-prompt-label">QUIZ RESULT</p>
          <h3 class="quiz-question">${state.quizScore} / ${state.quizQuestions.length} 問正解（${pct}%）</h3>
          <p class="quiz-hint" style="display:inline-block; margin-bottom:20px;">称号：<strong>${rank}</strong></p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="quiz-retry-btn">もう10問チャレンジする</button>
            <button type="button" class="btn btn-secondary" id="quiz-switch-btn">
              ${state.quizMode === "year" ? "フレーズ和訳クイズを試す" : "ヒット年当てクイズを試す"}
            </button>
          </div>
        </div>
      `;
      const retryBtn = document.getElementById("quiz-retry-btn");
      const switchBtn = document.getElementById("quiz-switch-btn");
      if (retryBtn) retryBtn.addEventListener("click", () => startQuiz(state.quizMode));
      if (switchBtn)
        switchBtn.addEventListener("click", () =>
          startQuiz(state.quizMode === "year" ? "phrase" : "year")
        );
      return;
    }

    const q = state.quizQuestions[state.quizIndex];
    if (progressEl) progressEl.textContent = `${state.quizIndex + 1} / ${state.quizQuestions.length}`;

    stage.innerHTML = `
      <p class="quiz-prompt-label">${escapeHtml(q.promptLabel)}</p>
      <h3 class="quiz-question">${escapeHtml(q.questionText)}</h3>
      <p class="quiz-hint">${escapeHtml(q.hint)}</p>
      <div class="quiz-options" id="quiz-options-grid">
        ${q.options
          .map(
            (opt, i) => `
              <button
                type="button"
                class="quiz-option-btn"
                id="quiz-opt-${i}"
                data-opt-value="${escapeHtml(opt.value)}"
              >
                ${escapeHtml(opt.label)}
              </button>
            `
          )
          .join("")}
      </div>
      <div id="quiz-feedback-slot"></div>
      <div class="quiz-actions" id="quiz-actions-slot"></div>
    `;

    const grid = document.getElementById("quiz-options-grid");
    if (grid) {
      grid.addEventListener("click", (e) => {
        const btn = e.target.closest(".quiz-option-btn");
        if (!btn || state.quizAnswered) return;
        state.quizAnswered = true;

        const chosen = btn.dataset.optValue;
        const isCorrect = chosen === q.correctValue;
        if (isCorrect) {
          state.quizScore += 1;
          state.quizStreak += 1;
        } else {
          state.quizStreak = 0;
        }

        if (state.quizScore > (state.quizBest[state.quizMode] || 0)) {
          state.quizBest[state.quizMode] = state.quizScore;
          saveJsonStorage(QUIZ_BEST_KEY, state.quizBest);
        }

        if (scoreEl) scoreEl.textContent = String(state.quizScore);
        if (bestEl) bestEl.textContent = `${state.quizBest[state.quizMode] || 0} / 10`;

        grid.querySelectorAll(".quiz-option-btn").forEach((b) => {
          b.disabled = true;
          if (b.dataset.optValue === q.correctValue) {
            b.classList.add("is-correct");
          } else if (b === btn && !isCorrect) {
            b.classList.add("is-wrong");
          }
        });

        const fb = document.getElementById("quiz-feedback-slot");
        if (fb) {
          fb.innerHTML = `
            <div class="quiz-feedback">
              <p class="quiz-feedback-title">${isCorrect ? "正解！" : "惜しい！"}</p>
              <p class="quiz-feedback-body">${escapeHtml(q.explain)}</p>
            </div>
          `;
        }

        const actions = document.getElementById("quiz-actions-slot");
        if (actions) {
          actions.innerHTML = `
            <button type="button" class="btn btn-secondary btn-sm" id="quiz-open-song-btn">この曲の日本語ガイドを見る</button>
            <button type="button" class="btn btn-primary btn-sm" id="quiz-next-btn">
              ${state.quizIndex + 1 >= state.quizQuestions.length ? "結果を見る" : "次の問題へ →"}
            </button>
          `;
          const openBtn = document.getElementById("quiz-open-song-btn");
          const nextBtn = document.getElementById("quiz-next-btn");
          if (openBtn) openBtn.addEventListener("click", () => openSongModal(q.song.id));
          if (nextBtn) {
            nextBtn.addEventListener("click", () => {
              state.quizIndex += 1;
              state.quizAnswered = false;
              renderQuiz();
            });
          }
        }
      });
    }
  }

  /* ========================================================================
     Event Binding
     ======================================================================== */
  function bindEvents() {
    const decadeTabs = document.getElementById("decade-tabs");
    if (decadeTabs) {
      decadeTabs.addEventListener("click", (e) => {
        const btn = e.target.closest(".decade-tab");
        if (!btn) return;
        state.decade = btn.dataset.decade;
        state.year = "all";
        const yearSelect = document.getElementById("year-select");
        if (yearSelect) yearSelect.value = "all";
        renderDecadeTabs();
        renderArchive();
      });
    }

    const searchInput = document.getElementById("search-input");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        state.query = searchInput.value;
        renderArchive();
      });
    }

    const clearSearchBtn = document.getElementById("search-clear-btn");
    if (clearSearchBtn && searchInput) {
      clearSearchBtn.addEventListener("click", () => {
        state.query = "";
        searchInput.value = "";
        renderArchive();
        searchInput.focus();
      });
    }

    const yearSelect = document.getElementById("year-select");
    if (yearSelect) {
      yearSelect.addEventListener("change", () => {
        state.year = yearSelect.value;
        if (state.year !== "all") {
          state.decade = "all";
          renderDecadeTabs();
        }
        renderArchive();
      });
    }

    const genreSelect = document.getElementById("genre-select");
    if (genreSelect) {
      genreSelect.addEventListener("change", () => {
        state.genre = genreSelect.value;
        renderArchive();
      });
    }

    const moodSelect = document.getElementById("mood-select");
    if (moodSelect) {
      moodSelect.addEventListener("change", () => {
        state.mood = moodSelect.value;
        renderArchive();
      });
    }

    const favFilterBtn = document.getElementById("fav-filter-btn");
    if (favFilterBtn) {
      favFilterBtn.addEventListener("click", () => {
        state.onlyFavs = !state.onlyFavs;
        renderArchive();
      });
    }

    const resetBtn = document.getElementById("reset-filters-btn");
    if (resetBtn) resetBtn.addEventListener("click", resetFilters);

    const sortToggle = document.getElementById("sort-toggle-group");
    if (sortToggle) {
      sortToggle.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-sort]");
        if (!btn) return;
        state.sort = btn.dataset.sort;
        sortToggle.querySelectorAll("[data-sort]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.sort === state.sort);
        });
        renderArchive();
      });
    }

    const viewToggle = document.getElementById("view-toggle-group");
    if (viewToggle) {
      viewToggle.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-view]");
        if (!btn) return;
        state.view = btn.dataset.view;
        viewToggle.querySelectorAll("[data-view]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.view === state.view);
        });
        renderArchive();
      });
    }

    const randomBtn = document.getElementById("hero-random-song-btn");
    if (randomBtn) {
      randomBtn.addEventListener("click", () => {
        const pick = songs[Math.floor(Math.random() * songs.length)];
        if (pick) openSongModal(pick.id);
      });
    }

    // Card click / favorite delegation
    const songsContainer = document.getElementById("songs-container");
    if (songsContainer) {
      songsContainer.addEventListener("click", (e) => {
        const favBtn = e.target.closest(".card-fav-btn");
        if (favBtn) {
          e.stopPropagation();
          toggleFavorite(favBtn.dataset.favId);
          return;
        }
        const card = e.target.closest(".song-card");
        if (card) {
          openSongModal(card.dataset.songId);
        }
      });

      songsContainer.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          const card = e.target.closest(".song-card");
          if (card && !e.target.closest("button")) {
            e.preventDefault();
            openSongModal(card.dataset.songId);
          }
        }
      });
    }

    // Modal controls
    const backdrop = document.getElementById("song-modal-backdrop");
    const closeBtn = document.getElementById("modal-close-btn");
    const modalFavBtn = document.getElementById("modal-fav-btn");
    const modalTabs = document.getElementById("modal-tabs");
    const fontToggleBtn = document.getElementById("modal-font-toggle-btn");
    const prevBtn = document.getElementById("modal-prev-btn");
    const nextBtn = document.getElementById("modal-next-btn");

    if (closeBtn) closeBtn.addEventListener("click", closeSongModal);
    if (backdrop) {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeSongModal();
      });
    }
    if (modalFavBtn) {
      modalFavBtn.addEventListener("click", () => {
        if (state.activeSongId) toggleFavorite(state.activeSongId);
      });
    }
    if (modalTabs) {
      modalTabs.addEventListener("click", (e) => {
        const btn = e.target.closest(".modal-tab-btn");
        if (!btn) return;
        state.activeModalTab = btn.dataset.modalTab;
        updateModalTabButtons();
        const song = findSongById(state.activeSongId);
        if (song) renderModalBody(song);
      });
    }
    if (fontToggleBtn) {
      fontToggleBtn.addEventListener("click", () => {
        state.largeModalText = !state.largeModalText;
        fontToggleBtn.textContent = state.largeModalText ? "文字：大きめ" : "文字：標準";
        const bodyEl = document.getElementById("modal-body");
        if (bodyEl) bodyEl.classList.toggle("is-large-text", state.largeModalText);
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (prevBtn.dataset.targetId) openSongModal(prevBtn.dataset.targetId);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (nextBtn.dataset.targetId) openSongModal(nextBtn.dataset.targetId);
      });
    }

    document.addEventListener("keydown", (e) => {
      if (!state.activeSongId) return;
      if (e.key === "Escape") {
        closeSongModal();
        return;
      }
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT") return;
      if (e.key === "ArrowLeft" && prevBtn && prevBtn.dataset.targetId) {
        openSongModal(prevBtn.dataset.targetId);
      } else if (e.key === "ArrowRight" && nextBtn && nextBtn.dataset.targetId) {
        openSongModal(nextBtn.dataset.targetId);
      }
    });

    // Public Domain viewer delegation
    const pdSection = document.getElementById("public-domain-section");
    if (pdSection) {
      pdSection.addEventListener("click", (e) => {
        const songBtn = e.target.closest("[data-pd-id]");
        if (songBtn) {
          state.activePdId = songBtn.dataset.pdId;
          renderPublicDomainSection();
          return;
        }
        const modeBtn = e.target.closest("[data-pd-mode]");
        if (modeBtn) {
          state.pdMode = modeBtn.dataset.pdMode;
          renderPublicDomainSection();
        }
      });
    }

    // Quiz mode switch
    const quizModeGroup = document.getElementById("quiz-mode-group");
    if (quizModeGroup) {
      quizModeGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-quiz-mode]");
        if (!btn) return;
        startQuiz(btn.dataset.quizMode);
      });
    }
  }

  function handleInitialHash() {
    if (window.location.hash.startsWith("#song=")) {
      const id = decodeURIComponent(window.location.hash.slice("#song=".length));
      if (findSongById(id)) {
        openSongModal(id);
      }
    }
  }

  /* ========================================================================
     Init
     ======================================================================== */
  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    populateFilterSelects();
    renderDecadeTabs();
    renderArchive();
    renderPublicDomainSection();
    startQuiz("year");
    bindEvents();
    handleInitialHash();

    if (typeof window.initWesternHitsVisitorCounter === "function") {
      window.initWesternHitsVisitorCounter();
    }
  });
})();
