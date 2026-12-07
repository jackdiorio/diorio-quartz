### Last week:
- You guys covered random walk and kernel convolution
- Saw a few tools to visualize and assess the model output *Static numpy array, gif of arrays*
- As we begin to construct more and more complex models, there is more and more to validate about it. Here we will explore one of my favorite examples of this
- Lets build upon random walk, and think about **diffusion limited aggregation**:
	- Release random walker, freeze once attached to seed, release new walker
	- Turns out this makes a fractal object, so we need fractal dimension tools to assess if we've correctly constructed the model. Good dimension = we have a good model

### Minkowski-Bouligand (Box Counting) Dimension
- Dimension of object $S$ is how much space $S$ takes up. Fractals have a fractional dimension
- To calculate this dimension for some fractal S, imagine this fractal lying on a grid (cell size $\epsilon$) and count how many grid boxes are required to cover the set $N(\epsilon)$.
- To increase the accuracy of our measurement, we zoom in i.e. make $\epsilon$ smaller. 
- We then get the amount of space its occupying $N(\epsilon)$, let's plot it against $\epsilon$
- Slope is curvy (power law) and negatively sloped.
- *Infinite coastline paradox: yes, coastline is fractal, and that 'infinity' is the top piece $N(\epsilon)$, we have to normalize it over our magnification*

##### QUESTIONS?

- The dimension = the relationship between them = the slope of the line. Here we have a power law!, so lets write it out $N(\epsilon) = \epsilon^{-d}$ *(dont worry about the constant)*
- Now take log of both sides to get dimension down from exponent, then divide to isolate $d$ and multiply both sides by -1
- Remember we are making the grid finer, so limit as $\epsilon \to 0$!
-  Second form convention with $(1/\epsilon)$. This is so that they increase together as $\epsilon$ goes to 0 (called magnification) *b/c shrinking the box is the same as zooming in w.r.t a unit length (i.e.  $\epsilon$ = 1/10 means you would have to multiply by 10 to get back your 'standard box' $\epsilon$ = 1)
- *If the limit does not exist, we take the limit inferior and limit superior to get bounds on the relationship, we call this the lower/upper box dimension, related closely to the Hausdorff dimension
- A box has dimension 2: Start with epsilon = 1 = side of box, then epsilon = 1/2, 1/4, etc.
- Show that the exponent must be -2 to hold true. Can do same with 1D line.

##### QUESTIONS?

- Cantor set example ONLY IF NECESSARY
- So why do we care? Lets go back to an already programmed DLA in the notebook and code up box counting dimension to check if we did it right

### Swap to the notebook:
- Run sufficiently large DLA sim, then show with static visualization
- Live code BCD