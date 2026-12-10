"use strict";

(() => {
  const media = window.PROJECT_MEDIA;
  if (!media) return;
  const players = [];
  let activePlayer = null;

  class VideoPlayer {
    constructor(id, item, comparison = false) {
      this.root = document.getElementById(id);
      this.video = this.root.querySelector("video");
      this.poster = this.root.querySelector(".player-poster");
      this.button = this.root.querySelector(".play-overlay");
      this.message = this.root.querySelector(".player-error");
      this.comparison = comparison;
      this.generation = 0;
      this.visible = false;
      this.select(item);
      this.initialAutoplayPending = true;
      this.button.addEventListener("click", () => this.play({ focusVideo: true }));
      this.video.addEventListener("play", () => {
        if (this.video.paused || !this.video.hasAttribute("src")) return;
        if (activePlayer && activePlayer !== this) activePlayer.release();
        activePlayer = this;
      });
      this.video.addEventListener("playing", () => this.root.classList.remove("is-loading"));
      this.video.addEventListener("error", () => {
        if (this.video.hasAttribute("src")) this.fail();
      });
      players.push(this);
    }

    select(item) {
      this.initialAutoplayPending = false;
      this.release();
      this.item = item;
      this.poster.src = item.poster;
      this.poster.width = item.width;
      this.poster.height = item.height;
      this.poster.alt = this.comparison
        ? `${item.title}: third-person input, Casual Exo2Ego, ${item.paired ? "ground-truth ego, " : ""}EgoX, Vista4D, and CrossView`
        : `${item.title}: third-person input video with estimated ego camera pose beside the generated first-person video`;
      this.video.setAttribute("aria-label", this.poster.alt);
      this.button.setAttribute("aria-label", `Play ${item.title}${this.comparison ? " comparison" : " example"}`);
      this.button.querySelector("span:last-child").textContent = this.comparison ? "Play comparison" : "Play example";
      this.message.hidden = true;
    }

    async play({ focusVideo = false } = {}) {
      this.initialAutoplayPending = false;
      if (activePlayer && activePlayer !== this) activePlayer.release();
      activePlayer = this;
      const generation = ++this.generation;
      this.message.hidden = true;
      this.button.disabled = true;
      this.root.classList.add("is-loading");
      this.button.querySelector("span:last-child").textContent = "Loading…";
      this.video.src = this.item.video;
      this.video.controls = true;
      // These are short research clips; half speed makes motion easier to inspect.
      this.video.defaultPlaybackRate = 0.5;
      this.video.playbackRate = 0.5;
      try {
        await this.video.play();
        if (generation !== this.generation) return;
        this.root.classList.add("has-video");
        this.root.classList.remove("is-loading");
        this.button.disabled = false;
        if (focusVideo) this.video.focus({ preventScroll: true });
      } catch (error) {
        if (generation !== this.generation || error.name === "AbortError") return;
        if (error.name === "NotAllowedError") {
          this.release();
          return;
        }
        this.fail();
      }
    }

    release() {
      this.generation += 1;
      if (this.video.hasAttribute("src")) {
        this.video.pause();
        this.video.removeAttribute("src");
        this.video.load();
      }
      this.video.controls = false;
      this.root.classList.remove("has-video", "is-loading");
      this.button.disabled = false;
      this.button.querySelector("span:last-child").textContent = this.comparison ? "Play comparison" : "Play example";
      if (activePlayer === this) activePlayer = null;
    }

    fail() {
      this.release();
      this.message.textContent = "The video could not load. Check your connection and click Play to try again.";
      this.message.hidden = false;
    }
  }

  function choice(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", onClick);
    return button;
  }

  function markSelected(container, index) {
    Array.from(container.children).forEach((button, position) => {
      button.setAttribute("aria-pressed", String(index === position));
    });
  }

  const teasers = media.examples.filter(item => item.group === "teaser");
  const teaserPlayer = new VideoPlayer("teaser-player", teasers[0]);
  const teaserChoices = document.getElementById("teaser-choices");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let teaserIndex = 0;
  let teaserPaused = false;

  function selectTeaser(index) {
    teaserIndex = index;
    teaserPlayer.select(teasers[index]);
    markSelected(teaserChoices, index);
    teaserPlayer.play();
  }

  function autoplayVisiblePlayer() {
    if (document.hidden || activePlayer || reducedMotion.matches) return;
    const next = players.find(player => player.visible &&
      (player === teaserPlayer ? !teaserPaused : player.initialAutoplayPending));
    if (next) next.play();
  }

  teasers.forEach((item, index) => {
    teaserChoices.append(choice(item.title, () => selectTeaser(index)));
  });
  teaserPlayer.video.addEventListener("ended", () => {
    if (teaserPlayer.video.ended && teaserPlayer.visible && !document.hidden && !reducedMotion.matches) {
      selectTeaser((teaserIndex + 1) % teasers.length);
    }
  });
  teaserPlayer.video.addEventListener("play", () => {
    teaserPaused = false;
  });
  teaserPlayer.video.addEventListener("pause", () => {
    const video = teaserPlayer.video;
    // Releasing an offscreen player also queues a pause event after its src is cleared.
    if (video.hasAttribute("src") && video.paused && !video.ended) teaserPaused = true;
  });
  markSelected(teaserChoices, 0);

  const results = media.examples.filter(item => item.group === "results");
  const resultPlayer = new VideoPlayer("results-player", results[0]);
  const resultChoices = document.getElementById("result-choices");
  let resultIndex = 0;
  function selectResult(index) {
    resultIndex = (index + results.length) % results.length;
    const item = results[resultIndex];
    resultPlayer.select(item);
    document.getElementById("result-title").textContent = item.title;
    document.getElementById("result-position").textContent = `${resultIndex + 1} / ${results.length}`;
    markSelected(resultChoices, resultIndex);
  }
  results.forEach((item, index) => {
    const button = choice("", () => {
      selectResult(index);
      // Bring the player back into view when a lower thumbnail is clicked.
      const rect = resultPlayer.root.getBoundingClientRect();
      if (rect.bottom < 120) {
        document.querySelector(".result-stage").scrollIntoView({ block: "start", behavior: "instant" });
      }
      resultPlayer.play();
    });
    button.className = "thumbnail";
    button.setAttribute("aria-label", `Play ${item.title}`);
    const image = document.createElement("img");
    image.src = item.thumbnail;
    image.alt = "";
    image.width = 384;
    image.height = 216;
    image.loading = "lazy";
    image.decoding = "async";
    const label = document.createElement("span");
    label.textContent = item.title;
    button.append(image, label);
    resultChoices.append(button);
  });
  markSelected(resultChoices, 0);
  document.getElementById("previous-result").addEventListener("click", () => selectResult(resultIndex - 1));
  document.getElementById("next-result").addEventListener("click", () => selectResult(resultIndex + 1));

  const comparisonPlayer = new VideoPlayer("comparison-player", media.comparisons[0], true);
  const comparisonChoices = document.getElementById("comparison-choices");
  media.comparisons.forEach((item, index) => {
    comparisonChoices.append(choice(item.title, () => {
      comparisonPlayer.select(item);
      markSelected(comparisonChoices, index);
      comparisonPlayer.play();
    }));
  });
  markSelected(comparisonChoices, 0);

  if ("IntersectionObserver" in window) {
    const visibilityObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const player = players.find(player => player.root === entry.target);
        player.visible = entry.isIntersecting;
        if (!player.visible) player.release();
      });
      autoplayVisiblePlayer();
    }, { threshold: 0 });
    players.forEach(player => visibilityObserver.observe(player.root));
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) players.forEach(player => player.release());
    else autoplayVisiblePlayer();
  });
  window.addEventListener("pagehide", () => players.forEach(player => player.release()));
})();
