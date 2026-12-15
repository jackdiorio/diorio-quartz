/*
 * nca.js -- the signal NCA in plain JavaScript. It does the same maths as
 * SignalNCA in setup.py, one time step at a time, so the model can run in
 * the visitor's browser (no server needed).
 *
 * One time step, as in setup.py:
 *   1. Every message (sender -> receiver) rolls its own die and survives
 *      with probability equal to its sender's signal.
 *   2. Every cell is picked to update with probability update_prob.
 *   3. An updating cell feeds M its own state plus three averages of the
 *      states that reached it (plain, right-weighted, below-weighted, all
 *      without the signal channel). M returns a change that is added to the
 *      state. The signal is changed in logit space so it stays in [0, 1].
 *   4. Only the updating cells take the new state.
 *
 * Usage (in a page, or in node):
 *     const nca = new NCA.SignalNCA(modelJson);
 *     nca.step();                  // one time step
 *     nca.damage(row, col, 3);     // wipe a disc of cells
 *     nca.state                    // Float32Array, cell * channels + channel
 */
(function (root) {
  "use strict";

  // A cell's 8 neighbours as [row offset, column offset], in this order.
  // This order must match NEIGHBOURS in export_web_model.py.
  const NEIGHBOURS = [];
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      if (di !== 0 || dj !== 0) NEIGHBOURS.push([di, dj]);
    }
  }

  const LEAK = 0.1; // slope of the LeakyReLU for negative numbers
  const LOGIT_EPS = 1e-6; // torch.logit(x, eps) clamps x to [eps, 1 - eps]

  // Shortest signed distance on a circle of `size` positions (as wrap() in
  // setup.py). JavaScript's % can be negative, so it is fixed up first.
  function wrap(distance, size) {
    const half = Math.floor(size / 2);
    return (((distance + half) % size) + size) % size - half;
  }

  // For `count` cells at once: output = weight * input + bias, then
  // (optionally) the LeakyReLU. weight[o * inputs + i] is the weight from
  // input i to output o. Cell n's input starts at input[n * inputs] and its
  // output at output[n * outputs].
  //
  // The cells are done four at a time. Every weight is then read from
  // memory once and used four times, which is the main reason this is
  // faster than going cell by cell.
  function applyLayer(layer, input, output, count, leaky) {
    const { inputs, outputs, weight, bias } = layer;
    const activate = x => (leaky && x < 0 ? LEAK * x : x);

    let n = 0;
    for (; n + 4 <= count; n += 4) {
      const a = n * inputs, b = a + inputs, c = b + inputs, d = c + inputs;
      for (let o = 0; o < outputs; o++) {
        let sumA = bias[o], sumB = sumA, sumC = sumA, sumD = sumA;
        const row = o * inputs;
        for (let i = 0; i < inputs; i++) {
          const w = weight[row + i];
          sumA += w * input[a + i];
          sumB += w * input[b + i];
          sumC += w * input[c + i];
          sumD += w * input[d + i];
        }
        const out = n * outputs + o;
        output[out] = activate(sumA);
        output[out + outputs] = activate(sumB);
        output[out + 2 * outputs] = activate(sumC);
        output[out + 3 * outputs] = activate(sumD);
      }
    }
    // The last 0 to 3 cells, one at a time.
    for (; n < count; n++) {
      const a = n * inputs;
      for (let o = 0; o < outputs; o++) {
        let sum = bias[o];
        const row = o * inputs;
        for (let i = 0; i < inputs; i++) sum += weight[row + i] * input[a + i];
        output[n * outputs + o] = activate(sum);
      }
    }
  }

  class SignalNCA {
    // `model` is the content of web/model.json.
    constructor(model) {
      this.grid = model.grid;
      this.channels = model.channels;
      this.updateProb = model.update_prob;
      this.seedSignal = model.seed_signal;
      this.graded = model.graded; // picture channels: 3 colour, 1 grey
      this.cells = this.grid * this.grid;
      this.target = Float32Array.from(model.target);
      this.layers = model.layers.map(layer => ({
        inputs: layer.inputs,
        outputs: layer.outputs,
        weight: Float32Array.from(layer.weight),
        bias: Float32Array.from(layer.bias),
      }));

      // For every cell, the index of the neighbour it hears from in each of
      // the 8 directions (the grid wraps around, like a torus).
      this.senders = new Int32Array(this.cells * 8);
      for (let row = 0; row < this.grid; row++) {
        for (let col = 0; col < this.grid; col++) {
          const cell = row * this.grid + col;
          NEIGHBOURS.forEach(([di, dj], k) => {
            const r = (row + di + this.grid) % this.grid;
            const c = (col + dj + this.grid) % this.grid;
            this.senders[cell * 8 + k] = r * this.grid + c;
          });
        }
      }

      // The state, and a second array to build the next state in (a cell
      // must read its neighbours' OLD states, so we cannot update in place).
      this.state = new Float32Array(this.cells * this.channels);
      this.scratch = new Float32Array(this.cells * this.channels);

      // Buffers that M works in: one row per updating cell (at most all
      // of them), made once and reused.
      const channels = this.channels;
      this.inputSize = 4 * channels - 3;
      this.input = new Float32Array(this.cells * this.inputSize);
      this.hidden1 = new Float32Array(this.cells * model.hidden);
      this.hidden2 = new Float32Array(this.cells * model.hidden);
      this.delta = new Float32Array(this.cells * channels);
      this.updatingCells = new Int32Array(this.cells);

      this.reset();
    }

    // Back to the seed: the middle cell is all ones, the rest is zero, and
    // every cell has the seed signal.
    reset() {
      const { grid, channels } = this;
      this.state.fill(0);
      const middle = Math.floor(grid / 2) * grid + Math.floor(grid / 2);
      for (let c = 0; c < channels - 1; c++) {
        this.state[middle * channels + c] = 1;
      }
      for (let cell = 0; cell < this.cells; cell++) {
        this.state[cell * channels + channels - 1] = this.seedSignal;
      }
    }

    // Wipe out a disc: every channel (the signal too) of the cells within
    // `radius` cells of (row, col) is set to 0. Distances wrap around.
    damage(row, col, radius) {
      const { grid, channels } = this;
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          const dr = wrap(r - row, grid);
          const dc = wrap(c - col, grid);
          if (dr * dr + dc * dc <= radius * radius) {
            const start = (r * grid + c) * channels;
            this.state.fill(0, start, start + channels);
          }
        }
      }
    }

    // One time step. Returns { used, possible }: the messages delivered to
    // updating cells, and how many there would be with every message alive.
    //
    // `dice` is only for testing: { keep, updating }, with keep[cell * 8 + k]
    // = 1 if the message from neighbour k reaches the cell, and updating[cell]
    // = 1 if the cell updates. Without it the dice are rolled here.
    step(dice) {
      const { channels, cells, state, scratch, senders, layers } = this;
      const last = channels - 1; // index of the signal channel
      const averageSize = channels - 1; // channels without the signal
      const inputSize = this.inputSize;
      let used = 0;
      let possible = 0;
      let updatingCount = 0;

      // Start from the old state: cells that do not update keep it.
      scratch.set(state);

      // ---- Part 1: dice, and the input of M for every updating cell -------
      for (let cell = 0; cell < cells; cell++) {
        // Step 2: does this cell update?
        const updating = dice
          ? dice.updating[cell] === 1
          : Math.random() < this.updateProb;
        if (!updating) continue;

        // This cell's row in the input matrix: own state, then three
        // averages (plain, right, below) over the messages that survived.
        const input = this.input;
        const start = updatingCount * inputSize;
        for (let c = 0; c < channels; c++) input[start + c] = state[cell * channels + c];
        input.fill(0, start + channels, start + inputSize); // the sums start at zero
        let count = 0;

        for (let k = 0; k < 8; k++) {
          const sender = senders[cell * 8 + k];
          // Step 1: the message survives with its sender's signal.
          const survives = dice
            ? dice.keep[cell * 8 + k] === 1
            : Math.random() < state[sender * channels + last];
          if (!survives) continue;
          count++;

          const [below, right] = NEIGHBOURS[k]; // +1 = the sender is below / to the right
          for (let c = 0; c < averageSize; c++) {
            const value = state[sender * channels + c];
            input[start + channels + c] += value;
            input[start + channels + averageSize + c] += value * right;
            input[start + channels + 2 * averageSize + c] += value * below;
          }
        }
        used += count;
        possible += 8;

        // Sums -> averages (a cell that heard nothing gets zeros).
        const divisor = Math.max(count, 1);
        for (let i = start + channels; i < start + inputSize; i++) input[i] /= divisor;

        this.updatingCells[updatingCount] = cell;
        updatingCount++;
      }

      // ---- Part 2: M for all updating cells (two hidden layers with
      // LeakyReLU, then a linear output) -----------------------------------
      applyLayer(layers[0], this.input, this.hidden1, updatingCount, true);
      applyLayer(layers[1], this.hidden1, this.hidden2, updatingCount, true);
      applyLayer(layers[2], this.hidden2, this.delta, updatingCount, false);

      // ---- Part 3: add M's change to the state ------------------------------
      for (let n = 0; n < updatingCount; n++) {
        const cell = this.updatingCells[n];
        // The picture and memory channels simply add the change.
        for (let c = 0; c < last; c++) {
          scratch[cell * channels + c] = state[cell * channels + c] + this.delta[n * channels + c];
        }
        // The signal changes in logit space, then goes back through a sigmoid.
        const old = Math.min(Math.max(state[cell * channels + last], LOGIT_EPS),
                             1 - LOGIT_EPS);
        const logit = Math.log(old / (1 - old)) + this.delta[n * channels + last];
        scratch[cell * channels + last] = 1 / (1 + Math.exp(-logit));
      }

      // Step 4 is done: the scratch array now holds the updated cells and
      // the untouched others. Swap the two arrays.
      this.scratch = state;
      this.state = scratch;
      return { used, possible };
    }

    // Squared error of the picture channels against the target, averaged
    // over cells and channels (picture_loss in setup.py).
    loss() {
      const { channels, graded, cells } = this;
      let sum = 0;
      for (let cell = 0; cell < cells; cell++) {
        for (let c = 0; c < graded; c++) {
          const difference = this.state[cell * channels + c] - this.target[cell * graded + c];
          sum += difference * difference;
        }
      }
      return sum / (cells * graded);
    }

    // Average signal over all cells.
    meanSignal() {
      let sum = 0;
      for (let cell = 0; cell < this.cells; cell++) {
        sum += this.state[cell * this.channels + this.channels - 1];
      }
      return sum / this.cells;
    }
  }

  const exported = { SignalNCA, NEIGHBOURS };
  if (typeof module !== "undefined" && module.exports) module.exports = exported; // node
  else root.NCA = exported; // browser
})(typeof self !== "undefined" ? self : this);
