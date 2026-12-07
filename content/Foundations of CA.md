**Learning Outcomes:**
- Define a CA
- Describe non-trivial dynamics in ECAs
- Argue for CAs as a model
- Construct a random walk model via python
#### What is a Cellular Automata? (LO 1)
**History:**
- Invented by Stanislaw Ulam and John Von Neumann around the 1950s
- Originally intended to model biological growth, and proposed as a self-replicating system
**Properties:**
- Has a lattice $L = Z\times Z$ *any geometry, 1d-2d-3d dimension*
- Each cell in the lattice has a neighborhood $N$ *Von Neumann, Moore
- Each neighborhood has boundary conditions *fixed, periodic*
- Every cell has a possible state drawn from a state space $S = \{0, 1\}$ *discrete or 'continuous'*
- Every cell must follow the same local update rule $K$ 

#### Elementary Cellular Automata (LO 2)
- 1-dimensional square lattice, binary cell states, two neighbors, usually periodic boundaries.
- Explored extensively by Stephen Wolfram
- Interesting vs. trivial dynamics determined by rules, so rules were studied closely
- There are 256 possible rules, since each rule must specify the state of the index cell and it's two neighbors, plus the resulting state of the index cell ``256 = 2^(2^3)``
- Wolfram's code: each rule is a number in range [0, 255]
- ![[Pasted image 20261207151105.png]]
- Rule 110 is capable of universal computation!
- If we have time: devise a rule to model traffic

#### When to use Cellular Automata? (LO 3)
- Spatial aspect important to model
- Especially useful when there is a well defined *neighbor*
- Many agents/cells/objects which all interact *identically* and *locally*
- Systems which work across many scales to produce emergent global behavior
- *i.e. fluid dynamics, morphogenesis*
- Many systems which can be modeled without a spatial dimension can be turned into a cellular automata, which might provide a deeper understanding of it's rich dynamics.
- *i.e. reaction-diffusion systems, simple computation*

#### Random walk exercise (LO 4)
- Live code demo, I have cheat sheet in google colab [here](https://colab.research.google.com/drive/1k0hFZgT4Pt1SXspxbTO6qWMA4H8HBUcq#scrollTo=wUN2YQ7PGn2k)
- Do each cell in order, hand-wave the display code, build from scratch