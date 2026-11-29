[out:json][timeout:120];
(
  way["building"](37.5104,127.1133,37.5282,127.1359);
  relation["building"](37.5104,127.1133,37.5282,127.1359);
  way["leisure"~"^(park|garden|pitch)$"](37.5104,127.1133,37.5282,127.1359);
  relation["leisure"~"^(park|garden|pitch)$"](37.5104,127.1133,37.5282,127.1359);
  way["landuse"~"^(grass|forest|meadow|recreation_ground|village_green|flowerbed|reservoir|basin)$"](37.5104,127.1133,37.5282,127.1359);
  relation["landuse"~"^(grass|forest|meadow|recreation_ground|village_green|flowerbed|reservoir|basin)$"](37.5104,127.1133,37.5282,127.1359);
  way["natural"~"^(water|wood|scrub|grassland|heath)$"](37.5104,127.1133,37.5282,127.1359);
  relation["natural"~"^(water|wood|scrub|grassland|heath)$"](37.5104,127.1133,37.5282,127.1359);
  way["amenity"="parking"](37.5104,127.1133,37.5282,127.1359);
  relation["amenity"="parking"](37.5104,127.1133,37.5282,127.1359);
  way["waterway"](37.5104,127.1133,37.5282,127.1359);
  way["highway"](37.5104,127.1133,37.5282,127.1359);
);
out geom;
