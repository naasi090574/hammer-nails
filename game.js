"use strict";

const game = document.querySelector(".game");
const hammer = document.querySelector(".hammer");
const hitAudio = document.querySelector("audio");

// Opening centers, widths and front lip coordinates on background.png (1671 × 941).
const holes = [
  [292, 523, 74, 543], [568, 523, 73, 543], [844, 523, 71, 543],
  [1119, 523, 72, 543], [1394, 523, 72, 542],
  [199, 674, 75, 695], [434, 671, 76, 691], [714, 672, 75, 692],
  [991, 671, 76, 692], [1270, 671, 75, 691],
];

const backgroundYScale = 939.9375 / 941;
const rest = { x: 990, y: 256, angle: 35, turn: 0 };
const headWidthRatio = 0.532;
const headTopRatio = 0.028;
const headBottomRatio = 0.221;
const tipStartRatio = 0.796;
const nailAspectRatio = 1509 / 1042;
let busy = false;
let audioContext;
let hitBuffer;

function resize() {
  const scale = Math.min(innerWidth / 1671, innerHeight / 939.9375);
  game.style.setProperty("--scale", scale);
}

resize();
window.addEventListener("resize", resize);

function pose({ x, y, angle, turn }) {
  return `translate(${x}px, ${y}px) rotateY(${turn}deg) rotate(${angle}deg)`;
}

hammer.style.transform = pose(rest);

const audioBytes = location.protocol === "file:" ? null : fetch(hitAudio.src)
  .then((response) => response.ok ? response.arrayBuffer() : null)
  .catch(() => null);

function unlockSound() {
  if (!audioBytes || !window.AudioContext) return;

  try {
    audioContext ??= new AudioContext();
    audioContext.resume().catch(() => {});
    hitBuffer ??= audioBytes.then((bytes) => bytes && audioContext.decodeAudioData(bytes))
      .catch(() => null);
  } catch {
    // The audio element is available if Web Audio cannot initialize.
  }
}

function playHit(buffer) {
  if (buffer && audioContext.state === "running") {
    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContext.destination);
    source.start();
  } else {
    hitAudio.currentTime = 0;
    hitAudio.play().catch(() => {});
  }
}

function slide(element, from, to, start, duration, easing) {
  return new Promise((resolve) => {
    function frame(now) {
      const progress = Math.min(1, (now - start) / duration);
      const mix = easing(Math.max(0, progress));

      if (typeof from === "number") {
        element.style.setProperty("--nail-depth", `${from + (to - from) * mix}px`);
      } else {
        element.style.transform = pose({
          x: from.x + (to.x - from.x) * mix,
          y: from.y + (to.y - from.y) * mix,
          angle: from.angle + (to.angle - from.angle) * mix,
          turn: from.turn + (to.turn - from.turn) * mix,
        });
      }

      if (progress === 1) resolve(now);
      else requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  });
}

const smooth = (t) => t * t * (3 - 2 * t);
const accelerate = (t) => t * t;
const decelerate = (t) => 1 - (1 - t) ** 3;

async function drive(button, x, headY, depth) {
  if (busy || button.disabled) return;
  busy = true;
  game.setAttribute("aria-busy", "true");
  unlockSound();

  let buffer;
  hitBuffer?.then((decoded) => { buffer = decoded; });

  // Turn the handle toward the center when striking the two leftmost openings.
  const turn = x < 400 ? 180 : 0;
  const direction = turn ? -1 : 1;
  const approach = { x: x + 54 * direction, y: headY - 38, angle: 51, turn };
  const raised = { x: x + 65 * direction, y: headY - 65, angle: 42, turn };
  const contact = { x, y: headY, angle: 61, turn };
  const seated = { ...contact, y: headY + depth };
  const lifted = { x: x + 42 * direction, y: headY - 21, angle: 55, turn };

  try {
    let time = await slide(hammer, rest, approach, performance.now(), 360, smooth);
    time = await slide(hammer, approach, raised, time, 150, smooth);
    time = await slide(hammer, raised, contact, time, 145, accelerate);
    playHit(buffer);
    [time] = await Promise.all([
      slide(hammer, contact, seated, time, 150, decelerate),
      slide(button, 0, depth, time, 150, decelerate),
    ]);
    button.disabled = true;
    time = await slide(hammer, seated, lifted, time, 180, decelerate);
    await slide(hammer, lifted, rest, time, 360, smooth);
  } finally {
    busy = false;
    game.removeAttribute("aria-busy");
  }
}

holes.forEach(([x, sourceY, openingWidth, frontY], index) => {
  const y = sourceY * backgroundYScale;
  const width = (openingWidth + 12) / headWidthRatio;
  const hitWidth = openingWidth + 16;
  const height = width * nailAspectRatio;
  const clipHeight = height * tipStartRatio;
  const depth = clipHeight - height * headBottomRatio;
  const top = y + 22 - clipHeight;
  const left = x - hitWidth / 2;
  const headY = top + height * headTopRatio;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "nail";
  button.setAttribute("aria-label", `Забить гвоздик ${index + 1}`);
  button.style.width = `${hitWidth}px`;
  button.style.height = `${clipHeight}px`;
  button.style.left = `${left}px`;
  button.style.top = `${top}px`;

  const nail = new Image();
  nail.className = "nail-shaft";
  nail.src = "./nail-game.png";
  nail.alt = "";
  nail.draggable = false;
  nail.style.width = `${width}px`;
  nail.style.left = `${hitWidth / 2 - width * 0.495}px`;
  const head = nail.cloneNode();
  head.className = "nail-head";

  // Draw only the board below the forward half of the opening's ellipse.
  const rim = document.createElement("span");
  rim.className = "hole-rim";
  rim.style.backgroundPosition = `${-left}px ${-top}px`;
  const sideY = y - top;
  const radiusX = openingWidth / 2;
  const radiusY = (frontY - sourceY) * backgroundYScale;
  const arcLeft = hitWidth / 2 - radiusX;
  const arcRight = hitWidth / 2 + radiusX;
  rim.style.clipPath = `path("M 0 ${sideY} H ${arcLeft} A ${radiusX} ${radiusY} 0 0 0 ${arcRight} ${sideY} H ${hitWidth} V ${clipHeight} H 0 Z")`;

  button.append(nail, rim, head);
  button.addEventListener("click", () => drive(button, x, headY, depth));
  game.append(button);
});
