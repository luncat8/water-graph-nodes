for both node and segment water storage modes. 

- checkbox that enables continuing or spawning new nodes when pressure is high. calculate pressure, if pressure is very high (for example node or segment is full of water and segment above it and no drain, then it spawn new segment and node in direction of gravity. should respect merging rules and must not create small leftovers and must not create very small angles to existing segments from the same node, etc.

- slider to adjust the pressure threshold. Default: 2 full segments (or nodes).
- slider for the minimum angle. Default: 45°. Do not create a new segment if the node already has a segment from it that forms an angle smaller than this value.


add view mode to view pressure

properly create intersections. it should properly intersect same as paint do. and relax node positions to avoid very close to other.
should not spawn after intersection when pressure is no enough and possible to flow other ways.

make test scene for Spawn on high pressure:
line with 10 nodes, bottom 6 are filled with water. line is directed to 170 deg. pressure to spawn is 2. angle threshold = 30. gravity is 180 deg.
 i expect is start new line from bottom node straight down along gravity. i expect it is not spawn from above nodes, because along gravity next direction and existing 170deg direction to existing node form very small angle 10<30. 
 then i expect it continue spawn nodes til reach same node from it start because it is straight 180 deg below it in wrap Y map.


