// Application bootstrap & UI state synchronization
document.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("battle-canvas");
  const modeBadge = document.getElementById("mode-badge");
  const progressText = document.getElementById("pattern-progress-text");
  const btnPlayMain = document.getElementById("btn-play-main");
  const btnStop = document.getElementById("btn-stop-battle");
  const btnRetry = document.getElementById("btn-retry-battle");
  const btnMute = document.getElementById("btn-mute");

  const overlay = document.getElementById("battle-overlay");
  const overlayIcon = document.getElementById("overlay-icon");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayDesc = document.getElementById("overlay-desc");
  const overlayStats = document.getElementById("overlay-stats");
  const btnOverlayRetry = document.getElementById("btn-overlay-retry");
  const btnOverlayEdit = document.getElementById("btn-overlay-edit");

  const settingMaxHp = document.getElementById("setting-max-hp");
  const settingHealItems = document.getElementById("setting-heal-items");

  const helpModal = document.getElementById("help-modal");
  document.getElementById("btn-help").addEventListener("click", () => helpModal.classList.remove("hidden"));
  document.getElementById("btn-close-help").addEventListener("click", () => helpModal.classList.add("hidden"));
  helpModal.addEventListener("click", (e) => {
    if (e.target === helpModal) helpModal.classList.add("hidden");
  });

  let lastRunSequence = [];

  const engine = new window.SansEngine.BattleEngine(canvas, {
    onStateChange: (info) => {
      if (info.state === "idle") {
        modeBadge.textContent = "🛠 에디터 미리보기";
        modeBadge.classList.remove("playing");
        progressText.textContent = "대기 중 — 오른쪽에서 패턴을 조합하고 플레이하세요";
        btnStop.classList.add("hidden");
        btnRetry.classList.add("hidden");
        overlay.classList.add("hidden");
        editor.setPlayingStepIndex(null);
      } else if (info.state === "playing") {
        modeBadge.textContent = "⚔ 플레이 중 (공격 불가)";
        modeBadge.classList.add("playing");
        const title = info.currentPattern ? window.SansPatterns.getPatternTitle(info.currentPattern) : "";
        progressText.textContent = `패턴 ${info.stepIndex + 1} / ${info.totalSteps} — ${title}`;
        btnStop.classList.remove("hidden");
        btnRetry.classList.remove("hidden");
        overlay.classList.add("hidden");
        editor.setPlayingStepIndex(info.stepIndex);
      } else if (info.state === "clear") {
        editor.setPlayingStepIndex(null);
        progressText.textContent = "클리어! 내가 만든 모든 패턴을 돌파했습니다!";
        overlayIcon.textContent = "♥";
        overlayIcon.style.color = "#facc15";
        overlayTitle.textContent = "CLEAR!";
        overlayTitle.style.color = "#facc15";
        overlayDesc.textContent = "직접 만든 샌즈 패턴을 모두 피하고 승리했습니다!";
        overlayStats.innerHTML = `
          <div><span>남은 HP</span><strong>${Math.ceil(info.hp)} / ${info.maxHp}</strong></div>
          <div><span>클리어 시간</span><strong>${info.battleTime.toFixed(2)}초</strong></div>
          <div><span>총 피격 횟수</span><strong>${info.stats.hitsTaken}회</strong></div>
          <div><span>받은 총 데미지</span><strong>${info.stats.damageTaken} DMG</strong></div>
        `;
        overlay.classList.remove("hidden");
      } else if (info.state === "gameover") {
        editor.setPlayingStepIndex(null);
        progressText.textContent = "게임 오버 — 다시 도전해 보세요!";
        overlayIcon.textContent = "💔";
        overlayIcon.style.color = "#ef4444";
        overlayTitle.textContent = "GAME OVER";
        overlayTitle.style.color = "#ef4444";
        overlayDesc.textContent = "의지를 잃지 마세요... 다시 도전해서 내 패턴을 깨보세요!";
        overlayStats.innerHTML = `
          <div><span>버틴 시간</span><strong>${info.battleTime.toFixed(2)}초</strong></div>
          <div><span>도달 패턴</span><strong>${info.stepIndex + 1} / ${info.totalSteps}</strong></div>
          <div><span>블래스터 피격</span><strong>${info.stats.blasterHits}회</strong></div>
          <div><span>정반대 중력 피격</span><strong>${info.stats.oppositeHits}회</strong></div>
        `;
        overlay.classList.remove("hidden");
      }
    },
  });

  const editor = new window.SansEditor.PatternEditor({
    onSequenceChange: () => {
      // keep config updated
    },
    onTestSingle: (pat) => {
      startWithSequence([pat]);
    },
  });

  function applySettings() {
    engine.setConfig({
      maxHp: parseInt(settingMaxHp.value, 10) || 100,
      healItems: parseInt(settingHealItems.value, 10) || 0,
    });
  }

  settingMaxHp.addEventListener("change", applySettings);
  settingHealItems.addEventListener("change", applySettings);
  applySettings();

  function startWithSequence(seq) {
    if (!seq || seq.length === 0) {
      alert("패턴 시퀀스가 비어 있습니다! 오른쪽에서 패턴을 하나 이상 추가해 주세요.");
      return;
    }
    applySettings();
    lastRunSequence = JSON.parse(JSON.stringify(seq));
    engine.startBattle(lastRunSequence);
    canvas.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  btnPlayMain.addEventListener("click", () => {
    startWithSequence(editor.getSequence());
  });

  btnStop.addEventListener("click", () => engine.stopToIdle());
  btnRetry.addEventListener("click", () => {
    if (lastRunSequence.length > 0) startWithSequence(lastRunSequence);
    else startWithSequence(editor.getSequence());
  });
  btnOverlayRetry.addEventListener("click", () => {
    if (lastRunSequence.length > 0) startWithSequence(lastRunSequence);
    else startWithSequence(editor.getSequence());
  });
  btnOverlayEdit.addEventListener("click", () => engine.stopToIdle());

  btnMute.addEventListener("click", () => {
    const nextMuted = !window.SansAudio.isMuted();
    window.SansAudio.setMuted(nextMuted);
    btnMute.textContent = nextMuted ? "🔇 사운드 OFF" : "🔊 사운드 ON";
  });

  // Global hotkeys R (retry) and Esc (stop)
  window.addEventListener("keydown", (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

    if (e.code === "KeyR" && engine.state !== "idle") {
      e.preventDefault();
      if (lastRunSequence.length > 0) startWithSequence(lastRunSequence);
    } else if (e.code === "Escape" && engine.state !== "idle") {
      e.preventDefault();
      engine.stopToIdle();
    }
  });
});
