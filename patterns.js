// Pattern schemas, defaults, presets, and gravity-reversal helpers
window.SansPatterns = (function () {
  let nextId = 1;
  function uid() {
    return "pat_" + (nextId++) + "_" + Math.random().toString(36).slice(2, 6);
  }

  const DIR_LABELS = {
    down: "아래 (↓)",
    up: "위 (↑)",
    left: "왼쪽 (←)",
    right: "오른쪽 (→)",
  };

  function isOppositeGravity(prevDir, nextDir) {
    if (!prevDir || !nextDir) return false;
    return (
      (prevDir === "down" && nextDir === "up") ||
      (prevDir === "up" && nextDir === "down") ||
      (prevDir === "left" && nextDir === "right") ||
      (prevDir === "right" && nextDir === "left")
    );
  }

  function createPattern(type, overrides = {}) {
    if (type === "gravity_bones") {
      return Object.assign(
        {
          id: uid(),
          type: "gravity_bones",
          enabled: true,
          gravityDir: "down",
          slamTelegraph: 0.28,
          boneStyle: "wave", // popup | wave | both
          boneCount: 5,
          boneHeightPct: 38,
          boneSpeed: 220,
          boneDelay: 0.42,
          boneDamage: 10,
          duration: 3.0,
        },
        overrides
      );
    }

    if (type === "gaster_horizontal") {
      return Object.assign(
        {
          id: uid(),
          type: "gaster_horizontal",
          enabled: true,
          skin: "classic", // classic | dark
          sideMode: "alternate", // alternate | left | right | both | track
          laneMode: "wave", // wave | top_bottom | mid | random
          count: 5,
          interval: 0.55,
          chargeTime: 0.52,
          beamDuration: 0.42,
          beamWidth: 40,
          soulMode: "red", // red | keep
        },
        overrides
      );
    }

    if (type === "sans_phase22") {
      return Object.assign(
        {
          id: uid(),
          type: "sans_phase22",
          enabled: true,
          skin: "classic", // classic | dark | mix
          interval: 0.1,
          count: 24,
          direction: "cw", // cw | ccw | reverse
          angleStep: 18,
          chargeTime: 0.48,
          beamDuration: 0.26,
          beamWidth: 34,
          soulMode: "red", // red | keep
        },
        overrides
      );
    }

    throw new Error("Unknown pattern type: " + type);
  }

  function estimatePatternDuration(pat) {
    if (pat.type === "gravity_bones") {
      return pat.duration;
    }
    if (pat.type === "gaster_horizontal") {
      return Math.max(0, pat.count - 1) * pat.interval + pat.chargeTime + pat.beamDuration + 0.45;
    }
    if (pat.type === "sans_phase22") {
      return Math.max(0, pat.count - 1) * pat.interval + pat.chargeTime + pat.beamDuration + 0.45;
    }
    return 2.0;
  }

  function getPatternTitle(pat) {
    if (pat.type === "gravity_bones") return "패턴 1: 중력 & 뼈";
    if (pat.type === "gaster_horizontal") return "패턴 2: 가스터 블래스터";
    if (pat.type === "sans_phase22") return "패턴 3: 샌즈전 22단계";
    return "패턴";
  }

  function getPatternSummary(pat) {
    if (pat.type === "gravity_bones") {
      const styleMap = { popup: "돌출뼈", wave: "이동뼈", both: "혼합뼈" };
      return `${DIR_LABELS[pat.gravityDir]} · ${styleMap[pat.boneStyle] || "뼈"} · 높이 ${pat.boneHeightPct}% · ${pat.duration.toFixed(1)}s`;
    }
    if (pat.type === "gaster_horizontal") {
      const sideMap = { alternate: "양쪽교차", left: "왼쪽→", right: "←오른쪽", both: "양쪽동시", track: "Y추적" };
      const skinMap = { classic: "클래식", dark: "다크레드" };
      return `${sideMap[pat.sideMode]} · ${pat.count}발 (${pat.interval.toFixed(2)}s 간격) · ${skinMap[pat.skin]}`;
    }
    if (pat.type === "sans_phase22") {
      const dirMap = { cw: "시계↻", ccw: "반시계↺", reverse: "반전" };
      return `전방향 ${pat.interval.toFixed(2)}s · ${pat.count}발 · ${dirMap[pat.direction]} ${pat.angleStep}°`;
    }
    return "";
  }

  /**
   * Computes which pattern steps trigger a 180-degree opposite gravity flip (-50 HP)
   * given the simulated gravity flow across the sequence.
   */
  function analyzeOppositeFlips(sequence) {
    let simGravity = null;
    const warnings = {};

    for (const pat of sequence) {
      if (!pat.enabled) continue;
      if (pat.type === "gravity_bones") {
        if (isOppositeGravity(simGravity, pat.gravityDir)) {
          warnings[pat.id] = {
            from: simGravity,
            to: pat.gravityDir,
          };
        }
        simGravity = pat.gravityDir;
      } else if (pat.soulMode === "red") {
        simGravity = null;
      }
    }
    return warnings;
  }

  function getPreset(name) {
    if (name === "gravity_hell") {
      return [
        createPattern("gravity_bones", { gravityDir: "down", boneStyle: "wave", boneCount: 5, boneHeightPct: 36, duration: 2.8 }),
        createPattern("gravity_bones", { gravityDir: "left", boneStyle: "popup", boneHeightPct: 40, duration: 2.2 }),
        createPattern("gravity_bones", { gravityDir: "right", boneStyle: "wave", boneCount: 4, boneHeightPct: 38, duration: 2.6 }),
        createPattern("gravity_bones", { gravityDir: "up", boneStyle: "popup", boneHeightPct: 38, duration: 2.4 }),
      ];
    }
    if (name === "blaster_rush") {
      return [
        createPattern("gaster_horizontal", { skin: "classic", sideMode: "alternate", laneMode: "wave", count: 6, interval: 0.42, chargeTime: 0.45, beamDuration: 0.35 }),
        createPattern("gaster_horizontal", { skin: "dark", sideMode: "both", laneMode: "top_bottom", count: 4, interval: 0.65, chargeTime: 0.5, beamDuration: 0.42 }),
        createPattern("sans_phase22", { skin: "mix", interval: 0.1, count: 28, direction: "reverse", angleStep: 18 }),
      ];
    }
    if (name === "sans22_marathon") {
      return [
        createPattern("sans_phase22", { skin: "classic", interval: 0.1, count: 20, direction: "cw", angleStep: 18, chargeTime: 0.45, beamDuration: 0.25 }),
        createPattern("sans_phase22", { skin: "dark", interval: 0.1, count: 24, direction: "ccw", angleStep: 18, chargeTime: 0.42, beamDuration: 0.25 }),
        createPattern("gaster_horizontal", { skin: "dark", sideMode: "track", count: 4, interval: 0.45, beamWidth: 46 }),
      ];
    }
    // default3: Clean showcase of all 3 patterns!
    return [
      createPattern("gravity_bones", { gravityDir: "down", boneStyle: "wave", boneCount: 4, boneHeightPct: 36, boneSpeed: 215, duration: 2.8 }),
      createPattern("gravity_bones", { gravityDir: "left", boneStyle: "popup", boneHeightPct: 38, duration: 2.2 }),
      createPattern("gaster_horizontal", { skin: "classic", sideMode: "alternate", laneMode: "wave", count: 5, interval: 0.52, chargeTime: 0.5, beamDuration: 0.38, beamWidth: 38 }),
      createPattern("sans_phase22", { skin: "classic", interval: 0.1, count: 24, direction: "cw", angleStep: 18, chargeTime: 0.48, beamDuration: 0.26, beamWidth: 34 }),
    ];
  }

  return {
    DIR_LABELS,
    isOppositeGravity,
    createPattern,
    estimatePatternDuration,
    getPatternTitle,
    getPatternSummary,
    analyzeOppositeFlips,
    getPreset,
  };
})();
