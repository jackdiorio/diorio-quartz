In many systems we care about, there is an **inherent cost to communication**. 

Neurons incur a metabolic cost to send signals, and computer systems require energy to send bits over a wire. This often leads to efficient communicative structures which are simultaneously robust to failure.

In this neural cellular automata, I attempt to model how dynamic local sparsity can reduce redundant communication, while still maintaining regenerative capability.

The novel contribution is using the last internal channel of a nodes state to be the *signal channel* which encodes a probability that its state is read by any of its neighbors.

Play with the demo below, and notice than the cells' signals are as quiet as possible, but never silent, and always fluctuating. Drag your mouse over the picture to damage the state (zero out every channel) and watch as the signals 'wake up' and enter a recovery regime until settled.

<iframe
  src="/static/signal-nca/lizard-demo"
  width="100%"
  height="620"
  style="border: 0;"
></iframe>

Apologies for the low-performance, this app was originally written in flask, and ported to javascript for display here.
