for both node and segment water storage modes. 

- checkbox that enables continuing or spawning new nodes when pressure is high. calculate pressure, if pressure is very high (for example node or segment is full of water and segment above it and no drain, then it spawn new segment and node in direction of gravity. should respect merging rules and must not create small leftovers and must not create very small angles to existing segments from the same node, etc.

- slider to adjust the pressure threshold. Default: 2 full segments (or nodes).
- slider for the minimum angle. Default: 45°. Do not create a new segment if the node already has a segment from it that forms an angle smaller than this value.


add view mode to view pressure