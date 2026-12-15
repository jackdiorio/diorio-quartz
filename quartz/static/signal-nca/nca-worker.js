/*
 * nca-worker.js -- runs the signal NCA in the background, away from the page.
 *
 * Stepping the model takes a good part of a second every second. On the
 * page's own thread that would freeze the mouse and the drawing, which is
 * what "laggy" feels like. In a worker it can take as long as it likes:
 * if the computer is too slow for the chosen speed, the model simply runs
 * slower and the page stays smooth.
 *
 * The page sends messages:
 *   { type: "damage", row, col, radius }   wipe a disc of cells
 *   { type: "reset" }                      back to the seed
 *   { type: "pause", paused: true/false }
 *   { type: "speed", speed: steps per second }
 * and gets back
 *   { type: "ready", grid }                the model is loaded
 *   { type: "frame", picture, signal, ... } what to draw (see postFrame)
 *   { type: "error" }                      model.json could not be loaded
 */

importScripts("nca.js"); // gives us NCA.SignalNCA

// ---- Settings ------------------------------------------------------------

const START_SPEED = 30;        // time steps per second (the slider changes it)
const TICK_MS = 8;             // how often the worker wakes up to see if a step is due
const MAX_WORK_MS = 25;        // never work longer than this in one wake-up
const FRAME_EVERY_MS = 33;     // send a picture to the page about 30 times a second

// The signal frame runs from dark blue (0) to white (1), like the figures.
const SIGNAL_DARK = [8, 48, 107];
const SIGNAL_LIGHT = [247, 251, 255];

// ---- State ------------------------------------------------------------------

let nca = null;          // the model, once model.json has loaded
let running = true;
let speed = START_SPEED;
let stepCount = 0;
let lastShare = 1;       // share of messages used in the latest step
let owed = 0;            // steps that are due but not yet done (fractions too)
let lastTick = performance.now();
let lastFrame = 0;       // when the last picture was sent
let changed = true;      // did something change that the page has not seen?

// Measure how many steps per second we really manage.
let rateStart = performance.now();
let rateSteps = 0;
let measuredRate = 0;

// ---- Messages from the page ---------------------------------------------------

onmessage = event => {
  const message = event.data;
  if (!nca) return;
  if (message.type === "damage") nca.damage(message.row, message.col, message.radius);
  if (message.type === "reset") { nca.reset(); stepCount = 0; }
  if (message.type === "pause") running = !message.paused;
  if (message.type === "speed") speed = message.speed;
  changed = true; // the page needs a new picture
};

// ---- Load the model -----------------------------------------------------------

fetch("model.json")
  .then(response => response.json())
  .then(model => {
    nca = new NCA.SignalNCA(model);
    postMessage({ type: "ready", grid: nca.grid });
    tick();
  })
  .catch(() => postMessage({ type: "error" }));

// ---- The loop -------------------------------------------------------------------

function tick() {
  const now = performance.now();

  if (running) {
    // Steps that have become due since the last wake-up.
    owed += ((now - lastTick) / 1000) * speed;
    // Do them, but stop after MAX_WORK_MS so that messages from the page
    // (damage!) are never kept waiting for long.
    while (owed >= 1 && performance.now() - now < MAX_WORK_MS) {
      const { used, possible } = nca.step();
      lastShare = used / Math.max(possible, 1);
      stepCount++;
      rateSteps++;
      owed -= 1;
      changed = true;
    }
    // If we cannot keep up, forget the backlog instead of running flat out
    // forever trying to catch up.
    owed = Math.min(owed, 1);
  }
  lastTick = now;

  // Count steps per second over the last second.
  if (now - rateStart >= 1000) {
    measuredRate = (rateSteps * 1000) / (now - rateStart);
    rateStart = now;
    rateSteps = 0;
  }

  // Send a picture to the page if something changed and it is time.
  if (changed && now - lastFrame >= FRAME_EVERY_MS) {
    postFrame();
    lastFrame = now;
    changed = false;
  }

  setTimeout(tick, TICK_MS);
}

// ---- What the page gets -----------------------------------------------------------

// Two RGBA images (one pixel per cell) and a few numbers. The images are
// handed over, not copied, which is cheap.
function postFrame() {
  const { cells, channels, graded, state } = nca;
  const picture = new Uint8ClampedArray(cells * 4);
  const signal = new Uint8ClampedArray(cells * 4);

  for (let cell = 0; cell < cells; cell++) {
    const out = cell * 4;
    const base = cell * channels;

    // Picture: the graded channels (a grey picture has one). Uint8ClampedArray
    // cuts values to 0..255 for us.
    for (let c = 0; c < 3; c++) {
      picture[out + c] = 255 * state[base + (graded === 1 ? 0 : c)];
    }
    picture[out + 3] = 255;

    // Signal: blend from dark to light.
    const s = Math.min(Math.max(state[base + channels - 1], 0), 1);
    for (let c = 0; c < 3; c++) {
      signal[out + c] = SIGNAL_DARK[c] + s * (SIGNAL_LIGHT[c] - SIGNAL_DARK[c]);
    }
    signal[out + 3] = 255;
  }

  postMessage({
    type: "frame",
    picture,
    signal,
    steps: stepCount,
    loss: nca.loss(),
    meanSignal: nca.meanSignal(),
    share: lastShare,
    rate: measuredRate,
  }, [picture.buffer, signal.buffer]);
}
