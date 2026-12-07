// 60fps Undertale Sans Battle Engine
// Implements:
// - Authentic Red & Blue Soul physics (WASD + Arrows + Spacebar + Shift precision)
// - Pattern 1: Gravity manipulation + Bones spawned on the gravity-adjusted side + Opposite gravity = 50 dmg!
// - Pattern 2: Horizontal Gaster Blasters (jaw opens, laser fires from mouth like wasd.mp4, 20 dmg / 0.2s i-frames)
// - Pattern 3: Sans Phase 22 omni-directional sequential 0.1s Gaster Blasters
// - Player cannot attack (FIGHT locked) — survive all patterns to win!

window.SansEngine = (function () {
  const CANVAS_W = 760;
  const CANVAS_H = 540;

  const BLASTER_DAMAGE = 20;
  const BLASTER_INVULN = 0.2; // exact 0.2s invincibility per Gaster Blaster hit
  const OPPOSITE_GRAVITY_DAMAGE = 50; // exact 50 dmg on 180-deg opposite gravity

  class BattleEngine {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.callbacks = callbacks;

      this.keys = new Set();
      this.prevJumpPressed = false;

      this.state = "idle"; // idle | playing | clear | gameover
      this.time = 0;
      this.battleTime = 0;

      // Config
      this.maxHp = 100;
      this.healItemsMax = 0;
      this.healItemsLeft = 0;

      // Soul state
      this.hp = 100;
      this.soul = {
        x: CANVAS_W / 2,
        y: 350,
        vx: 0,
        vy: 0,
        mode: "red", // red | blue
        gravityDir: null, // null | down | up | left | right
        grounded: false,
        invulnTimer: 0,
        hurtFlash: 0,
      };

      // Dynamic battle box (centered horizontally, sitting below Sans)
      this.box = {
        x: 170,
        y: 230,
        w: 420,
        h: 195,
        targetW: 420,
        targetH: 195,
        centerY: 328,
      };

      // Sans animation state
      this.sans = {
        armRaise: 0,
        armDir: "down",
        eyeFlash: 0,
        serious: false,
      };

      // Entities
      this.sequence = [];
      this.stepIndex = 0;
      this.stepElapsed = 0;
      this.stepState = null;

      this.bones = [];
      this.warnings = [];
      this.blasters = [];
      this.popups = [];
      this.particles = [];

      // Effects
      this.shakeTimer = 0;
      this.shakeMag = 0;
      this.boxFlashTimer = 0;
      this.boxFlashColor = "#ffffff";

      // Stats
      this.stats = {
        hitsTaken: 0,
        damageTaken: 0,
        oppositeHits: 0,
        blasterHits: 0,
        boneHits: 0,
      };

      this._rafId = null;
      this._lastTs = 0;
      this._bindInput();
      this._startLoop();
    }

    _bindInput() {
      window.addEventListener("keydown", (e) => {
        const tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

        const code = e.code;
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
          if (this.state === "playing") e.preventDefault();
        }
        this.keys.add(code);

        if (code === "KeyH" && this.state === "playing") {
          this.useHealItem();
        }
      });

      window.addEventListener("keyup", (e) => {
        this.keys.delete(e.code);
      });

      // Click on ITEM button inside canvas HUD
      this.canvas.addEventListener("click", (e) => {
        if (this.state !== "playing") return;
        const rect = this.canvas.getBoundingClientRect();
        const cx = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
        const cy = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
        // ITEM button region around x: 390..505, y: 478..520
        if (cx >= 390 && cx <= 505 && cy >= 478 && cy <= 520) {
          this.useHealItem();
        }
      });
    }

    _startLoop() {
      const tick = (ts) => {
        if (!this._lastTs) this._lastTs = ts;
        const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
        this._lastTs = ts;
        this.update(dt);
        this.render();
        this._rafId = requestAnimationFrame(tick);
      };
      this._rafId = requestAnimationFrame(tick);
    }

    setConfig({ maxHp, healItems }) {
      this.maxHp = maxHp;
      this.healItemsMax = healItems;
      if (this.state === "idle") {
        this.hp = maxHp;
        this.healItemsLeft = healItems;
      }
    }

    startBattle(sequence) {
      const activeList = (sequence || []).filter((p) => p.enabled !== false);
      if (activeList.length === 0) return false;

      window.SansAudio.ensureCtx();

      this.sequence = JSON.parse(JSON.stringify(activeList));
      this.state = "playing";
      this.battleTime = 0;
      this.stepIndex = 0;
      this.stepElapsed = 0;

      this.hp = this.maxHp;
      this.healItemsLeft = this.healItemsMax;
      this.stats = { hitsTaken: 0, damageTaken: 0, oppositeHits: 0, blasterHits: 0, boneHits: 0 };

      this.bones = [];
      this.warnings = [];
      this.blasters = [];
      this.popups = [];
      this.particles = [];
      this.shakeTimer = 0;
      this.boxFlashTimer = 0;

      this.box.targetW = 420;
      this.box.targetH = 195;
      this.box.w = 420;
      this.box.h = 195;
      this.box.x = (CANVAS_W - this.box.w) / 2;
      this.box.y = this.box.centerY - this.box.h / 2;

      this.soul.x = CANVAS_W / 2;
      this.soul.y = this.box.centerY;
      this.soul.vx = 0;
      this.soul.vy = 0;
      this.soul.mode = "red";
      this.soul.gravityDir = null;
      this.soul.grounded = false;
      this.soul.invulnTimer = 0;
      this.soul.hurtFlash = 0;

      this.sans.armRaise = 0;
      this.sans.eyeFlash = 0;
      this.sans.serious = false;

      this._initStep(0);
      this._notifyState();
      return true;
    }

    stopToIdle() {
      this.state = "idle";
      this.bones = [];
      this.warnings = [];
      this.blasters = [];
      this.popups = [];
      this.particles = [];
      this.hp = this.maxHp;
      this.healItemsLeft = this.healItemsMax;
      this.soul.mode = "red";
      this.soul.gravityDir = null;
      this.soul.invulnTimer = 0;
      this.box.targetW = 420;
      this.box.targetH = 195;
      this.sans.serious = false;
      this.sans.armRaise = 0;
      this.sans.eyeFlash = 0;
      this._notifyState();
    }

    useHealItem() {
      if (this.state !== "playing" || this.healItemsLeft <= 0 || this.hp >= this.maxHp) return;
      this.healItemsLeft -= 1;
      const healed = Math.min(40, this.maxHp - this.hp);
      this.hp += healed;
      window.SansAudio.playHeal();
      this.popups.push({
        x: this.soul.x,
        y: this.soul.y - 16,
        text: `+${healed} HP`,
        color: "#4ade80",
        life: 0.9,
        maxLife: 0.9,
      });
    }

    _initStep(idx) {
      this.stepIndex = idx;
      this.stepElapsed = 0;
      const pat = this.sequence[idx];
      if (!pat) return;

      if (pat.type === "gravity_bones") {
        this.box.targetW = 420;
        this.box.targetH = 200;
        this.sans.serious = false;

        this.stepState = {
          slammed: false,
          bonesSpawned: false,
          waveCountSpawned: 0,
          nextWaveTime: pat.slamTelegraph + pat.boneDelay,
          popupPhase: "none", // none | warn | active | done
          popupTimer: 0,
        };
        // Telegraph Sans raising hand & eye flash
        this.sans.armRaise = 1;
        this.sans.armDir = pat.gravityDir;
        this.sans.eyeFlash = 1;

        this.warnings.push({
          kind: "gravity_arrow",
          dir: pat.gravityDir,
          timer: Math.max(0.05, pat.slamTelegraph),
          maxTimer: Math.max(0.05, pat.slamTelegraph),
          isOpposite: window.SansPatterns.isOppositeGravity(this.soul.gravityDir, pat.gravityDir),
        });
      } else if (pat.type === "gaster_horizontal") {
        this.box.targetW = 430;
        this.box.targetH = 195;
        this.sans.serious = true;

        if (pat.soulMode === "red") {
          this.soul.mode = "red";
          this.soul.gravityDir = null;
        }

        this.stepState = {
          spawned: 0,
          nextSpawnAt: 0.12,
        };
      } else if (pat.type === "sans_phase22") {
        // Classic square arena for Sans Phase 22 omni-directional blasters!
        this.box.targetW = 246;
        this.box.targetH = 246;
        this.sans.serious = true;

        if (pat.soulMode === "red") {
          this.soul.mode = "red";
          this.soul.gravityDir = null;
        }

        this.stepState = {
          spawned: 0,
          nextSpawnAt: 0.28, // slight pause for box morph to square
          currentAngleDeg: -90,
        };
      }

      this._notifyState();
    }

    _notifyState() {
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange({
          state: this.state,
          stepIndex: this.stepIndex,
          totalSteps: this.sequence.length,
          currentPattern: this.sequence[this.stepIndex] || null,
          hp: this.hp,
          maxHp: this.maxHp,
          stats: { ...this.stats },
          battleTime: this.battleTime,
        });
      }
    }

    update(dt) {
      this.time += dt;

      // Smoothly morph battle box
      const lerp = 1 - Math.exp(-12 * dt);
      this.box.w += (this.box.targetW - this.box.w) * lerp;
      this.box.h += (this.box.targetH - this.box.h) * lerp;
      this.box.x = (CANVAS_W - this.box.w) * 0.5;
      this.box.y = this.box.centerY - this.box.h * 0.5;

      // Decay effects
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.boxFlashTimer > 0) this.boxFlashTimer = Math.max(0, this.boxFlashTimer - dt);
      if (this.sans.armRaise > 0) this.sans.armRaise = Math.max(0, this.sans.armRaise - dt * 1.6);
      if (this.sans.eyeFlash > 0) this.sans.eyeFlash = Math.max(0, this.sans.eyeFlash - dt * 1.4);

      if (this.state !== "playing") {
        // Keep idle heart centered nicely
        this.soul.x = this.box.x + this.box.w / 2;
        this.soul.y = this.box.y + this.box.h / 2;
        return;
      }

      this.battleTime += dt;
      this.stepElapsed += dt;

      if (this.soul.invulnTimer > 0) this.soul.invulnTimer = Math.max(0, this.soul.invulnTimer - dt);
      if (this.soul.hurtFlash > 0) this.soul.hurtFlash = Math.max(0, this.soul.hurtFlash - dt);

      // Update current pattern step
      this._updateCurrentPattern(dt);

      // Update soul movement & physics
      this._updateSoul(dt);

      // Update warnings, bones, blasters, popups, particles
      this._updateWarnings(dt);
      this._updateBones(dt);
      this._updateBlasters(dt);
      this._updatePopupsAndParticles(dt);

      // Check step advance
      const pat = this.sequence[this.stepIndex];
      if (pat && this.state === "playing") {
        const stepDone = this._isStepFinished(pat);
        if (stepDone) {
          if (this.stepIndex + 1 < this.sequence.length) {
            this._initStep(this.stepIndex + 1);
          } else if (this.blasters.length === 0 && this.bones.length === 0 && this.warnings.length === 0) {
            this.state = "clear";
            window.SansAudio.playClear();
            this._notifyState();
          }
        }
      }
    }

    _isStepFinished(pat) {
      if (pat.type === "gravity_bones") {
        return this.stepElapsed >= pat.duration;
      }
      if (pat.type === "gaster_horizontal" || pat.type === "sans_phase22") {
        return this.stepState.spawned >= pat.count && this.blasters.length === 0;
      }
      return true;
    }

    _updateCurrentPattern(dt) {
      const pat = this.sequence[this.stepIndex];
      if (!pat) return;

      if (pat.type === "gravity_bones") {
        // 1. Trigger gravity slam after telegraph
        if (!this.stepState.slammed && this.stepElapsed >= pat.slamTelegraph) {
          this.stepState.slammed = true;
          this._applyGravitySlam(pat.gravityDir);
        }

        // 2. Spawn bones on the gravity-adjusted wall!
        const afterSlamTime = pat.slamTelegraph + pat.boneDelay;
        if (this.stepElapsed >= afterSlamTime) {
          if ((pat.boneStyle === "popup" || pat.boneStyle === "both") && this.stepState.popupPhase === "none") {
            this.stepState.popupPhase = "warn";
            window.SansAudio.playBoneWarning();
            const warnDur = 0.38;
            this.warnings.push({
              kind: "bone_wall",
              dir: pat.gravityDir,
              heightPct: pat.boneHeightPct,
              timer: warnDur,
              maxTimer: warnDur,
              onExpire: () => {
                if (this.state !== "playing") return;
                this._spawnPopupWallBones(pat.gravityDir, pat.boneHeightPct, pat.boneDamage, Math.max(0.45, pat.duration - this.stepElapsed - 0.25));
              },
            });
          }

          if (pat.boneStyle === "wave" || pat.boneStyle === "both") {
            if (
              this.stepState.waveCountSpawned < pat.boneCount &&
              this.stepElapsed >= this.stepState.nextWaveTime
            ) {
              this._spawnSlidingBone(pat.gravityDir, pat.boneHeightPct, pat.boneSpeed, pat.boneDamage, this.stepState.waveCountSpawned);
              this.stepState.waveCountSpawned++;
              const waveGap = Math.max(0.28, (pat.duration - afterSlamTime - 0.45) / Math.max(1, pat.boneCount));
              this.stepState.nextWaveTime = this.stepElapsed + waveGap;
            }
          }
        }
      } else if (pat.type === "gaster_horizontal") {
        while (this.stepState.spawned < pat.count && this.stepElapsed >= this.stepState.nextSpawnAt) {
          this._spawnHorizontalBlaster(pat, this.stepState.spawned);
          this.stepState.spawned++;
          this.stepState.nextSpawnAt += pat.interval;
        }
      } else if (pat.type === "sans_phase22") {
        while (this.stepState.spawned < pat.count && this.stepElapsed >= this.stepState.nextSpawnAt) {
          this._spawnPhase22Blaster(pat, this.stepState.spawned);
          this.stepState.spawned++;
          this.stepState.nextSpawnAt += pat.interval;
        }
      }
    }

    _applyGravitySlam(newDir) {
      const prevDir = this.soul.gravityDir;
      const opposite = window.SansPatterns.isOppositeGravity(prevDir, newDir);

      this.soul.mode = "blue";
      this.soul.gravityDir = newDir;
      this.soul.grounded = false;

      // Slam velocity straight toward the new gravity wall
      const slamSpeed = 760;
      if (newDir === "down") { this.soul.vx = 0; this.soul.vy = slamSpeed; }
      else if (newDir === "up") { this.soul.vx = 0; this.soul.vy = -slamSpeed; }
      else if (newDir === "left") { this.soul.vx = -slamSpeed; this.soul.vy = 0; }
      else if (newDir === "right") { this.soul.vx = slamSpeed; this.soul.vy = 0; }

      window.SansAudio.playGravitySlam(opposite);
      this.shakeTimer = opposite ? 0.32 : 0.16;
      this.shakeMag = opposite ? 9 : 4;
      this.boxFlashTimer = opposite ? 0.25 : 0.12;
      this.boxFlashColor = opposite ? "#ef4444" : "#38bdf8";

      // EXACT RULE: "중력 조정을 당했을 때 중력이 정 반대로 조정된다면 데미지 50"
      if (opposite) {
        this._applyDamage(OPPOSITE_GRAVITY_DAMAGE, 0.25, "정반대 중력! -50", "#ef4444", "opposite");
      }
    }

    _spawnPopupWallBones(dir, heightPct, damage, holdLife) {
      const b = this.box;
      const depth = ((dir === "down" || dir === "up") ? b.h : b.w) * (heightPct / 100);
      const boneThick = 14;
      const step = 18;

      if (dir === "down") {
        for (let x = b.x + 6; x <= b.x + b.w - boneThick - 4; x += step) {
          this.bones.push({
            x, y: b.y + b.h - depth, w: boneThick, h: depth,
            vx: 0, vy: 0, life: holdLife, maxLife: holdLife,
            damage, popupSide: "down", targetDepth: depth,
          });
        }
      } else if (dir === "up") {
        for (let x = b.x + 6; x <= b.x + b.w - boneThick - 4; x += step) {
          this.bones.push({
            x, y: b.y, w: boneThick, h: depth,
            vx: 0, vy: 0, life: holdLife, maxLife: holdLife,
            damage, popupSide: "up", targetDepth: depth,
          });
        }
      } else if (dir === "left") {
        for (let y = b.y + 6; y <= b.y + b.h - boneThick - 4; y += step) {
          this.bones.push({
            x: b.x, y, w: depth, h: boneThick,
            vx: 0, vy: 0, life: holdLife, maxLife: holdLife,
            damage, popupSide: "left", targetDepth: depth,
          });
        }
      } else if (dir === "right") {
        for (let y = b.y + 6; y <= b.y + b.h - boneThick - 4; y += step) {
          this.bones.push({
            x: b.x + b.w - depth, y, w: depth, h: boneThick,
            vx: 0, vy: 0, life: holdLife, maxLife: holdLife,
            damage, popupSide: "right", targetDepth: depth,
          });
        }
      }
    }

    _spawnSlidingBone(dir, heightPct, speed, damage, idx) {
      const b = this.box;
      const fromStart = idx % 2 === 0;
      const thick = 14;

      if (dir === "down" || dir === "up") {
        const depth = b.h * (heightPct / 100);
        const vx = fromStart ? speed : -speed;
        const x = fromStart ? b.x - thick : b.x + b.w;
        const y = dir === "down" ? b.y + b.h - depth : b.y;
        this.bones.push({
          x, y, w: thick, h: depth,
          vx, vy: 0, life: 4.5, maxLife: 4.5,
          damage, clipBox: true,
        });
      } else {
        const depth = b.w * (heightPct / 100);
        const vy = fromStart ? speed : -speed;
        const y = fromStart ? b.y - thick : b.y + b.h;
        const x = dir === "left" ? b.x : b.x + b.w - depth;
        this.bones.push({
          x, y, w: depth, h: thick,
          vx: 0, vy, life: 4.5, maxLife: 4.5,
          damage, clipBox: true,
        });
      }
    }

    _spawnHorizontalBlaster(pat, idx) {
      const tw = this.box.targetW;
      const th = this.box.targetH;
      const bx = (CANVAS_W - tw) * 0.5;
      const by = this.box.centerY - th * 0.5;
      const marginX = 56;
      const scale = pat.beamWidth / 36;

      // Determine Y lane(s)
      let lanes = [];
      const topY = by + th * 0.22;
      const midY = by + th * 0.5;
      const botY = by + th * 0.78;

      if (pat.sideMode === "track") {
        lanes = [Math.max(by + 24, Math.min(by + th - 24, this.soul.y))];
      } else if (pat.laneMode === "wave") {
        const order = [topY, midY, botY, midY];
        lanes = [order[idx % order.length]];
      } else if (pat.laneMode === "top_bottom") {
        lanes = idx % 2 === 0 ? [topY, botY] : [midY];
      } else if (pat.laneMode === "mid") {
        lanes = [midY];
      } else {
        lanes = [by + 26 + Math.random() * (th - 52)];
      }

      const fireFromSide = (side, laneY) => {
        const isLeft = side === "left";
        const targetX = isLeft ? bx - marginX : bx + tw + marginX;
        const startX = isLeft ? -70 : CANVAS_W + 70;
        const fireAngle = isLeft ? 0 : Math.PI;
        this._createBlaster({
          startX,
          startY: laneY,
          targetX,
          targetY: laneY,
          fireAngle,
          scale,
          beamWidth: pat.beamWidth,
          chargeTime: pat.chargeTime,
          beamDuration: pat.beamDuration,
          skin: pat.skin,
        });
      };

      if (pat.sideMode === "both") {
        lanes.forEach((ly, li) => {
          fireFromSide(li % 2 === 0 ? "left" : "right", ly);
        });
        if (lanes.length === 1) {
          // Alternate other lane on opposite side so there's always room to dodge!
          const otherY = lanes[0] > midY ? topY : botY;
          fireFromSide("right", otherY);
        }
      } else {
        let side = pat.sideMode;
        if (side === "alternate" || side === "track") {
          side = idx % 2 === 0 ? "left" : "right";
        }
        lanes.forEach((ly) => fireFromSide(side, ly));
      }
    }

    _spawnPhase22Blaster(pat, idx) {
      const tw = this.box.targetW;
      const th = this.box.targetH;
      const cx = CANVAS_W * 0.5;
      const cy = this.box.centerY;

      let stepDeg = pat.angleStep;
      if (pat.direction === "ccw") stepDeg = -pat.angleStep;
      else if (pat.direction === "reverse" && idx >= Math.floor(pat.count / 2)) stepDeg = -pat.angleStep;

      const deg = this.stepState.currentAngleDeg;
      this.stepState.currentAngleDeg += stepDeg;

      const rad = (deg * Math.PI) / 180;
      const orbitR = Math.max(tw, th) * 0.5 + 54;
      const spawnR = orbitR + 130;

      const targetX = cx + Math.cos(rad) * orbitR;
      const targetY = cy + Math.sin(rad) * orbitR;
      const startX = cx + Math.cos(rad) * spawnR;
      const startY = cy + Math.sin(rad) * spawnR;

      // Aim straight through center of the battle box
      const fireAngle = Math.atan2(cy - targetY, cx - targetX);
      const skin = pat.skin === "mix" ? (idx % 2 === 0 ? "classic" : "dark") : pat.skin;

      this._createBlaster({
        startX,
        startY,
        targetX,
        targetY,
        fireAngle,
        scale: pat.beamWidth / 38,
        beamWidth: pat.beamWidth,
        chargeTime: pat.chargeTime,
        beamDuration: pat.beamDuration,
        skin,
      });
    }

    _createBlaster(cfg) {
      window.SansAudio.playBlasterCharge();
      this.blasters.push({
        ...cfg,
        x: cfg.startX,
        y: cfg.startY,
        elapsed: 0,
        phase: "charge", // charge -> fire -> fade
        firedSfx: false,
        fadeTime: 0.18,
      });
    }

    _updateSoul(dt) {
      const s = this.soul;
      const b = this.box;

      const left = this.keys.has("ArrowLeft") || this.keys.has("KeyA");
      const right = this.keys.has("ArrowRight") || this.keys.has("KeyD");
      const up = this.keys.has("ArrowUp") || this.keys.has("KeyW");
      const down = this.keys.has("ArrowDown") || this.keys.has("KeyS");
      const space = this.keys.has("Space");
      const slow = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");

      const moveSpeed = slow ? 110 : 215;
      const half = 7; // Soul half visual/box margin

      if (s.mode === "red") {
        let dx = (right ? 1 : 0) - (left ? 1 : 0);
        let dy = (down ? 1 : 0) - (up ? 1 : 0);
        if (dx !== 0 && dy !== 0) {
          dx *= 0.7071;
          dy *= 0.7071;
        }
        s.vx = dx * moveSpeed;
        s.vy = dy * moveSpeed;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        this.prevJumpPressed = false;
      } else {
        // Blue Soul (Undertale authentic gravity + variable jump!)
        const g = s.gravityDir || "down";
        const jumpSpeed = 395;
        const gravAccel = 980;

        let jumpHeld = space;
        let latAxis = 0;

        if (g === "down") {
          jumpHeld = jumpHeld || up;
          latAxis = (right ? 1 : 0) - (left ? 1 : 0);
          s.vx = latAxis * moveSpeed;
          if (jumpHeld && !this.prevJumpPressed && s.grounded) {
            s.vy = -jumpSpeed;
            s.grounded = false;
            window.SansAudio.playJump();
          }
          if (!jumpHeld && s.vy < -75) {
            s.vy *= 0.5;
          }
          s.vy += gravAccel * dt;
        } else if (g === "up") {
          jumpHeld = jumpHeld || down;
          latAxis = (right ? 1 : 0) - (left ? 1 : 0);
          s.vx = latAxis * moveSpeed;
          if (jumpHeld && !this.prevJumpPressed && s.grounded) {
            s.vy = jumpSpeed;
            s.grounded = false;
            window.SansAudio.playJump();
          }
          if (!jumpHeld && s.vy > 75) {
            s.vy *= 0.5;
          }
          s.vy -= gravAccel * dt;
        } else if (g === "left") {
          jumpHeld = jumpHeld || right;
          latAxis = (down ? 1 : 0) - (up ? 1 : 0);
          s.vy = latAxis * moveSpeed;
          if (jumpHeld && !this.prevJumpPressed && s.grounded) {
            s.vx = jumpSpeed;
            s.grounded = false;
            window.SansAudio.playJump();
          }
          if (!jumpHeld && s.vx > 75) {
            s.vx *= 0.5;
          }
          s.vx -= gravAccel * dt;
        } else if (g === "right") {
          jumpHeld = jumpHeld || left;
          latAxis = (down ? 1 : 0) - (up ? 1 : 0);
          s.vy = latAxis * moveSpeed;
          if (jumpHeld && !this.prevJumpPressed && s.grounded) {
            s.vx = -jumpSpeed;
            s.grounded = false;
            window.SansAudio.playJump();
          }
          if (!jumpHeld && s.vx < -75) {
            s.vx *= 0.5;
          }
          s.vx += gravAccel * dt;
        }

        this.prevJumpPressed = jumpHeld;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }

      // Clamp to battle box & update grounded state
      s.grounded = false;
      const minX = b.x + half;
      const maxX = b.x + b.w - half;
      const minY = b.y + half;
      const maxY = b.y + b.h - half;

      if (s.x < minX) {
        s.x = minX;
        if (s.vx < 0) s.vx = 0;
        if (s.mode === "blue" && s.gravityDir === "left") s.grounded = true;
      } else if (s.x > maxX) {
        s.x = maxX;
        if (s.vx > 0) s.vx = 0;
        if (s.mode === "blue" && s.gravityDir === "right") s.grounded = true;
      }

      if (s.y < minY) {
        s.y = minY;
        if (s.vy < 0) s.vy = 0;
        if (s.mode === "blue" && s.gravityDir === "up") s.grounded = true;
      } else if (s.y > maxY) {
        s.y = maxY;
        if (s.vy > 0) s.vy = 0;
        if (s.mode === "blue" && s.gravityDir === "down") s.grounded = true;
      }

      if (s.mode === "blue") {
        const g = s.gravityDir;
        if (g === "down" && s.y >= maxY - 1) s.grounded = true;
        if (g === "up" && s.y <= minY + 1) s.grounded = true;
        if (g === "left" && s.x <= minX + 1) s.grounded = true;
        if (g === "right" && s.x >= maxX - 1) s.grounded = true;
      }
    }

    _updateWarnings(dt) {
      for (let i = this.warnings.length - 1; i >= 0; i--) {
        const w = this.warnings[i];
        w.timer -= dt;
        if (w.timer <= 0) {
          if (w.onExpire) w.onExpire();
          this.warnings.splice(i, 1);
        }
      }
    }

    _updateBones(dt) {
      const b = this.box;
      const hitboxHalf = 5; // Fair Undertale-style soul inner hitbox

      for (let i = this.bones.length - 1; i >= 0; i--) {
        const bone = this.bones[i];
        bone.x += bone.vx * dt;
        bone.y += bone.vy * dt;
        bone.life -= dt;

        // Remove if expired or way outside box
        if (
          bone.life <= 0 ||
          bone.x + bone.w < b.x - 40 ||
          bone.x > b.x + b.w + 40 ||
          bone.y + bone.h < b.y - 40 ||
          bone.y > b.y + b.h + 40
        ) {
          this.bones.splice(i, 1);
          continue;
        }

        // Collision check against soul
        if (
          this.soul.invulnTimer <= 0 &&
          this.soul.x + hitboxHalf > bone.x + 2 &&
          this.soul.x - hitboxHalf < bone.x + bone.w - 2 &&
          this.soul.y + hitboxHalf > bone.y + 2 &&
          this.soul.y - hitboxHalf < bone.y + bone.h - 2
        ) {
          this._applyDamage(bone.damage || 10, 0.16, `-${bone.damage || 10}`, "#ffffff", "bone");
        }
      }
    }

    _updateBlasters(dt) {
      const hitRadius = 5;

      for (let i = this.blasters.length - 1; i >= 0; i--) {
        const bl = this.blasters[i];
        bl.elapsed += dt;

        const fireEnd = bl.chargeTime + bl.beamDuration;
        const totalLife = fireEnd + bl.fadeTime;

        if (bl.elapsed >= totalLife) {
          this.blasters.splice(i, 1);
          continue;
        }

        // Position easing & recoil kickback (matches wasd.mp4!)
        if (bl.elapsed < bl.chargeTime) {
          bl.phase = "charge";
          const t = Math.min(1, bl.elapsed / Math.min(0.2, bl.chargeTime));
          const ease = 1 - Math.pow(1 - t, 3);
          bl.x = bl.startX + (bl.targetX - bl.startX) * ease;
          bl.y = bl.startY + (bl.targetY - bl.startY) * ease;

          // Subtle windup pull-back right before fire
          if (bl.elapsed > bl.chargeTime - 0.12) {
            const p = (bl.elapsed - (bl.chargeTime - 0.12)) / 0.12;
            bl.x -= Math.cos(bl.fireAngle) * p * 5;
            bl.y -= Math.sin(bl.fireAngle) * p * 5;
          }
        } else if (bl.elapsed < fireEnd) {
          bl.phase = "fire";
          if (!bl.firedSfx) {
            bl.firedSfx = true;
            window.SansAudio.playBlasterFire();
            this.shakeTimer = Math.max(this.shakeTimer, 0.12);
            this.shakeMag = Math.max(this.shakeMag, 4.5);
          }
          const fireProgress = (bl.elapsed - bl.chargeTime) / bl.beamDuration;
          // Sharp recoil backward along firing axis, like wasd.mp4
          const recoil = Math.min(1, fireProgress * 4) * 16;
          bl.x = bl.targetX - Math.cos(bl.fireAngle) * recoil;
          bl.y = bl.targetY - Math.sin(bl.fireAngle) * recoil;

          // Beam collision check!
          if (this.soul.invulnTimer <= 0) {
            const mouthDist = 20 * bl.scale;
            const mx = bl.x + Math.cos(bl.fireAngle) * mouthDist;
            const my = bl.y + Math.sin(bl.fireAngle) * mouthDist;
            const dx = this.soul.x - mx;
            const dy = this.soul.y - my;
            const ux = Math.cos(bl.fireAngle);
            const uy = Math.sin(bl.fireAngle);

            const forwardDist = dx * ux + dy * uy;
            const perpDist = Math.abs(-dx * uy + dy * ux);

            const halfBeam = bl.beamWidth * 0.44 + hitRadius;
            if (forwardDist >= -6 && perpDist <= halfBeam) {
              // EXACT RULE: "가스터 블래스터의 데미지는 1대당 20. 1대를 맞으면 0.2초간 무적"
              this._applyDamage(BLASTER_DAMAGE, BLASTER_INVULN, "-20", "#7dd3fc", "blaster");
            }
          }
        } else {
          bl.phase = "fade";
          const fadeP = (bl.elapsed - fireEnd) / bl.fadeTime;
          bl.x = bl.targetX - Math.cos(bl.fireAngle) * (16 + fadeP * 32);
          bl.y = bl.targetY - Math.sin(bl.fireAngle) * (16 + fadeP * 32);
        }
      }
    }

    _applyDamage(amount, invulnDuration, label, color, source) {
      if (this.state !== "playing") return;

      this.hp = Math.max(0, this.hp - amount);
      this.soul.invulnTimer = Math.max(this.soul.invulnTimer, invulnDuration);
      this.soul.hurtFlash = 0.1;

      this.stats.hitsTaken += 1;
      this.stats.damageTaken += amount;
      if (source === "opposite") this.stats.oppositeHits += 1;
      else if (source === "blaster") this.stats.blasterHits += 1;
      else if (source === "bone") this.stats.boneHits += 1;

      window.SansAudio.playHit();
      this.shakeTimer = Math.max(this.shakeTimer, 0.14);
      this.shakeMag = Math.max(this.shakeMag, source === "opposite" ? 10 : 5);

      this.popups.push({
        x: this.soul.x + (Math.random() - 0.5) * 14,
        y: this.soul.y - 16,
        text: label,
        color,
        life: 0.85,
        maxLife: 0.85,
      });

      this._notifyState();

      if (this.hp <= 0) {
        this.state = "gameover";
        this._notifyState();
      }
    }

    _updatePopupsAndParticles(dt) {
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const p = this.popups[i];
        p.y -= 26 * dt;
        p.life -= dt;
        if (p.life <= 0) this.popups.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.save();

      // Clear background pure Undertale black
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Screen shake
      if (this.shakeTimer > 0) {
        const sx = (Math.random() - 0.5) * 2 * this.shakeMag;
        const sy = (Math.random() - 0.5) * 2 * this.shakeMag;
        ctx.translate(sx, sy);
      }

      // Draw Sans above the battle box
      window.SansSprites.drawSans(ctx, {
        x: CANVAS_W / 2,
        y: Math.min(185, this.box.y - 18),
        time: this.time,
        armRaise: this.sans.armRaise,
        armDir: this.sans.armDir,
        eyeFlash: this.sans.eyeFlash,
        serious: this.sans.serious,
      });

      // Battle Box background
      const b = this.box;
      ctx.fillStyle = "#000000";
      ctx.fillRect(b.x, b.y, b.w, b.h);

      // Clip interior attacks (bones & warnings) to inside battle box
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();

      this._renderWarnings(ctx);
      this._renderBones(ctx);

      ctx.restore();

      // Battle Box white 4px border (flashes red/cyan on gravity slam!)
      ctx.strokeStyle = this.boxFlashTimer > 0 ? this.boxFlashColor : "#ffffff";
      ctx.lineWidth = 4;
      ctx.strokeRect(b.x, b.y, b.w, b.h);

      // Draw Gaster Blaster Lasers & Blasters (can extend outside box, just like wasd.mp4!)
      this._renderBlasters(ctx);

      // Draw Soul (Heart)
      window.SansSprites.drawHeart(
        ctx,
        this.soul.x,
        this.soul.y,
        this.soul.mode,
        this.soul.invulnTimer,
        this.soul.hurtFlash
      );

      // Draw Blue Gravity Direction Badge near heart if active
      if (this.state === "playing" && this.soul.mode === "blue" && this.soul.gravityDir) {
        const arrowMap = { down: "↓", up: "↑", left: "←", right: "→" };
        ctx.fillStyle = "rgba(147, 197, 253, 0.85)";
        ctx.font = "bold 12px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText(arrowMap[this.soul.gravityDir], this.soul.x, this.soul.y - 13);
      }

      // Popups
      for (const p of this.popups) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life / p.maxLife + 0.2);
        ctx.fillStyle = p.color;
        ctx.font = "bold 15px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }

      // Undertale Bottom HUD (HP Bar + Locked FIGHT button)
      this._renderHUD(ctx);

      ctx.restore();
    }

    _renderWarnings(ctx) {
      const b = this.box;
      for (const w of this.warnings) {
        const blink = Math.floor(this.time * 18) % 2 === 0;
        if (w.kind === "gravity_arrow") {
          ctx.save();
          ctx.fillStyle = w.isOpposite ? "rgba(239, 68, 68, 0.22)" : "rgba(56, 189, 248, 0.16)";
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.fillStyle = w.isOpposite ? "#ef4444" : "#38bdf8";
          ctx.font = "bold 28px Consolas, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          const arrows = { down: "⬇ 중력 아래", up: "⬆ 중력 위", left: "⬅ 중력 왼쪽", right: "➡ 중력 오른쪽" };
          const label = w.isOpposite ? `${arrows[w.dir]} (정반대 -50!)` : arrows[w.dir];
          ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2);
          ctx.restore();
        } else if (w.kind === "bone_wall") {
          const depth = ((w.dir === "down" || w.dir === "up") ? b.h : b.w) * (w.heightPct / 100);
          ctx.save();
          ctx.strokeStyle = blink ? "#ef4444" : "#ffffff";
          ctx.fillStyle = "rgba(239, 68, 68, 0.18)";
          ctx.lineWidth = 2;
          let rx = b.x, ry = b.y, rw = b.w, rh = b.h;
          if (w.dir === "down") { ry = b.y + b.h - depth; rh = depth; }
          else if (w.dir === "up") { rh = depth; }
          else if (w.dir === "left") { rw = depth; }
          else if (w.dir === "right") { rx = b.x + b.w - depth; rw = depth; }
          ctx.fillRect(rx + 2, ry + 2, rw - 4, rh - 4);
          ctx.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);
          ctx.restore();
        }
      }
    }

    _renderBones(ctx) {
      for (const bone of this.bones) {
        window.SansSprites.drawBone(ctx, bone.x, bone.y, bone.w, bone.h, "#ffffff");
      }
    }

    _renderBlasters(ctx) {
      for (const bl of this.blasters) {
        const pal = window.SansSprites.PALETTES[bl.skin] || window.SansSprites.PALETTES.classic;
        const mouthDist = 18 * bl.scale;
        const mx = bl.x + Math.cos(bl.fireAngle) * mouthDist;
        const my = bl.y + Math.sin(bl.fireAngle) * mouthDist;
        const beamLen = 950;

        let mouthOpen = 0;
        let chargeGlow = 0;
        let alpha = 1;

        if (bl.phase === "charge") {
          const p = bl.elapsed / bl.chargeTime;
          chargeGlow = Math.min(1, p * 1.15);
          // Mouth starts opening cleanly in last 40% of charge (just like wasd.mp4!)
          if (p > 0.55) {
            mouthOpen = Math.min(1, (p - 0.55) / 0.45) * 0.75;
          }

          // Thin telegraph aim line across screen (like wasd.mp4 frame 00:01-00:03)
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(bl.fireAngle);
          ctx.strokeStyle = bl.skin === "dark" ? `rgba(248, 113, 113, ${0.25 + p * 0.45})` : `rgba(255, 255, 255, ${0.22 + p * 0.5})`;
          ctx.lineWidth = p > 0.8 ? 2.5 : 1.2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(beamLen, 0);
          ctx.stroke();
          ctx.restore();
        } else if (bl.phase === "fire") {
          mouthOpen = 1.0;
          chargeGlow = 1.0;

          const fireElapsed = bl.elapsed - bl.chargeTime;
          const ramp = Math.min(1, fireElapsed / 0.045);
          const pulse = 1 + Math.sin(this.time * 55) * 0.07;
          const w = bl.beamWidth * ramp * pulse;

          this._renderLaserBeam(ctx, mx, my, bl.fireAngle, beamLen, w, pal, 1);
        } else {
          // Fade out (like wasd.mp4 frame 00:07)
          const fireEnd = bl.chargeTime + bl.beamDuration;
          const fadeP = Math.min(1, (bl.elapsed - fireEnd) / bl.fadeTime);
          mouthOpen = Math.max(0, 1 - fadeP * 1.2);
          alpha = Math.max(0, 1 - fadeP);
          const w = bl.beamWidth * Math.max(0.06, 1 - fadeP);

          this._renderLaserBeam(ctx, mx, my, bl.fireAngle, beamLen, w, pal, alpha);
        }

        // Draw Gaster Blaster Skull ON TOP of the beam origin so beam erupts right out of the open mouth!
        window.SansSprites.drawGasterBlaster(ctx, {
          x: bl.x,
          y: bl.y,
          fireAngle: bl.fireAngle,
          scale: bl.scale,
          mouthOpen,
          chargeGlow,
          skin: bl.skin,
          alpha,
        });
      }
    }

    _renderLaserBeam(ctx, mx, my, angle, len, width, pal, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(mx, my);
      ctx.rotate(angle);

      // Soft outer glow
      ctx.fillStyle = pal.beamGlow;
      ctx.globalAlpha = alpha * 0.42;
      ctx.fillRect(0, -width * 0.65, len, width * 1.3);

      // Pure white intense laser core (just like wasd.mp4)
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pal.beamCore;
      ctx.fillRect(0, -width * 0.44, len, width * 0.88);

      // Muzzle flare inside open mouth
      ctx.beginPath();
      ctx.arc(4, 0, width * 0.56, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _renderHUD(ctx) {
      const hudY = 448;
      ctx.save();

      // Player Name + LV 19 + HP Bar
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 17px Consolas, monospace";
      ctx.textAlign = "left";
      ctx.fillText("PLAYER", 110, hudY);
      ctx.fillText("LV 19", 215, hudY);

      ctx.font = "bold 13px Consolas, monospace";
      ctx.fillText("HP", 300, hudY - 1);

      const barX = 330;
      const barY = hudY - 15;
      const barW = 140;
      const barH = 18;
      const ratio = Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp)));

      ctx.fillStyle = "#dc2626";
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(barX, barY, barW * ratio, barH);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 17px Consolas, monospace";
      ctx.fillText(`${Math.ceil(this.hp)} / ${this.maxHp}`, barX + barW + 14, hudY);

      // 4 Undertale Action Buttons — FIGHT is locked ("공격 불가")!
      const btns = [
        { label: "⚔ FIGHT (불가)", x: 110, color: "#4b5563", locked: true },
        { label: "🔊 ACT", x: 250, color: "#6b7280", locked: true },
        { label: `♥ ITEM (${this.healItemsLeft})`, x: 390, color: this.healItemsLeft > 0 ? "#fb923c" : "#6b7280", locked: this.healItemsLeft <= 0 },
        { label: "✕ MERCY", x: 530, color: "#6b7280", locked: true },
      ];

      for (const btn of btns) {
        ctx.strokeStyle = btn.color;
        ctx.lineWidth = 2;
        ctx.strokeRect(btn.x, 474, 120, 36);
        ctx.fillStyle = btn.color;
        ctx.font = "bold 13px 'Malgun Gothic', Consolas, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(btn.label, btn.x + 60, 497);
      }

      ctx.restore();
    }
  }

  return {
    BattleEngine,
  };
})();
