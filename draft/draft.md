
## style

minimal html js

## UI

ctr move mouse press to draw graph points - nodes, every L pixels.
- Fixed approximately 30 px spacing, by default
- Adaptive spacing to maintain a smooth, reasonably uniform mesh
near to intersection relax neighbors nodes positions across path to keep average segment length 

shift wheel change node size (and capacity). prevent a node from being shrunk below the capacity required to contain its current water. 

click select node

tooltip show node or segment info

button to add water amount to random node.

#### control circle

click to set direction
Distance from center sets inclination tilt angle.
Less than 10 px means flat (zero gravity).
Maximum distance means 90° (full gravity).



### graph

combine on segments intersection to form smooth mesh, subdivide or merge to avoid too close or far points on intersections.
map wrap xy, show bigger area then single map (like tiled) to easy draw continuation after map border.

## simulate

avoid races, use double buffer or other approach to avoid direction and sequence bias.

simulate water flow by segments, preserve water amount. use direction, tilt angle as gravity vector.
properly distribute current between connected segments.
segments has some resistance so water will not flow fast.
water amount is a property of each node, and flow is a property of each segment.


pressure by dY of nodes and size of node just simple and intuitive set water level same way as nodes positions on map.

Flow resistance should depend on segment length.



Height Derived from map position. for easy to understand i recommend also rotate render so visually map has gravity always bottom to easy see and draw nodes that are higher and lower.
water should think about node that is next (below) wrap border as it is lower but not higher. so this is similar as teleport connect water to opposite map sides.

Test case: visually water flow just from higher to lower position.


The wrapped map is a toroidal simulation.

Capacity is proportional to the node's area. Water level is map Y + water depth inside node

The simulation must not accidentally:
- Create water.
- Remove water.
- Exceed capacity.
- Depend on which segment happens to be processed first.
	

 fixed simulation timestep
 
proposed model is:

    Each node stores water volume and has a capacity.

    Each segment stores flow rate and resistance.

    Gravity is a directional vector controlled by the direction circle.

    Water flows according to the difference in hydraulic potential between connected nodes.


    Segment resistance limits flow speed.

    Flow is calculated simultaneously for all segments, preserving total water volume.

    Water cannot flow into a full node without an opportunity for water to leave it.



## visualize

water amount and flow, speed. think what is better.



## test scenes:

- gravity 180deg (down). vertical line graph of connected nodes, and connect 1st and last by wrap Y. one with water. i expect on the next frame next down node show it have some water and this gradually propagate and cycled.

- gravity 180deg. central node full of water. fan of connected nodes in angles from central to next nodes: down 180deg, 100deg, 90, 80 ().  i expect big pressure down 180deg, small 100deg, no flow to 80. for 90 deg, it slowly equalize water, small pressure because neighbours difference.