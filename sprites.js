// Pixel art sprites & renderers for Sans Pattern Maker
// Faithfully recreates the user's Gaster Blaster pixel art (Classic White & Dark Red variants)
// with hinged opening-jaw animation + Sans sprite + Heart + Bones.

window.SansSprites = (function () {
  // 32 cols x 38 rows Gaster Blaster skull matrix based directly on user's reference image.
  // Legend:
  // '.' = transparent
  // 'O' = outer outline (black on classic, dark-red on dark)
  // 'W' = skull main fill (light-gray/white on classic, charcoal/black on dark)
  // 'B' = dark interior (black eyes/nose/cracks on classic, dark-red on dark)
  // 'L' = left eye pupil/highlight (B on classic, Gold on dark)
  // 'C' = right eye glow ring (Cyan on classic, Gold+Cyan on dark)
  // 'Y' = right eye outer accent (B on classic, Gold on dark)
  // 'K' = inner pupil (B on both)

  const BLASTER_UPPER_ROWS = [
    "...............OO...............",
    "..............OWWO..............",
    "..............OWWO..............",
    "......O......OWWWWO......O......",
    ".....OWO....OWWWWWWO....OWO.....",
    ".....OWWO..OWWWWWWWWO..OWWO.....",
    "......OWWWWWWWWWWWWWWWWWWO......",
    ".....OWWWWWWWWWBBWWWWWWWWWO.....",
    "....OWWWWWWWWWWBBWWWWWWWWWWWO...",
    "...OWWWWWWWWWWWBBWWWWWWWWWWWWO..",
    "...OWWWWWWWWWWWBBWWWWWWWWWWWWO..",
    "..OWWWWWWWWWWWWBBWWWWWWWWWWWWWO.",
    "..OWWWWWBBBBWWWBBWWWBBBBWWWWWO..",
    "..OWWWWBBBBBBWWBBWWBBBBBBWWWWO..",
    "..OWWWWBBBBBBWWBBWWBBCCBBWWWWO..",
    "..OWWWWBBBBBBWWBBWWBCKKCBWWWWO..",
    "..OWWWWBBBBBBWWBBWWBCKKCBWWWWO..",
    "..OWWWWWBBBBWWWBBWWBBCCBBWWWWO..",
    "...OWWWWWWWWWWWBBWWWWWWWWWWWWO..",
    "...OWWWWWWWWWWWBBWWWWWWWWWWWWO..",
    "..OOWWWWWWWWWWBBBBWWWWWWWWWWWO..",
    ".OWWWWWWWWWWWWBBBBWWWWWWWWWWWWO.",
    "..OWWWWWWWBBBBBBBBBBBBWWWWWWWO..",
    "...OWWWWBWWWWBBBBBBWWWWBWWWWO...",
    "...OWWWBBWWWWWWWWWWWWWWBBWWWO...",
    "....OWWBBWWWBWWBBWWBWWWBBWWO....",
    "....OWWBBWWBWWBBBBWWBWWBBWWO....",
  ];

  // Lower jaw split into left mandible, center chin/teeth, and right mandible
  // Rows 27..36 (10 rows, 32 cols)
  const BLASTER_JAW_ROWS = [
    ".....OWBBWWBWWBBBBWWBWWBBWO.....",
    ".....OWWBWWBWWWWWWWWBWWBWWO.....",
    "......OWWWBBWWWWWWWWBBWWWO......",
    "......OWWWBBWWBBBBWWBBWWWO......",
    ".......OWWWWWWWWWWWWWWWWO.......",
    "........OWWWWWWWWWWWWWWO........",
    ".........OWWWWWWWWWWWWO.........",
    "..........OWWWWWWWWWWO..........",
    "...........OWWWWWWWWO...........",
    "............OOOOOOOO............",
  ];

  const PALETTES = {
    classic: {
      O: "#000000",
      W: "#ededed",
      B: "#050508",
      L: "#050508",
      C: "#24a9f0",
      Y: "#050508",
      K: "#050508",
      beamCore: "#ffffff",
      beamGlow: "#5cd6ff",
      mouthGlow: "#7ce0ff",
    },
    dark: {
      O: "#8c1818",
      W: "#151318",
      B: "#7d1414",
      L: "#facc15",
      C: "#38bdf8",
      Y: "#facc15",
      K: "#1e90ff",
      beamCore: "#ffffff",
      beamGlow: "#ef4444",
      mouthGlow: "#f97316",
    },
  };

  // Pre-build offscreen canvases for ultra-fast crisp pixel rendering
  function createGridCanvas(rows, palette, pxSize, colFilter) {
    const h = rows.length;
    const w = rows[0].length;
    const c = document.createElement("canvas");
    c.width = w * pxSize;
    c.height = h * pxSize;
    const ctx = c.getContext("2d");
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        if (colFilter && !colFilter(x, y)) continue;
        const ch = row[x];
        if (ch === ".") continue;
        // Special Dark Red variant: make outer ring of right eye gold+cyan like user's image
        let color = palette[ch];
        if (palette === PALETTES.dark && ch === "C") {
          color = (y === 14 || y === 17) ? "#facc15" : "#38bdf8";
        }
        ctx.fillStyle = color;
        ctx.fillRect(x * pxSize, y * pxSize, pxSize, pxSize);
      }
    }
    return c;
  }

  const PX = 2;
  const CACHE = {};
  for (const skin of ["classic", "dark"]) {
    const pal = PALETTES[skin];
    CACHE[skin] = {
      upper: createGridCanvas(BLASTER_UPPER_ROWS, pal, PX),
      jawLeft: createGridCanvas(BLASTER_JAW_ROWS, pal, PX, (x) => x < 16),
      jawRight: createGridCanvas(BLASTER_JAW_ROWS, pal, PX, (x) => x >= 16),
      jawFull: createGridCanvas(BLASTER_JAW_ROWS, pal, PX),
    };
  }

  /**
   * Draws a Gaster Blaster at (x, y) aimed at fireAngle (radians, 0 = pointing right).
   * In local sprite space, the mouth points +Y (downward), so we rotate by (fireAngle - Math.PI / 2).
   * When mouthOpen > 0, the lower jaw hinges/splits open wide and a glowing core appears inside!
   */
  function drawGasterBlaster(ctx, opts) {
    const {
      x,
      y,
      fireAngle = 0,
      scale = 1.0,
      mouthOpen = 0, // 0..1
      chargeGlow = 0, // 0..1
      skin = "classic",
      alpha = 1,
    } = opts;

    const sprites = CACHE[skin] || CACHE.classic;
    const pal = PALETTES[skin] || PALETTES.classic;

    const totalW = 32 * PX; // 64
    const upperH = BLASTER_UPPER_ROWS.length * PX; // 54
    const jawH = BLASTER_JAW_ROWS.length * PX; // 20
    const centerY = (upperH + jawH) * 0.5;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(fireAngle - Math.PI / 2);

    // If pointing mostly left/upside-down isn't an issue, keep clean rotation
    ctx.scale(scale, scale);

    // Draw dark + glowing mouth interior when mouth opens
    if (mouthOpen > 0.02) {
      const openDrop = mouthOpen * 13;
      const spreadX = mouthOpen * 10;

      // Dark throat cavity
      ctx.fillStyle = "#040406";
      ctx.beginPath();
      ctx.ellipse(0, upperH - centerY + openDrop * 0.45, 16 + spreadX * 0.6, 8 + openDrop * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glowing energy core inside open mouth
      const glowR = 9 + mouthOpen * 11 + chargeGlow * 5;
      const grad = ctx.createRadialGradient(
        0,
        upperH - centerY + openDrop * 0.55,
        2,
        0,
        upperH - centerY + openDrop * 0.55,
        glowR * 1.4
      );
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.45, pal.mouthGlow);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, upperH - centerY + openDrop * 0.55, glowR * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Upper Skull (slightly recoils upward when mouth opens)
    const upperShiftY = -mouthOpen * 4;
    ctx.drawImage(sprites.upper, -totalW / 2, -centerY + upperShiftY);

    // Eye flare glow during charge / firing
    if (chargeGlow > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = skin === "dark" ? `rgba(250, 204, 21, ${chargeGlow * 0.75})` : `rgba(36, 169, 240, ${chargeGlow * 0.85})`;
      // Right eye socket center (~x=21.5, y=15.5 in grid)
      const eyeX = (21.5 - 16) * PX;
      const eyeY = 15.5 * PX - centerY + upperShiftY;
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, 6 + chargeGlow * 6, 0, Math.PI * 2);
      ctx.fill();
      if (skin === "dark") {
        // Left eye gold flare too
        const lEyeX = (9.5 - 16) * PX;
        ctx.beginPath();
        ctx.arc(lEyeX, eyeY, 5 + chargeGlow * 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw Lower Jaw: split & hinge outward + drop down so the beam fires cleanly from the open mouth
    if (mouthOpen <= 0.02) {
      ctx.drawImage(sprites.jawFull, -totalW / 2, upperH - centerY);
    } else {
      const jawDropY = mouthOpen * 12;
      const jawSpreadX = mouthOpen * 11;
      const jawAngle = mouthOpen * 0.28;

      // Left mandible hinge
      ctx.save();
      ctx.translate(-jawSpreadX, upperH - centerY + jawDropY);
      ctx.rotate(jawAngle);
      ctx.drawImage(sprites.jawLeft, -totalW / 2, 0);
      ctx.restore();

      // Right mandible hinge
      ctx.save();
      ctx.translate(jawSpreadX, upperH - centerY + jawDropY);
      ctx.rotate(-jawAngle);
      ctx.drawImage(sprites.jawRight, -totalW / 2, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  // Draw Undertale-style Sans sprite above the battle box
  function drawSans(ctx, opts) {
    const {
      x,
      y,
      time = 0,
      armRaise = 0, // 0..1
      armDir = "down", // down, up, left, right
      eyeFlash = 0, // 0..1
      serious = false,
    } = opts;

    const bob = Math.sin(time * 3.4) * 2.2;
    const torsoBob = Math.sin(time * 3.4 - 0.5) * 1.4;

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));

    // Slippers / Legs
    ctx.fillStyle = "#11131a";
    ctx.fillRect(-16, -18, 12, 12);
    ctx.fillRect(4, -18, 12, 12);
    // White stripe on shorts
    ctx.fillStyle = "#e5e7eb";
    ctx.fillRect(-18, -22, 36, 6);
    ctx.fillStyle = "#11131a";
    ctx.fillRect(-16, -22, 32, 4);
    // Pink slippers
    ctx.fillStyle = "#f9a8d4";
    ctx.fillRect(-20, -6, 15, 6);
    ctx.fillRect(5, -6, 15, 6);

    // Blue Hoodie Torso
    ctx.save();
    ctx.translate(0, torsoBob);
    ctx.fillStyle = "#2563eb";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.fillRect(-22, -52, 44, 30);
    ctx.strokeRect(-22, -52, 44, 30);

    // Inner white shirt & ribs
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(-8, -50, 16, 26);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-5, -42, 10, 2);
    ctx.fillRect(-5, -36, 10, 2);
    ctx.fillRect(-5, -30, 10, 2);

    // Fluffy hood collar
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(-20, -54, 40, 6);

    // Left arm (in pocket)
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(-28, -48, 8, 22);
    ctx.strokeRect(-28, -48, 8, 22);

    // Right arm (raises when manipulating gravity!)
    ctx.save();
    ctx.translate(24, -46);
    let armAngle = 0;
    if (armRaise > 0.05) {
      if (armDir === "up") armAngle = -2.2 * armRaise;
      else if (armDir === "down") armAngle = 0.55 * armRaise;
      else if (armDir === "left") armAngle = -1.3 * armRaise;
      else if (armDir === "right") armAngle = -0.8 * armRaise;
    }
    ctx.rotate(armAngle);
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(-3, 0, 9, 22);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(-3, 0, 9, 22);
    // White skeletal hand
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-3, 21, 9, 6);
    ctx.restore();

    ctx.restore(); // end torso

    // Skull Head
    ctx.save();
    ctx.translate(0, bob - 70);
    // Cranium
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(-21, -18, 42, 30, 12);
    ctx.fill();
    // Jaw / cheeks
    ctx.fillRect(-16, 4, 32, 12);
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, 4, 32, 12);

    // Eye sockets
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.ellipse(-9, -4, 5.5, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(9, -4, 5.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pupils
    if (eyeFlash > 0.08) {
      // Glowing Sans eye (alternating cyan / yellow flash!)
      const flashCol = Math.floor(time * 24) % 2 === 0 ? "#38bdf8" : "#facc15";
      ctx.fillStyle = flashCol;
      ctx.beginPath();
      ctx.arc(9, -4, 4.2 + eyeFlash * 1.5, 0, Math.PI * 2);
      ctx.fill();
      // Glow halo
      ctx.fillStyle = "rgba(56, 189, 248, 0.45)";
      ctx.beginPath();
      ctx.arc(9, -4, 10 + eyeFlash * 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (!serious) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-10, -5, 3, 3);
      ctx.fillRect(8, -5, 3, 3);
    }

    // Nose
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.lineTo(-3, 6);
    ctx.lineTo(3, 6);
    ctx.closePath();
    ctx.fill();

    // Signature wide grin
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, 9);
    ctx.quadraticCurveTo(0, 14, 12, 9);
    ctx.stroke();
    // Teeth vertical lines
    for (let tx = -8; tx <= 8; tx += 4) {
      ctx.beginPath();
      ctx.moveTo(tx, 9);
      ctx.lineTo(tx, 13);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }

  // Crisp Undertale Pixel Heart
  const HEART_PIXELS = [
    ".OO...OO.",
    "OOOO.OOOO",
    "OOOOOOOOO",
    "OOOOOOOOO",
    "OOOOOOOOO",
    ".OOOOOOO.",
    "..OOOOO..",
    "...OOO...",
    "....O....",
  ];

  function drawHeart(ctx, x, y, mode, invulnTimer, hurtFlash) {
    // Blink during invincibility (0.2s)
    if (invulnTimer > 0 && Math.floor(invulnTimer * 35) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      drawHeartInner(ctx, x, y, mode, hurtFlash);
      ctx.restore();
      return;
    }
    drawHeartInner(ctx, x, y, mode, hurtFlash);
  }

  function drawHeartInner(ctx, x, y, mode, hurtFlash) {
    const px = 2;
    const w = 9 * px;
    const h = 9 * px;
    let color = mode === "blue" ? "#1d5cff" : "#ff1a1a";
    if (hurtFlash > 0) color = "#ffffff";

    ctx.save();
    ctx.translate(Math.round(x - w / 2), Math.round(y - h / 2));
    ctx.fillStyle = color;
    for (let r = 0; r < HEART_PIXELS.length; r++) {
      for (let c = 0; c < HEART_PIXELS[r].length; c++) {
        if (HEART_PIXELS[r][c] === "O") {
          ctx.fillRect(c * px, r * px, px, px);
        }
      }
    }
    ctx.restore();
  }

  // Draw an Undertale Bone (supports vertical or horizontal orientation)
  function drawBone(ctx, x, y, w, h, color = "#ffffff") {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1.5;

    if (h >= w) {
      // Vertical bone
      const capR = Math.max(3, Math.min(7, w * 0.55));
      const shaftX = x + w * 0.18;
      const shaftW = Math.max(4, w * 0.64);
      ctx.fillRect(shaftX, y + capR * 0.6, shaftW, Math.max(2, h - capR * 1.2));
      // Top & bottom knobs
      ctx.beginPath();
      ctx.arc(x + capR * 0.45, y + capR * 0.8, capR * 0.72, 0, Math.PI * 2);
      ctx.arc(x + w - capR * 0.45, y + capR * 0.8, capR * 0.72, 0, Math.PI * 2);
      ctx.arc(x + capR * 0.45, y + h - capR * 0.8, capR * 0.72, 0, Math.PI * 2);
      ctx.arc(x + w - capR * 0.45, y + h - capR * 0.8, capR * 0.72, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Horizontal bone
      const capR = Math.max(3, Math.min(7, h * 0.55));
      const shaftY = y + h * 0.18;
      const shaftH = Math.max(4, h * 0.64);
      ctx.fillRect(x + capR * 0.6, shaftY, Math.max(2, w - capR * 1.2), shaftH);
      // Left & right knobs
      ctx.beginPath();
      ctx.arc(x + capR * 0.8, y + capR * 0.45, capR * 0.72, 0, Math.PI * 2);
      ctx.arc(x + capR * 0.8, y + h - capR * 0.45, capR * 0.72, 0, Math.PI * 2);
      ctx.arc(x + w - capR * 0.8, y + capR * 0.45, capR * 0.72, 0, Math.PI * 2);
      ctx.arc(x + w - capR * 0.8, y + h - capR * 0.45, capR * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  return {
    drawGasterBlaster,
    drawSans,
    drawHeart,
    drawBone,
    PALETTES,
  };
})();
