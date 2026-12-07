// Sans Pattern Studio UI controller
window.SansEditor = (function () {
  const STORAGE_KEY = "sans_pattern_maker_v1";

  class PatternEditor {
    constructor(opts = {}) {
      this.onSequenceChange = opts.onSequenceChange || (() => {});
      this.onTestSingle = opts.onTestSingle || (() => {});

      this.sequenceListEl = document.getElementById("sequence-list");
      this.sequenceCountEl = document.getElementById("sequence-count");
      this.inspectorEl = document.getElementById("inspector-body");
      this.testSingleBtn = document.getElementById("btn-test-single");

      this.sequence = [];
      this.selectedId = null;
      this.playingStepId = null;

      this._loadInitial();
      this._bindPaletteAndToolbar();
      this.render();
    }

    _loadInitial() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.sequence = parsed;
            this.selectedId = this.sequence[0].id;
            return;
          }
        }
      } catch (e) {
        // ignore storage errors
      }
      this.sequence = window.SansPatterns.getPreset("default3");
      this.selectedId = this.sequence[0]?.id || null;
    }

    _save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.sequence));
      } catch (e) {
        // ignore
      }
      this.onSequenceChange(this.sequence);
    }

    _bindPaletteAndToolbar() {
      document.querySelectorAll("[data-add-type]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const type = btn.getAttribute("data-add-type");
          const pat = window.SansPatterns.createPattern(type);
          this.sequence.push(pat);
          this.selectedId = pat.id;
          this._save();
          this.render();
        });
      });

      document.getElementById("btn-clear-all").addEventListener("click", () => {
        this.sequence = [];
        this.selectedId = null;
        this._save();
        this.render();
      });

      document.getElementById("btn-load-preset").addEventListener("click", () => {
        const presetName = document.getElementById("preset-select").value;
        this.sequence = window.SansPatterns.getPreset(presetName);
        this.selectedId = this.sequence[0]?.id || null;
        this._save();
        this.render();
      });

      this.testSingleBtn.addEventListener("click", () => {
        const pat = this.getSelected();
        if (pat) this.onTestSingle(pat);
      });
    }

    getSequence() {
      return this.sequence;
    }

    getSelected() {
      return this.sequence.find((p) => p.id === this.selectedId) || null;
    }

    setPlayingStepIndex(idx) {
      const pat = idx !== null && this.sequence[idx] ? this.sequence[idx] : null;
      this.playingStepId = pat ? pat.id : null;
      this.renderList();
    }

    render() {
      this.renderList();
      this.renderInspector();
    }

    renderList() {
      this.sequenceCountEl.textContent = String(this.sequence.length);
      this.sequenceListEl.innerHTML = "";

      if (this.sequence.length === 0) {
        this.sequenceListEl.innerHTML = `<div class="empty-hint">패턴이 비어 있습니다. 위 버튼으로 패턴을 추가하세요!</div>`;
        return;
      }

      const oppositeWarnings = window.SansPatterns.analyzeOppositeFlips(this.sequence);

      this.sequence.forEach((pat, idx) => {
        const item = document.createElement("div");
        item.className = "seq-item";
        if (pat.id === this.selectedId) item.classList.add("selected");
        if (pat.id === this.playingStepId) item.classList.add("active-playing");

        const opp = oppositeWarnings[pat.id];
        const oppHtml = opp
          ? `<span class="seq-opposite-warn">⚡ 정반대 중력 (${window.SansPatterns.DIR_LABELS[opp.from]} → ${window.SansPatterns.DIR_LABELS[opp.to]}) · -50 HP</span>`
          : "";

        item.innerHTML = `
          <div class="seq-meta">
            <div class="seq-title-row">
              <span class="seq-index">#${idx + 1}</span>
              <span>${window.SansPatterns.getPatternTitle(pat)}</span>
            </div>
            <div class="seq-sub">${window.SansPatterns.getPatternSummary(pat)}</div>
            ${oppHtml}
          </div>
          <div class="seq-actions">
            <button class="icon-btn" data-act="up" title="위로">▲</button>
            <button class="icon-btn" data-act="down" title="아래로">▼</button>
            <button class="icon-btn" data-act="dup" title="복제">⧉</button>
            <button class="icon-btn del" data-act="del" title="삭제">✕</button>
          </div>
        `;

        item.addEventListener("click", (e) => {
          const actBtn = e.target.closest("[data-act]");
          if (actBtn) {
            e.stopPropagation();
            const act = actBtn.getAttribute("data-act");
            if (act === "up" && idx > 0) {
              [this.sequence[idx - 1], this.sequence[idx]] = [this.sequence[idx], this.sequence[idx - 1]];
            } else if (act === "down" && idx < this.sequence.length - 1) {
              [this.sequence[idx + 1], this.sequence[idx]] = [this.sequence[idx], this.sequence[idx + 1]];
            } else if (act === "dup") {
              const copy = window.SansPatterns.createPattern(pat.type, { ...pat, id: undefined });
              this.sequence.splice(idx + 1, 0, copy);
              this.selectedId = copy.id;
            } else if (act === "del") {
              this.sequence.splice(idx, 1);
              if (this.selectedId === pat.id) {
                this.selectedId = this.sequence[Math.min(idx, this.sequence.length - 1)]?.id || null;
              }
            }
            this._save();
            this.render();
            return;
          }

          this.selectedId = pat.id;
          this.render();
        });

        this.sequenceListEl.appendChild(item);
      });
    }

    renderInspector() {
      const pat = this.getSelected();
      if (!pat) {
        this.testSingleBtn.disabled = true;
        this.inspectorEl.innerHTML = `<p class="empty-hint">위 목록에서 패턴을 선택하면 세부 옵션을 조정할 수 있습니다.</p>`;
        return;
      }

      this.testSingleBtn.disabled = false;
      const oppositeWarnings = window.SansPatterns.analyzeOppositeFlips(this.sequence);
      const opp = oppositeWarnings[pat.id];

      if (pat.type === "gravity_bones") {
        this.inspectorEl.innerHTML = `
          ${
            opp
              ? `<div class="opposite-callout">⚠ <strong>정반대 중력 발동!</strong> 이전 중력(${window.SansPatterns.DIR_LABELS[opp.from]})에서 정반대(${window.SansPatterns.DIR_LABELS[opp.to]})로 전환되어 피격 시 <strong>50 데미지</strong>가 적용됩니다.</div>`
              : ""
          }
          <div class="field-grid">
            <label class="field-row">
              <span class="field-label">중력 방향 (뼈 소환 쪽)</span>
              <select class="select-input" data-field="gravityDir">
                <option value="down" ${pat.gravityDir === "down" ? "selected" : ""}>아래 (↓ 바닥)</option>
                <option value="up" ${pat.gravityDir === "up" ? "selected" : ""}>위 (↑ 천장)</option>
                <option value="left" ${pat.gravityDir === "left" ? "selected" : ""}>왼쪽 (← 좌벽)</option>
                <option value="right" ${pat.gravityDir === "right" ? "selected" : ""}>오른쪽 (→ 우벽)</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">뼈 소환 방식</span>
              <select class="select-input" data-field="boneStyle">
                <option value="wave" ${pat.boneStyle === "wave" ? "selected" : ""}>이동 뼈 웨이브</option>
                <option value="popup" ${pat.boneStyle === "popup" ? "selected" : ""}>벽 전체 돌출 뼈</option>
                <option value="both" ${pat.boneStyle === "both" ? "selected" : ""}>혼합 (돌출 + 이동)</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">뼈 높이 <span class="field-val" data-val="boneHeightPct">${pat.boneHeightPct}%</span></span>
              <input type="range" min="20" max="62" step="2" value="${pat.boneHeightPct}" data-field="boneHeightPct" />
            </label>
            <label class="field-row">
              <span class="field-label">웨이브 뼈 개수 <span class="field-val" data-val="boneCount">${pat.boneCount}개</span></span>
              <input type="range" min="1" max="14" step="1" value="${pat.boneCount}" data-field="boneCount" />
            </label>
            <label class="field-row">
              <span class="field-label">뼈 이동 속도 <span class="field-val" data-val="boneSpeed">${pat.boneSpeed}px</span></span>
              <input type="range" min="120" max="380" step="10" value="${pat.boneSpeed}" data-field="boneSpeed" />
            </label>
            <label class="field-row">
              <span class="field-label">뼈 소환 지연 <span class="field-val" data-val="boneDelay">${pat.boneDelay.toFixed(2)}s</span></span>
              <input type="range" min="0.2" max="1.0" step="0.05" value="${pat.boneDelay}" data-field="boneDelay" />
            </label>
            <label class="field-row">
              <span class="field-label">패턴 지속시간 <span class="field-val" data-val="duration">${pat.duration.toFixed(1)}s</span></span>
              <input type="range" min="1.5" max="6.0" step="0.2" value="${pat.duration}" data-field="duration" />
            </label>
            <label class="field-row">
              <span class="field-label">뼈 데미지 <span class="field-val" data-val="boneDamage">${pat.boneDamage}</span></span>
              <input type="range" min="5" max="25" step="5" value="${pat.boneDamage}" data-field="boneDamage" />
            </label>
          </div>
        `;
      } else if (pat.type === "gaster_horizontal") {
        this.inspectorEl.innerHTML = `
          <div class="field-grid">
            <label class="field-row">
              <span class="field-label">블래스터 스킨 (보낸 이미지)</span>
              <select class="select-input" data-field="skin">
                <option value="classic" ${pat.skin === "classic" ? "selected" : ""}>클래식 화이트 (파란 눈)</option>
                <option value="dark" ${pat.skin === "dark" ? "selected" : ""}>다크 레드 (금+파란 눈)</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">설치 위치 (가로 방향)</span>
              <select class="select-input" data-field="sideMode">
                <option value="alternate" ${pat.sideMode === "alternate" ? "selected" : ""}>좌·우 교차 발사</option>
                <option value="left" ${pat.sideMode === "left" ? "selected" : ""}>왼쪽 설치 (→ 오른쪽)</option>
                <option value="right" ${pat.sideMode === "right" ? "selected" : ""}>오른쪽 설치 (← 왼쪽)</option>
                <option value="both" ${pat.sideMode === "both" ? "selected" : ""}>양쪽 동시 발사</option>
                <option value="track" ${pat.sideMode === "track" ? "selected" : ""}>플레이어 Y 위치 추적</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">세로 레인 배치</span>
              <select class="select-input" data-field="laneMode">
                <option value="wave" ${pat.laneMode === "wave" ? "selected" : ""}>상·중·하 웨이브</option>
                <option value="top_bottom" ${pat.laneMode === "top_bottom" ? "selected" : ""}>상+하 동시 / 중앙 교대</option>
                <option value="mid" ${pat.laneMode === "mid" ? "selected" : ""}>중앙 고정</option>
                <option value="random" ${pat.laneMode === "random" ? "selected" : ""}>랜덤 높이</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">하트 상태</span>
              <select class="select-input" data-field="soulMode">
                <option value="red" ${pat.soulMode === "red" ? "selected" : ""}>빨간 하트 (자유 이동)</option>
                <option value="keep" ${pat.soulMode === "keep" ? "selected" : ""}>현재 중력 유지</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">발사 횟수 <span class="field-val" data-val="count">${pat.count}발</span></span>
              <input type="range" min="1" max="12" step="1" value="${pat.count}" data-field="count" />
            </label>
            <label class="field-row">
              <span class="field-label">발사 간격 <span class="field-val" data-val="interval">${pat.interval.toFixed(2)}s</span></span>
              <input type="range" min="0.25" max="1.4" step="0.05" value="${pat.interval}" data-field="interval" />
            </label>
            <label class="field-row">
              <span class="field-label">입 벌리기/조준 시간 <span class="field-val" data-val="chargeTime">${pat.chargeTime.toFixed(2)}s</span></span>
              <input type="range" min="0.3" max="1.2" step="0.04" value="${pat.chargeTime}" data-field="chargeTime" />
            </label>
            <label class="field-row">
              <span class="field-label">레이저 지속 시간 <span class="field-val" data-val="beamDuration">${pat.beamDuration.toFixed(2)}s</span></span>
              <input type="range" min="0.22" max="0.9" step="0.04" value="${pat.beamDuration}" data-field="beamDuration" />
            </label>
            <label class="field-row full">
              <span class="field-label">레이저 두께 (블래스터 크기) <span class="field-val" data-val="beamWidth">${pat.beamWidth}px</span></span>
              <input type="range" min="26" max="64" step="2" value="${pat.beamWidth}" data-field="beamWidth" />
            </label>
          </div>
        `;
      } else if (pat.type === "sans_phase22") {
        this.inspectorEl.innerHTML = `
          <div class="field-grid">
            <label class="field-row">
              <span class="field-label">회전 방향</span>
              <select class="select-input" data-field="direction">
                <option value="cw" ${pat.direction === "cw" ? "selected" : ""}>시계 방향 (↻)</option>
                <option value="ccw" ${pat.direction === "ccw" ? "selected" : ""}>반시계 방향 (↺)</option>
                <option value="reverse" ${pat.direction === "reverse" ? "selected" : ""}>절반 후 역회전 (↻→↺)</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">블래스터 스킨</span>
              <select class="select-input" data-field="skin">
                <option value="classic" ${pat.skin === "classic" ? "selected" : ""}>클래식 화이트</option>
                <option value="dark" ${pat.skin === "dark" ? "selected" : ""}>다크 레드</option>
                <option value="mix" ${pat.skin === "mix" ? "selected" : ""}>교차 혼합</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">발사 간격 (기본 0.1초) <span class="field-val" data-val="interval">${pat.interval.toFixed(2)}s</span></span>
              <input type="range" min="0.05" max="0.30" step="0.01" value="${pat.interval}" data-field="interval" />
            </label>
            <label class="field-row">
              <span class="field-label">총 발사 수 <span class="field-val" data-val="count">${pat.count}발</span></span>
              <input type="range" min="8" max="60" step="2" value="${pat.count}" data-field="count" />
            </label>
            <label class="field-row">
              <span class="field-label">각도 간격 <span class="field-val" data-val="angleStep">${pat.angleStep}°</span></span>
              <input type="range" min="12" max="45" step="3" value="${pat.angleStep}" data-field="angleStep" />
            </label>
            <label class="field-row">
              <span class="field-label">하트 상태</span>
              <select class="select-input" data-field="soulMode">
                <option value="red" ${pat.soulMode === "red" ? "selected" : ""}>빨간 하트 (자유 이동)</option>
                <option value="keep" ${pat.soulMode === "keep" ? "selected" : ""}>현재 중력 유지</option>
              </select>
            </label>
            <label class="field-row">
              <span class="field-label">조준 시간 <span class="field-val" data-val="chargeTime">${pat.chargeTime.toFixed(2)}s</span></span>
              <input type="range" min="0.30" max="0.90" step="0.02" value="${pat.chargeTime}" data-field="chargeTime" />
            </label>
            <label class="field-row">
              <span class="field-label">레이저 지속 <span class="field-val" data-val="beamDuration">${pat.beamDuration.toFixed(2)}s</span></span>
              <input type="range" min="0.18" max="0.50" step="0.02" value="${pat.beamDuration}" data-field="beamDuration" />
            </label>
            <label class="field-row full">
              <span class="field-label">레이저 두께 <span class="field-val" data-val="beamWidth">${pat.beamWidth}px</span></span>
              <input type="range" min="24" max="48" step="2" value="${pat.beamWidth}" data-field="beamWidth" />
            </label>
          </div>
        `;
      }

      // Wire input listeners
      this.inspectorEl.querySelectorAll("[data-field]").forEach((el) => {
        const evt = el.tagName === "SELECT" ? "change" : "input";
        el.addEventListener(evt, () => {
          const field = el.getAttribute("data-field");
          const raw = el.value;
          const numericFields = new Set([
            "boneHeightPct", "boneCount", "boneSpeed", "boneDelay", "duration", "boneDamage",
            "count", "interval", "chargeTime", "beamDuration", "beamWidth", "angleStep",
          ]);
          pat[field] = numericFields.has(field) ? parseFloat(raw) : raw;

          // Update live badge text without rebuilding DOM while dragging slider
          const valBadge = this.inspectorEl.querySelector(`[data-val="${field}"]`);
          if (valBadge) {
            if (field === "boneHeightPct") valBadge.textContent = `${pat[field]}%`;
            else if (field === "boneCount") valBadge.textContent = `${pat[field]}개`;
            else if (field === "boneSpeed" || field === "beamWidth") valBadge.textContent = `${pat[field]}px`;
            else if (field === "count") valBadge.textContent = `${pat[field]}발`;
            else if (field === "angleStep") valBadge.textContent = `${pat[field]}°`;
            else if (field === "duration") valBadge.textContent = `${pat[field].toFixed(1)}s`;
            else if (["boneDelay", "interval", "chargeTime", "beamDuration"].includes(field)) {
              valBadge.textContent = `${pat[field].toFixed(2)}s`;
            } else {
              valBadge.textContent = String(pat[field]);
            }
          }

          this._save();
          this.renderList();
          if (field === "gravityDir") {
            this.renderInspector();
          }
        });
      });
    }
  }

  return {
    PatternEditor,
  };
})();
