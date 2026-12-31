
add checkbox to generate and use heightmap. the actual height gravity gradient will be not just flat with map angle but add heightmap to it.
use good looking 2d noise not a block-looking. show heightmap in the background, tiled.
add slider heightmap scale and amplitude.
test scene that show: 
water pressure spawn new nodes not straight to map tilt direction but according actual total height gradient.
heightmap with deep low local minimum cause water does not grow spawn nodes because no gradient from it, but if map angle is big and soise ampliture is low - it is actually form monotone gradient and flow next by heightmap gradient