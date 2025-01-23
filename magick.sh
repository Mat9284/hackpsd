
magick convert \
      dist/g2.png \
      -bordercolor none -border 90x90 \
      -resize 736x1104\! \
      resized.png

magick convert \
      frames/2.png -resize 2000x1600\! \
      canvas.png

magick -size 2000x1600 canvas:none \
    \( resized.png -virtual-pixel transparent \) \
    -compose over -composite  base.png

magick base.png -virtual-pixel transparent \
  -distort Perspective \
      "0,0         715.3297,218.5595 \
       736,0       1447.8213,195.4867 \
       736,1104    1420.6445,1389.0474 \
       0,1104      682.1693,1319.0134" \
  poster-layer.png


magick canvas.png \( poster-layer.png -geometry +0+0 \) -gravity northwest -compose over -composite output.png
# magick -size 2000x1600 xc:none \
#   \( dist/test.png \
#      -virtual-pixel transparent \
#      -distort Affine  "0,0 682.1692,195.4867   \
#      0,1200 682.1692,1389.0474  \
#      840,1200 1447.8212,1389.0474" \
#   \) \
#   -compose over -composite \
#   final.png

#   bottom left 682.169267557207,195.48670864869698,
#   bottom right 1447.8212777619312,195.48670864869698,
#   top right 1447.8212777619312,1389.0474373501684,
#   top left 682.169267557207,1389.0474373501684