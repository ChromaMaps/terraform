// Lazy-loaded Polyfork flat-shaded GLB landmarks (Waves 1–4 — 161 global icons).
// Dual-look shading: architectural white plaster in Model look, subtly desaturated
// vertex colors in Realistic look so models match Terraform's palette.

export const POLYFORK_CDN = 'https://polyfork.dev/cdn/';

export const POLYFORK_LANDMARKS = [
  // London (7)
  { key: 'buckingham_palace',       name: 'Buckingham Palace',           city: 'London',        lat: 51.50136,  lon: -0.14189,  slug: 'buckingham-palace-london-970535',           rot: -28, scale: 1,    radius: 73,  height: 32 },
  { key: 'national_gallery',        name: 'National Gallery',            city: 'London',        lat: 51.50893,  lon: -0.12830,  slug: 'national-gallery-trafalgar-square-f426cb',  rot: 14,  scale: 1,    radius: 66,  height: 32 },
  { key: 'nelsons_column',          name: "Nelson's Column",             city: 'London',        lat: 51.50774,  lon: -0.12797,  slug: 'nelson-s-column-trafalgar-785d8e',          rot: 14,  scale: 1,    radius: 15,  height: 52 },
  { key: 'royal_albert_hall',       name: 'Royal Albert Hall',           city: 'London',        lat: 51.50094,  lon: -0.17744,  slug: 'royal-albert-hall-london-bdbd47',           rot: 0,   scale: 1,    radius: 49,  height: 41 },
  { key: 'battersea_power_station', name: 'Battersea Power Station',     city: 'London',        lat: 51.48165,  lon: -0.14456,  slug: 'battersea-power-station-london-93775f',     rot: -18, scale: 1,    radius: 85,  height: 103 },
  { key: 'o2_dome',                 name: 'The O2 Millennium Dome',      city: 'London',        lat: 51.50303,  lon: 0.00315,   slug: 'the-o2-millennium-dome-ee6608',             rot: 0,   scale: 1.5,  radius: 165, height: 100 },
  { key: 'natural_history_london',  name: 'Natural History Museum',      city: 'London',        lat: 51.49672,  lon: -0.17637,  slug: 'natural-history-museum-london-a0769d',      rot: 0,   scale: 1,    radius: 95,  height: 58 },
  { key: 'st_pancras_station',      name: 'St Pancras Station',          city: 'London',        lat: 51.53192,  lon: -0.12635,  slug: 'st-pancras-station-london-594613',          rot: -14, scale: 1,    radius: 115, height: 82 },
  { key: 'bt_tower_london',         name: 'BT Tower',                    city: 'London',        lat: 51.52150,  lon: -0.13890,  slug: 'bt-tower-london-83d00b',                    rot: 0,   scale: 1,    radius: 26,  height: 189 },
  { key: 'lloyds_building',         name: "Lloyd's Building",            city: 'London',        lat: 51.51305,  lon: -0.08239,  slug: 'lloyd-s-building-london-02b7da',            rot: 10,  scale: 1,    radius: 40,  height: 88 },
  { key: 'piccadilly_screens',      name: 'Piccadilly Circus Screens',   city: 'London',        lat: 51.51015,  lon: -0.13426,  slug: 'piccadilly-circus-corner-with-07ac22',      rot: 12,  scale: 1,    radius: 22,  height: 26 },
  { key: 'shaftesbury_eros',        name: 'Shaftesbury Memorial (Eros)', city: 'London',        lat: 51.50995,  lon: -0.13467,  slug: 'shaftesbury-memorial-fountain-eros-9758f6', rot: 0,   scale: 1,    radius: 8,   height: 11 },

  // Paris (5)
  { key: 'palais_garnier',          name: 'Palais Garnier',              city: 'Paris',         lat: 48.87196,  lon: 2.33160,   slug: 'palais-garnier-paris-opera-b0bb32',         rot: -12, scale: 1,    radius: 68,  height: 56 },
  { key: 'grand_palais',            name: 'Grand Palais',                city: 'Paris',         lat: 48.86616,  lon: 2.31255,   slug: 'grand-palais-paris-fe1d18',                 rot: 16,  scale: 1,    radius: 125, height: 60 },
  { key: 'moulin_rouge',            name: 'Moulin Rouge',                city: 'Paris',         lat: 48.88412,  lon: 2.33225,   slug: 'moulin-rouge-paris-7ed314',                 rot: 15,  scale: 1,    radius: 15,  height: 22 },
  { key: 'pantheon_paris',          name: 'Panthéon',                    city: 'Paris',         lat: 48.84622,  lon: 2.34641,   slug: 'pantheon-paris-fe8c3f',                     rot: 14,  scale: 1,    radius: 64,  height: 83 },
  { key: 'tour_montparnasse',       name: 'Tour Montparnasse',           city: 'Paris',         lat: 48.84214,  lon: 2.32198,   slug: 'tour-montparnasse-paris-84e9a8',            rot: 36,  scale: 1,    radius: 48,  height: 210 },
  { key: 'hotel_de_ville_paris',    name: 'Hôtel de Ville',              city: 'Paris',         lat: 48.85650,  lon: 2.35222,   slug: 'hotel-de-ville-paris-c0208e',               rot: -18, scale: 1,    radius: 75,  height: 51 },
  { key: 'gare_du_nord',            name: 'Gare du Nord',                city: 'Paris',         lat: 48.88095,  lon: 2.35531,   slug: 'gare-du-nord-paris-a4ba16',                 rot: -12, scale: 1,    radius: 82,  height: 41 },
  { key: 'palais_justice_paris',    name: 'Palais de Justice',           city: 'Paris',         lat: 48.85542,  lon: 2.34500,   slug: 'palais-de-justice-and-8c999f',              rot: -16, scale: 1,    radius: 75,  height: 75 },
  { key: 'palais_de_chaillot',      name: 'Palais de Chaillot',          city: 'Paris',         lat: 48.86204,  lon: 2.28833,   slug: 'palais-de-chaillot-trocadero-ed4de5',       rot: -44, scale: 1,    radius: 170, height: 42 },
  { key: 'opera_bastille',          name: 'Opéra Bastille',              city: 'Paris',         lat: 48.85231,  lon: 2.37029,   slug: 'opera-bastille-paris-9f5ede',               rot: 22,  scale: 1,    radius: 78,  height: 48 },

  // Berlin (2)
  { key: 'siegessaule',             name: 'Siegessäule (Victory Column)', city: 'Berlin',       lat: 52.51454,  lon: 13.35011,  slug: 'siegess-ule-berlin-victory-cbc5d4',         rot: 0,   scale: 1,    radius: 24,  height: 67 },
  { key: 'olympiastadion_berlin',   name: 'Olympiastadion Berlin',       city: 'Berlin',        lat: 52.51468,  lon: 13.23949,  slug: 'olympiastadion-berlin-1d1869',              rot: 90,  scale: 1,    radius: 190, height: 36 },
  { key: 'charlottenburg_palace',   name: 'Charlottenburg Palace',       city: 'Berlin',        lat: 52.52093,  lon: 13.29577,  slug: 'charlottenburg-palace-berlin-229b8a',       rot: 0,   scale: 1,    radius: 76,  height: 48 },
  { key: 'humboldt_forum',          name: 'Humboldt Forum',              city: 'Berlin',        lat: 52.51704,  lon: 13.40277,  slug: 'humboldt-forum-berlin-palace-619afd',       rot: 16,  scale: 1,    radius: 76,  height: 70 },
  { key: 'berlin_hauptbahnhof',     name: 'Berlin Hauptbahnhof',         city: 'Berlin',        lat: 52.52508,  lon: 13.36940,  slug: 'berlin-hauptbahnhof-central-station-4230e6', rot: 22, scale: 1,    radius: 105, height: 46 },
  { key: 'berliner_philharmonie',   name: 'Berliner Philharmonie',       city: 'Berlin',        lat: 52.50999,  lon: 13.36976,  slug: 'berliner-philharmonie-concert-hall-2fd989', rot: 12,  scale: 1,    radius: 58,  height: 32 },
  { key: 'kaiser_wilhelm_church',   name: 'Kaiser Wilhelm Memorial Church', city: 'Berlin',     lat: 52.50484,  lon: 13.33503,  slug: 'kaiser-wilhelm-memorial-church-e90dbd',     rot: 12,  scale: 1,    radius: 48,  height: 71 },
  { key: 'checkpoint_charlie',      name: 'Checkpoint Charlie',          city: 'Berlin',        lat: 52.50744,  lon: 13.39039,  slug: 'checkpoint-charlie-guardhouse-berlin-03ee45', rot: 14, scale: 1,   radius: 10,  height: 11 },
  { key: 'altes_museum',            name: 'Altes Museum',                city: 'Berlin',        lat: 52.51946,  lon: 13.39876,  slug: 'altes-museum-berlin-museum-ee64d1',         rot: 16,  scale: 1,    radius: 48,  height: 43 },
  { key: 'bode_museum',             name: 'Bode Museum',                 city: 'Berlin',        lat: 52.52194,  lon: 13.39444,  slug: 'bode-museum-berlin-museum-0f0dcf',          rot: -32, scale: 1,    radius: 60,  height: 45 },
  { key: 'rotes_rathaus',           name: 'Rotes Rathaus',               city: 'Berlin',        lat: 52.51861,  lon: 13.40833,  slug: 'rotes-rathaus-berlin-city-e6e6ee',          rot: -36, scale: 1,    radius: 60,  height: 94 },
  { key: 'konzerthaus_berlin',      name: 'Konzerthaus Gendarmenmarkt',  city: 'Berlin',        lat: 52.51361,  lon: 13.39222,  slug: 'konzerthaus-berlin-gendarmenmarkt-e63daf',  rot: 14,  scale: 1,    radius: 44,  height: 41 },
  { key: 'federal_chancellery',     name: 'Federal Chancellery',         city: 'Berlin',        lat: 52.52028,  lon: 13.36917,  slug: 'federal-chancellery-berlin-151a7d',         rot: 4,   scale: 1,    radius: 90,  height: 40 },
  { key: 'new_synagogue_berlin',    name: 'New Synagogue',               city: 'Berlin',        lat: 52.52472,  lon: 13.39444,  slug: 'new-synagogue-oranienburger-strasse-4d07d4', rot: -26, scale: 1,   radius: 24,  height: 50 },
  { key: 'house_world_cultures',    name: 'House of World Cultures',     city: 'Berlin',        lat: 52.51889,  lon: 13.36500,  slug: 'house-of-world-cultures-2c6f79',            rot: 10,  scale: 1,    radius: 75,  height: 24 },
  { key: 'tempelhof_terminal',      name: 'Tempelhof Airport Terminal',  city: 'Berlin',        lat: 52.48417,  lon: 13.38944,  slug: 'tempelhof-airport-terminal-berlin-497351',  rot: 18,  scale: 1,    radius: 115, height: 31 },
  { key: 'teufelsberg',             name: 'Teufelsberg Listening Station', city: 'Berlin',      lat: 52.49708,  lon: 13.24124,  slug: 'teufelsberg-listening-station-berlin-204e3f', rot: 0, scale: 1,    radius: 38,  height: 47 },
  { key: 'oberbaum_towers',         name: 'Oberbaum Bridge',             city: 'Berlin',        lat: 52.50194,  lon: 13.44556,  slug: 'oberbaum-twin-gate-towers-9b3bda',          rot: 42,  scale: 1,    radius: 18,  height: 34 },
  { key: 'funkturm_berlin',         name: 'Funkturm Radio Tower',        city: 'Berlin',        lat: 52.50500,  lon: 13.27806,  slug: 'funkturm-berlin-radio-tower-96c2ac',        rot: 0,   scale: 1,    radius: 18,  height: 147 },
  { key: 'kollhoff_tower',          name: 'Kollhoff Tower',              city: 'Berlin',        lat: 52.50944,  lon: 13.37556,  slug: 'kollhoff-tower-potsdamer-platz-4c575e',     rot: 20,  scale: 1,    radius: 34,  height: 112 },

  // Amsterdam (4)
  { key: 'rijksmuseum',             name: 'Rijksmuseum',                 city: 'Amsterdam',     lat: 52.35999,  lon: 4.88522,   slug: 'rijksmuseum-amsterdam-556d2b',              rot: -34, scale: 1,    radius: 68,  height: 45 },
  { key: 'van_gogh_museum',         name: 'Van Gogh Museum',             city: 'Amsterdam',     lat: 52.35842,  lon: 4.88108,   slug: 'van-gogh-museum-amsterdam-46e32c',          rot: -34, scale: 1,    radius: 37,  height: 19 },
  { key: 'royal_palace_amsterdam',  name: 'Royal Palace of Amsterdam',   city: 'Amsterdam',     lat: 52.37317,  lon: 4.89135,   slug: 'royal-palace-of-amsterdam-ec3b43',          rot: -14, scale: 1,    radius: 44,  height: 55 },
  { key: 'nemo_amsterdam',          name: 'NEMO Science Museum',         city: 'Amsterdam',     lat: 52.37417,  lon: 4.91234,   slug: 'nemo-science-museum-amsterdam-31147f',      rot: 18,  scale: 1,    radius: 65,  height: 32 },
  { key: 'amsterdam_centraal',      name: 'Amsterdam Centraal Station',  city: 'Amsterdam',     lat: 52.37913,  lon: 4.90027,   slug: 'amsterdam-centraal-station-38edd4',         rot: -18, scale: 1,    radius: 100, height: 50 },
  { key: 'eye_filmmuseum',          name: 'EYE Filmmuseum',              city: 'Amsterdam',     lat: 52.38433,  lon: 4.90089,   slug: 'eye-filmmuseum-amsterdam-d2ee01',           rot: -24, scale: 1,    radius: 56,  height: 26 },
  { key: 'stedelijk_museum',        name: 'Stedelijk Museum',            city: 'Amsterdam',     lat: 52.35801,  lon: 4.87975,   slug: 'stedelijk-museum-amsterdam-6a2dc4',         rot: -34, scale: 1,    radius: 50,  height: 47 },
  { key: 'maritime_museum_ams',     name: 'National Maritime Museum',    city: 'Amsterdam',     lat: 52.37163,  lon: 4.91486,   slug: 'national-maritime-museum-het-e57cfd',       rot: 26,  scale: 1,    radius: 40,  height: 34 },
  { key: 'concertgebouw',           name: 'Concertgebouw',               city: 'Amsterdam',     lat: 52.35629,  lon: 4.87907,   slug: 'concertgebouw-amsterdam-7395c8',            rot: -34, scale: 1,    radius: 48,  height: 30 },
  { key: 'stopera_amsterdam',       name: 'Stopera City Hall & Opera',   city: 'Amsterdam',     lat: 52.36746,  lon: 4.90167,   slug: 'stopera-amsterdam-city-hall-e40ca1',        rot: 18,  scale: 1,    radius: 72,  height: 34 },
  { key: 'westerkerk',              name: 'Westerkerk',                  city: 'Amsterdam',     lat: 52.37453,  lon: 4.88356,   slug: 'westerkerk-amsterdam-b06140',               rot: -14, scale: 1,    radius: 34,  height: 85 },
  { key: 'oude_kerk',               name: 'Oude Kerk',                   city: 'Amsterdam',     lat: 52.37433,  lon: 4.89811,   slug: 'oude-kerk-amsterdam-fc0772',                rot: -16, scale: 1,    radius: 44,  height: 67 },
  { key: 'nieuwe_kerk',             name: 'Nieuwe Kerk',                 city: 'Amsterdam',     lat: 52.37383,  lon: 4.89172,   slug: 'nieuwe-kerk-amsterdam-571b76',              rot: -14, scale: 1,    radius: 42,  height: 40 },
  { key: 'basilica_st_nicholas',    name: 'Basilica of Saint Nicholas',  city: 'Amsterdam',     lat: 52.37653,  lon: 4.90042,   slug: 'basilica-of-saint-nicholas-b90e83',         rot: -18, scale: 1,    radius: 34,  height: 58 },
  { key: 'de_gooyer_windmill',      name: 'De Gooyer Windmill',          city: 'Amsterdam',     lat: 52.36667,  lon: 4.92639,   slug: 'de-gooyer-windmill-amsterdam-0fe6db',       rot: 0,   scale: 1,    radius: 14,  height: 27 },
  { key: 'beurs_van_berlage',       name: 'Beurs van Berlage',           city: 'Amsterdam',     lat: 52.37506,  lon: 4.89624,   slug: 'beurs-van-berlage-amsterdam-db9a7a',        rot: -16, scale: 1,    radius: 68,  height: 40 },

  // Moscow (2)
  { key: 'st_basils',               name: "St Basil's Cathedral",        city: 'Moscow',        lat: 55.75252,  lon: 37.62309,  slug: 'st-basil-s-cathedral-e01393',               rot: 36,  scale: 1,    radius: 22,  height: 48 },
  { key: 'spasskaya_tower',         name: 'Spasskaya Tower',             city: 'Moscow',        lat: 55.75255,  lon: 37.62140,  slug: 'spasskaya-tower-moscow-kremlin-e9059c',     rot: 36,  scale: 1,    radius: 14,  height: 71 },
  { key: 'christ_saviour_moscow',   name: 'Cathedral of Christ the Saviour', city: 'Moscow',    lat: 55.74464,  lon: 37.60549,  slug: 'cathedral-of-christ-the-b9bdb5',            rot: 30,  scale: 1.66, radius: 68,  height: 103 },
  { key: 'bolshoi_theatre',         name: 'Bolshoi Theatre',             city: 'Moscow',        lat: 55.76014,  lon: 37.61862,  slug: 'bolshoi-theatre-moscow-38e599',             rot: -12, scale: 1.36, radius: 44,  height: 32 },
  { key: 'moscow_state_univ',       name: 'Moscow State University',     city: 'Moscow',        lat: 55.70289,  lon: 37.53083,  slug: 'moscow-state-university-main-970433',       rot: -44, scale: 2.03, radius: 130, height: 240 },
  { key: 'ostankino_tower',         name: 'Ostankino Tower',             city: 'Moscow',        lat: 55.81972,  lon: 37.61167,  slug: 'ostankino-tower-moscow-d35e67',             rot: 0,   scale: 2.84, radius: 36,  height: 540 },
  { key: 'hotel_ukraina',           name: 'Hotel Ukraina',               city: 'Moscow',        lat: 55.75153,  lon: 37.56544,  slug: 'hotel-ukraina-moscow-ddc160',               rot: -18, scale: 2.24, radius: 68,  height: 206 },
  { key: 'evolution_tower',         name: 'Evolution Tower',             city: 'Moscow',        lat: 55.74845,  lon: 37.54167,  slug: 'evolution-tower-moscow-city-32278a',        rot: 0,   scale: 2.36, radius: 52,  height: 246 },
  { key: 'federation_tower',        name: 'Federation Tower',            city: 'Moscow',        lat: 55.74972,  lon: 37.53722,  slug: 'federation-tower-moscow-city-493229',       rot: 0,   scale: 2.49, radius: 85,  height: 374 },
  { key: 'mercury_city_tower',      name: 'Mercury City Tower',          city: 'Moscow',        lat: 55.75056,  lon: 37.53944,  slug: 'mercury-city-tower-moscow-f65bb0',          rot: 0,   scale: 2.69, radius: 44,  height: 339 },
  { key: 'city_of_capitals',        name: 'City of Capitals Towers',     city: 'Moscow',        lat: 55.74722,  lon: 37.53889,  slug: 'city-of-capitals-towers-384f76',            rot: 0,   scale: 2.70, radius: 82,  height: 302 },

  // New York (3)
  { key: 'rockefeller_center',      name: 'Rockefeller Center',          city: 'New York',      lat: 40.75874,  lon: -73.97867, slug: 'rockefeller-center-new-york-1ccd48',        rot: -29, scale: 2.58, radius: 58,  height: 259 },
  { key: 'grand_central',           name: 'Grand Central Terminal',      city: 'New York',      lat: 40.75273,  lon: -73.97723, slug: 'beaux-arts-rail-terminal-c901c5',           rot: -29, scale: 2.2,  radius: 32,  height: 53 },
  { key: 'un_hq',                   name: 'United Nations Headquarters', city: 'New York',      lat: 40.74888,  lon: -73.96801, slug: 'united-nations-headquarters-new-3e4f3b',    rot: -29, scale: 2.48, radius: 66,  height: 154 },
  { key: 'woolworth_building',      name: 'Woolworth Building',          city: 'New York',      lat: 40.71244,  lon: -74.00831, slug: 'neo-gothic-terracotta-skyscraper-87c4cb',   rot: -29, scale: 2.87, radius: 44,  height: 241 },
  { key: 'san_remo_nyc',            name: 'The San Remo',                city: 'New York',      lat: 40.77792,  lon: -73.97397, slug: 'the-san-remo-central-a7488b',               rot: -29, scale: 1.91, radius: 34,  height: 122 },
  { key: 'bethesda_terrace',        name: 'Bethesda Terrace & Fountain', city: 'New York',      lat: 40.77431,  lon: -73.97086, slug: 'twin-stair-park-fountain-11802b',           rot: -29, scale: 1.56, radius: 22,  height: 10 },
  { key: 'manhattan_bridge',        name: 'Manhattan Bridge',            city: 'New York',      lat: 40.70725,  lon: -73.99072, slug: 'arched-portal-steel-double-7aac1c',         rot: -18, scale: 2.83, radius: 130, height: 102 },
  { key: 'williamsburg_bridge',     name: 'Williamsburg Bridge',         city: 'New York',      lat: 40.71356,  lon: -73.97236, slug: 'lattice-tower-steel-suspension-973645',     rot: 72,  scale: 2.94, radius: 140, height: 102 },
  { key: 'queensboro_bridge',       name: 'Queensboro Bridge',           city: 'New York',      lat: 40.75700,  lon: -73.95461, slug: 'double-span-finialed-steel-dd4c21',         rot: 60,  scale: 3.05, radius: 150, height: 107 },
  { key: 'george_washington_bridge', name: 'George Washington Bridge',   city: 'New York',      lat: 40.85167,  lon: -73.95272, slug: 'bare-steel-lattice-tower-f844a8',           rot: 78,  scale: 4.27, radius: 220, height: 184 },
  { key: 'hell_gate_bridge',        name: 'Hell Gate Bridge',            city: 'New York',      lat: 40.78283,  lon: -73.92197, slug: 'monumental-granite-tower-steel-bf2590',     rot: 48,  scale: 2.79, radius: 105, height: 93 },

  // Los Angeles (5)
  { key: 'hollywood_sign',          name: 'Hollywood Sign',              city: 'Los Angeles',   lat: 34.13412,  lon: -118.32155, slug: 'hillside-white-corrugated-block-c76f24',   rot: 0,   scale: 1,    radius: 48,  height: 15 },
  { key: 'la_city_hall',            name: 'Los Angeles City Hall',       city: 'Los Angeles',   lat: 34.05361,  lon: -118.24278, slug: 'art-deco-stepped-pyramidal-7889a9',        rot: -36, scale: 2.46, radius: 42,  height: 138 },
  { key: 'lax_theme_building',      name: 'LAX Theme Building',          city: 'Los Angeles',   lat: 33.94417,  lon: -118.40250, slug: 'space-age-crossed-parabolic-cad2f9',       rot: 0,   scale: 2.0,  radius: 34,  height: 41 },
  { key: 'sixth_street_viaduct',    name: 'Sixth Street Viaduct',        city: 'Los Angeles',   lat: 34.03917,  lon: -118.22694, slug: 'sculptural-multi-arch-white-641710',       rot: 84,  scale: 1.4,  radius: 48,  height: 30 },
  { key: 'randys_donuts',           name: "Randy's Donuts",              city: 'Los Angeles',   lat: 33.96194,  lon: -118.37056, slug: 'los-angeles-giant-donut-01e55d',           rot: 0,   scale: 1.06, radius: 10,  height: 12 },

  // Tokyo, Kyoto & Osaka (23)
  { key: 'tokyo_station',           name: 'Tokyo Station Marunouchi',    city: 'Tokyo',         lat: 35.68124,  lon: 139.76712, slug: 'red-brick-twin-domed-8e786e',               rot: -76, scale: 2.4,  radius: 46,  height: 43 },
  { key: 'rainbow_bridge_tokyo',    name: 'Rainbow Bridge',              city: 'Tokyo',         lat: 35.63656,  lon: 139.76315, slug: 'white-twin-tower-double-820dee',            rot: 22,  scale: 4.0,  radius: 140, height: 126 },
  { key: 'tokyo_metro_gov',         name: 'Tokyo Metropolitan Gov Bldg', city: 'Tokyo',         lat: 35.68963,  lon: 139.69210, slug: 'split-twin-tower-civic-4b5f6a',             rot: 10,  scale: 2.75, radius: 60,  height: 243 },
  { key: 'national_diet_tokyo',     name: 'National Diet Building',      city: 'Tokyo',         lat: 35.67589,  lon: 139.74485, slug: 'stepped-pyramid-stone-parliament-266fa5',   rot: 12,  scale: 2.5,  radius: 52,  height: 65 },
  { key: 'japan_national_stadium',  name: 'Japan National Stadium',      city: 'Tokyo',         lat: 35.67785,  lon: 139.71454, slug: 'japan-national-stadium-tokyo-446bb7',       rot: 0,   scale: 2.5,  radius: 140, height: 47 },
  { key: 'nippon_budokan',          name: 'Nippon Budokan',              city: 'Tokyo',         lat: 35.69332,  lon: 139.74988, slug: 'nippon-budokan-tokyo-919604',               rot: 0,   scale: 2.0,  radius: 52,  height: 42 },
  { key: 'tokyo_dome',              name: 'Tokyo Dome',                  city: 'Tokyo',         lat: 35.70564,  lon: 139.75189, slug: 'white-air-supported-baseball-f4ec8b',       rot: 0,   scale: 2.8,  radius: 105, height: 56 },
  { key: 'sensoji_main_hall',       name: 'Senso-ji Main Hall',          city: 'Tokyo',         lat: 35.71477,  lon: 139.79665, slug: 'senso-ji-main-hall-5bf256',                 rot: 0,   scale: 1.2,  radius: 30,  height: 29 },
  { key: 'kaminarimon_gate',        name: 'Kaminarimon Gate',            city: 'Tokyo',         lat: 35.71112,  lon: 139.79636, slug: 'vermilion-temple-gate-with-cafc61',         rot: 0,   scale: 1,    radius: 10,  height: 12 },
  { key: 'asahi_beer_hall',         name: 'Asahi Golden Flame Beer Hall', city: 'Tokyo',        lat: 35.71020,  lon: 139.80036, slug: 'golden-flame-beer-hall-e76b04',             rot: -20, scale: 1.9,  radius: 48,  height: 95 },
  { key: 'fuji_tv_odaiba',          name: 'Fuji TV Building',            city: 'Tokyo',         lat: 35.62717,  lon: 139.77454, slug: 'bay-broadcaster-headquarters-with-d926d5',  rot: -40, scale: 3.0,  radius: 95,  height: 123 },
  { key: 'mode_gakuen_cocoon',      name: 'Mode Gakuen Cocoon Tower',    city: 'Tokyo',         lat: 35.69156,  lon: 139.69702, slug: 'woven-lattice-cocoon-tower-d4842f',         rot: 0,   scale: 2.22, radius: 48,  height: 204 },
  { key: 'ntt_docomo_yoyogi',       name: 'NTT Docomo Yoyogi Building',  city: 'Tokyo',         lat: 35.68444,  lon: 139.70333, slug: 'stepped-clock-topped-skyscraper-2be7e8',    rot: 0,   scale: 2.31, radius: 42,  height: 240 },
  { key: 'tokyo_big_sight',         name: 'Tokyo Big Sight',             city: 'Tokyo',         lat: 35.62980,  lon: 139.79425, slug: 'tokyo-big-sight-conference-f9b384',         rot: -45, scale: 1.93, radius: 66,  height: 58 },
  { key: 'kabukiza_theatre',        name: 'Kabukiza Theatre',            city: 'Tokyo',         lat: 35.66939,  lon: 139.76775, slug: 'kabukiza-theatre-ginza-tokyo-ed2e74',       rot: -36, scale: 2.0,  radius: 44,  height: 119 },
  { key: 'wako_clock_tower',        name: 'Wako Clock Tower',            city: 'Tokyo',         lat: 35.67167,  lon: 139.76500, slug: 'curved-corner-limestone-clock-3972ba',      rot: -36, scale: 1.67, radius: 20,  height: 40 },
  { key: 'shibuya_109',             name: 'Shibuya 109',                 city: 'Tokyo',         lat: 35.65948,  lon: 139.69870, slug: 'cylindrical-corner-fashion-tower-31d112',   rot: 15,  scale: 1.79, radius: 20,  height: 50 },
  { key: 'kinkaku_ji',              name: 'Kinkaku-ji',                  city: 'Kyoto',         lat: 35.03937,  lon: 135.72924, slug: 'kinkaku-ji-the-golden-750bae',              rot: 0,   scale: 1,    radius: 14,  height: 13 },
  { key: 'kiyomizu_dera',           name: 'Kiyomizu-dera',               city: 'Kyoto',         lat: 34.99486,  lon: 135.78505, slug: 'kiyomizu-dera-main-hall-9fcab3',            rot: 0,   scale: 1,    radius: 25,  height: 33 },
  { key: 'ginkaku_ji',              name: 'Ginkaku-ji (Silver Pavilion)', city: 'Kyoto',        lat: 35.02702,  lon: 135.79821, slug: 'ginkaku-ji-the-silver-f357c5',              rot: 0,   scale: 1,    radius: 10,  height: 11 },
  { key: 'kyoto_imperial_palace',   name: 'Kyoto Imperial Palace',       city: 'Kyoto',         lat: 35.02541,  lon: 135.76213, slug: 'shishinden-kyoto-imperial-palace-d8d80b',   rot: 0,   scale: 1.2,  radius: 30,  height: 16 },
  { key: 'nijo_castle_ninomaru',    name: 'Nijo Castle Ninomaru Palace', city: 'Kyoto',         lat: 35.01423,  lon: 135.74822, slug: 'ninomaru-palace-nijo-castle-a046c3',        rot: 0,   scale: 1,    radius: 75,  height: 15 },
  { key: 'dotonbori_osaka',         name: 'Dotonbori Neon Canal Building', city: 'Osaka',       lat: 34.66872,  lon: 135.50131, slug: 'dotonbori-neon-canal-building-6712d8',      rot: 0,   scale: 1.2,  radius: 12,  height: 28 },

  // Hong Kong & Shanghai (15)
  { key: 'bank_of_china_hk',        name: 'Bank of China Tower',         city: 'Hong Kong',     lat: 22.27929,  lon: 114.16147, slug: 'bank-of-china-tower-b581e9',                rot: -15, scale: 1,    radius: 43,  height: 367 },
  { key: 'central_plaza_hk',        name: 'Central Plaza',               city: 'Hong Kong',     lat: 22.28000,  lon: 114.17361, slug: 'central-plaza-wan-chai-d231ae',             rot: 0,   scale: 1,    radius: 40,  height: 374 },
  { key: 'jardine_house_hk',        name: 'Jardine House',               city: 'Hong Kong',     lat: 22.28306,  lon: 114.15889, slug: 'jardine-house-hong-kong-045171',            rot: 18,  scale: 1,    radius: 34,  height: 178 },
  { key: 'peak_tower_hk',           name: 'The Peak Tower',              city: 'Hong Kong',     lat: 22.27111,  lon: 114.15000, slug: 'the-peak-tower-hong-e19c7f',                rot: -20, scale: 1,    radius: 38,  height: 45 },
  { key: 'tin_hau_temple_hk',       name: 'Tin Hau Temple',              city: 'Hong Kong',     lat: 22.28278,  lon: 114.19250, slug: 'tin-hau-temple-by-77841a',                  rot: 0,   scale: 1,    radius: 12,  height: 9 },
  { key: 'oriental_pearl',          name: 'Oriental Pearl Tower',        city: 'Shanghai',      lat: 31.23969,  lon: 121.49976, slug: 'tripod-three-sphere-broadcast-d1193b',      rot: 0,   scale: 3.95, radius: 55,  height: 468 },
  { key: 'shanghai_tower',          name: 'Shanghai Tower',              city: 'Shanghai',      lat: 31.23349,  lon: 121.50563, slug: 'spiralling-twisting-glass-megatall-0c79f7', rot: 0,   scale: 4.56, radius: 64,  height: 632 },
  { key: 'jin_mao_tower',           name: 'Jin Mao Tower',               city: 'Shanghai',      lat: 31.23526,  lon: 121.50576, slug: 'jin-mao-tower-shanghai-e74837',             rot: 0,   scale: 3.56, radius: 46,  height: 421 },
  { key: 'shanghai_wfc',            name: 'Shanghai World Financial Ctr', city: 'Shanghai',     lat: 31.23472,  lon: 121.50775, slug: 'trapezoidal-sky-portal-glass-c4978e',       rot: 15,  scale: 4.05, radius: 52,  height: 492 },
  { key: 'lupu_bridge',             name: 'Lupu Bridge',                 city: 'Shanghai',      lat: 31.19028,  lon: 121.47639, slug: 'monumental-steel-through-arch-360b03',      rot: -28, scale: 3.5,  radius: 110, height: 100 },
  { key: 'china_art_museum',        name: 'China Art Museum',            city: 'Shanghai',      lat: 31.18528,  lon: 121.49417, slug: 'china-art-museum-shanghai-4bdc95',          rot: 0,   scale: 3.0,  radius: 64,  height: 63 },
  { key: 'shanghai_grand_theatre',  name: 'Shanghai Grand Theatre',      city: 'Shanghai',      lat: 31.23194,  lon: 121.46944, slug: 'shanghai-grand-theatre-3bea5c',             rot: 0,   scale: 3.0,  radius: 52,  height: 32 },
  { key: 'custom_house_bund',       name: 'Custom House, The Bund',      city: 'Shanghai',      lat: 31.23611,  lon: 121.49028, slug: 'beaux-arts-granite-clock-8bd713',           rot: 72,  scale: 1.86, radius: 42,  height: 79 },
  { key: 'jingan_temple',           name: "Jing'an Temple",              city: 'Shanghai',      lat: 31.22361,  lon: 121.44556, slug: 'jing-an-temple-shanghai-359b57',            rot: 0,   scale: 1.2,  radius: 30,  height: 36 },
  { key: 'huxinting_teahouse',      name: 'Huxinting Teahouse',          city: 'Shanghai',      lat: 31.22722,  lon: 121.49222, slug: 'huxinting-teahouse-yu-garden-25ec08',       rot: 0,   scale: 1,    radius: 10,  height: 13 },

  // Mumbai (3)
  { key: 'gateway_of_india',        name: 'Gateway of India',            city: 'Mumbai',        lat: 18.92198,  lon: 72.83465,  slug: 'yellow-basalt-indo-saracenic-b282d3',       rot: 60,  scale: 1.33, radius: 18,  height: 26 },
  { key: 'cst_mumbai',              name: 'Chhatrapati Shivaji Terminus', city: 'Mumbai',       lat: 18.93982,  lon: 72.83547,  slug: 'victorian-gothic-domed-stone-d73e19',       rot: -18, scale: 2.0,  radius: 48,  height: 69 },
  { key: 'bandra_worli',            name: 'Bandra-Worli Sea Link',       city: 'Mumbai',        lat: 19.03681,  lon: 72.81722,  slug: 'twin-pylon-cable-stayed-63f844',            rot: -16, scale: 1.8,  radius: 110, height: 126 },

  // Cairo & Giza (7)
  { key: 'great_sphinx',            name: 'Great Sphinx of Giza',        city: 'Giza',          lat: 29.97527,  lon: 31.13757,  slug: 'great-sphinx-8eeb79',                       rot: 90,  scale: 2.5,  radius: 26,  height: 20 },
  { key: 'grand_egyptian_museum',   name: 'Grand Egyptian Museum',       city: 'Giza',          lat: 29.99422,  lon: 31.11955,  slug: 'grand-egyptian-museum-giza-b78d5f',         rot: -32, scale: 2.5,  radius: 96,  height: 45 },
  { key: 'cairo_tower',             name: 'Cairo Tower',                 city: 'Cairo',         lat: 30.04592,  lon: 31.22429,  slug: 'cairo-tower-gezira-29ea05',                 rot: 0,   scale: 2.08, radius: 22,  height: 187 },
  { key: 'muhammad_ali_mosque',     name: 'Mosque of Muhammad Ali',      city: 'Cairo',         lat: 30.02870,  lon: 31.25991,  slug: 'mosque-of-muhammad-ali-c21942',             rot: -40, scale: 1.35, radius: 42,  height: 82 },
  { key: 'al_azhar_mosque',         name: 'Al-Azhar Mosque',             city: 'Cairo',         lat: 30.04569,  lon: 31.26269,  slug: 'al-azhar-mosque-cairo-5907e8',              rot: -28, scale: 1.3,  radius: 38,  height: 52 },
  { key: 'sultan_hassan_mosque',    name: 'Sultan Hassan Mosque',        city: 'Cairo',         lat: 30.03208,  lon: 31.25653,  slug: 'mosque-madrasa-of-sultan-ab40c1',           rot: -40, scale: 1.35, radius: 40,  height: 81 },
  { key: 'egyptian_museum_tahrir',  name: 'Egyptian Museum',             city: 'Cairo',         lat: 30.04785,  lon: 31.23365,  slug: 'egyptian-museum-tahrir-square-5cd669',      rot: 0,   scale: 2.0,  radius: 60,  height: 40 },

  // Latin America (28)
  { key: 'palacio_bellas_artes',    name: 'Palacio de Bellas Artes',     city: 'Mexico City',   lat: 19.43520,  lon: -99.14120, slug: 'white-marble-orange-domed-e052c7',          rot: 0,   scale: 2.4,  radius: 40,  height: 53 },
  { key: 'angel_independence',      name: 'Angel of Independence',       city: 'Mexico City',   lat: 19.42702,  lon: -99.16766, slug: 'gilded-winged-victory-column-577635',       rot: 24,  scale: 1.73, radius: 18,  height: 45 },
  { key: 'torre_latinoamericana',   name: 'Torre Latinoamericana',       city: 'Mexico City',   lat: 19.43395,  lon: -99.14056, slug: 'mid-century-curtain-wall-87a37c',           rot: 0,   scale: 2.33, radius: 28,  height: 182 },
  { key: 'templo_mayor',            name: 'Templo Mayor',                city: 'Mexico City',   lat: 19.43500,  lon: -99.13139, slug: 'twin-shrine-plastered-stepped-d80085',      rot: 8,   scale: 2.0,  radius: 28,  height: 32 },
  { key: 'metropolitan_cathedral_mx', name: 'Metropolitan Cathedral',    city: 'Mexico City',   lat: 19.43427,  lon: -99.13310, slug: 'baroque-twin-tower-stone-1f2098',           rot: 8,   scale: 2.3,  radius: 46,  height: 65 },
  { key: 'chapultepec_castle',      name: 'Chapultepec Castle',          city: 'Mexico City',   lat: 19.42044,  lon: -99.18193, slug: 'hilltop-neoclassical-palace-with-e10ca4',   rot: 20,  scale: 2.0,  radius: 40,  height: 36 },
  { key: 'monumento_revolucion',    name: 'Monumento a la Revolución',   city: 'Mexico City',   lat: 19.43620,  lon: -99.15463, slug: 'copper-domed-four-pier-6f5000',             rot: 0,   scale: 2.4,  radius: 34,  height: 67 },
  { key: 'torre_reforma',           name: 'Torre Reforma',               city: 'Mexico City',   lat: 19.42444,  lon: -99.17417, slug: 'triangular-concrete-and-glass-932d0a',      rot: 24,  scale: 2.86, radius: 36,  height: 246 },
  { key: 'christ_redeemer',         name: 'Christ the Redeemer',         city: 'Rio de Janeiro', lat: -22.95192, lon: -43.21049, slug: 'christ-the-redeemer-rio-3f4cec',            rot: 90,  scale: 1,    radius: 20,  height: 38 },
  { key: 'maracana_stadium',        name: 'Maracanã Stadium',            city: 'Rio de Janeiro', lat: -22.91216, lon: -43.23018, slug: 'maracana-stadium-rio-de-f3aae5',            rot: 0,   scale: 2.4,  radius: 135, height: 41 },
  { key: 'museum_of_tomorrow',      name: 'Museum of Tomorrow',          city: 'Rio de Janeiro', lat: -22.89401, lon: -43.17946, slug: 'museum-of-tomorrow-rio-e1604c',             rot: -8,  scale: 2.0,  radius: 75,  height: 32 },
  { key: 'sugarloaf_cable_car',     name: 'Sugarloaf Cable Car',         city: 'Rio de Janeiro', lat: -22.94890, lon: -43.15720, slug: 'sugarloaf-cable-car-rio-231ae6',            rot: 0,   scale: 1.2,  radius: 22,  height: 17 },
  { key: 'rio_cathedral',           name: 'Rio Metropolitan Cathedral',  city: 'Rio de Janeiro', lat: -22.91083, lon: -43.18083, slug: 'metropolitan-cathedral-rio-de-ed7635',      rot: 0,   scale: 1.78, radius: 75,  height: 75 },
  { key: 'octavio_frias_bridge',    name: 'Octávio Frias Bridge',        city: 'São Paulo',     lat: -23.61282, lon: -46.69916, slug: 'x-pylon-twin-deck-504b9d',                  rot: 32,  scale: 1.8,  radius: 75,  height: 138 },
  { key: 'masp_museum',             name: 'MASP Art Museum',             city: 'São Paulo',     lat: -23.56141, lon: -46.65588, slug: 'suspended-brutalist-glass-museum-5c394b',   rot: 42,  scale: 2.18, radius: 42,  height: 36 },
  { key: 'copan_building',          name: 'Copan Building',              city: 'São Paulo',     lat: -23.54656, lon: -46.64444, slug: 'serpentine-s-curved-brise-1b2282',          rot: -18, scale: 1.83, radius: 46,  height: 118 },
  { key: 'casa_rosada',             name: 'Casa Rosada',                 city: 'Buenos Aires',  lat: -34.60806, lon: -58.37028, slug: 'dusty-pink-presidential-triumphal-75bedb',  rot: 0,   scale: 1.6,  radius: 32,  height: 33 },
  { key: 'obelisco_ba',             name: 'Obelisco de Buenos Aires',    city: 'Buenos Aires',  lat: -34.60374, lon: -58.38157, slug: 'white-concrete-modernist-avenue-16080f',    rot: 0,   scale: 1.75, radius: 18,  height: 68 },
  { key: 'puente_mujer',            name: 'Puente de la Mujer',          city: 'Buenos Aires',  lat: -34.60795, lon: -58.36497, slug: 'cantilevered-white-needle-cable-0bd327',    rot: 82,  scale: 1.5,  radius: 26,  height: 34 },
  { key: 'teatro_colon',            name: 'Teatro Colón',                city: 'Buenos Aires',  lat: -34.60107, lon: -58.38307, slug: 'belle-epoque-limestone-grand-a56474',       rot: 0,   scale: 2.4,  radius: 50,  height: 64 },
  { key: 'floralis_generica',       name: 'Floralis Generica',           city: 'Buenos Aires',  lat: -34.58169, lon: -58.39394, slug: 'floralis-generica-buenos-aires-fccb4a',     rot: 0,   scale: 1,    radius: 24,  height: 21 },
  { key: 'la_bombonera',            name: 'La Bombonera Stadium',        city: 'Buenos Aires',  lat: -34.63561, lon: -58.36476, slug: 'la-bombonera-stadium-buenos-facbc4',        rot: -18, scale: 2.0,  radius: 95,  height: 60 },
  { key: 'gran_torre_santiago',     name: 'Gran Torre Santiago',         city: 'Santiago',      lat: -33.41701, lon: -70.60669, slug: 'tapered-faceted-glass-megatall-f4db0a',     rot: 0,   scale: 2.19, radius: 40,  height: 300 },
  { key: 'la_moneda',               name: 'Palacio de La Moneda',        city: 'Santiago',      lat: -33.44291, lon: -70.65387, slug: 'white-neoclassical-two-storey-4ae35b',      rot: 10,  scale: 2.5,  radius: 56,  height: 37 },
  { key: 'torre_entel',             name: 'Torre Entel',                 city: 'Santiago',      lat: -33.44444, lon: -70.65611, slug: 'brutalist-fluted-concrete-telecommunications-b21784', rot: 0, scale: 1.43, radius: 16, height: 127 },
  { key: 'estadio_nacional_chile',  name: 'Estadio Nacional de Chile',   city: 'Santiago',      lat: -33.46444, lon: -70.61056, slug: 'estadio-nacional-de-chile-46f9fc',          rot: 0,   scale: 2.5,  radius: 115, height: 60 },
  { key: 'estacion_central_santiago', name: 'Estación Central',          city: 'Santiago',      lat: -33.45194, lon: -70.67889, slug: 'monumental-arched-cast-iron-7aee74',        rot: 10,  scale: 2.0,  radius: 52,  height: 46 },
  { key: 'mercado_central_santiago', name: 'Mercado Central',            city: 'Santiago',      lat: -33.43333, lon: -70.65083, slug: 'cast-iron-domed-neoclassical-708191',       rot: 10,  scale: 2.0,  radius: 40,  height: 34 },
];

export const POLYFORK_PILOT = POLYFORK_LANDMARKS;

// Fast pure-JS frame filter (no Three.js import needed until a frame actually hits).
export function nearbyPolyfork(frame, entries = POLYFORK_LANDMARKS) {
  if (!frame || !Number.isFinite(frame.lat) || !Number.isFinite(frame.lon)) return [];
  const w = (frame.width || 1500) / 2 + 120;
  const h = (frame.height || 1500) / 2 + 120;
  const dLat = h / 111320;
  const cosLat = Math.max(0.1, Math.cos(frame.lat * Math.PI / 180));
  const dLon = w / (111320 * cosLat);
  return entries.filter(e =>
    Math.abs(e.lat - frame.lat) <= dLat && Math.abs(e.lon - frame.lon) <= dLon
  );
}

// Softly pull saturated vertex colors toward neutral stone/plaster once at load time.
export function desaturateColorArray(arr, itemSize = 3, amount = 0.22, normalized = false) {
  if (!arr || itemSize < 3 || amount <= 0) return arr;
  const maxV = normalized ? (arr instanceof Uint16Array ? 65535 : arr instanceof Uint8Array ? 255 : 1) : 1;
  for (let i = 0; i < arr.length; i += itemSize) {
    const r = arr[i] / maxV, g = arr[i + 1] / maxV, b = arr[i + 2] / maxV;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    arr[i]     = (r + (l - r) * amount) * maxV;
    arr[i + 1] = (g + (l - g) * amount) * maxV;
    arr[i + 2] = (b + (l - b) * amount) * maxV;
  }
  return arr;
}

// Return indices of OSM/lidar buildings overlapping placed Polyfork landmarks so they don't z-fight.
export function overlappingBuildingIndices(B, g, entries, toUTM) {
  const hide = new Set();
  if (!B?.starts || !B.pts || !entries?.length) return hide;
  const cx0 = g.x0 + g.nx * g.cell / 2, cz0 = g.y0 - g.ny * g.cell / 2;
  const sites = entries.map(entry => {
    const [e, n] = toUTM(g.zone, entry.lon, entry.lat);
    return { x: e - cx0, z: cz0 - n, r2: (entry.radius || 30) ** 2 };
  });
  const count = B.base?.length ?? (B.starts.length - 1);
  for (let b = 0; b < count; b++) {
    const s = B.starts[b], e = B.starts[b + 1];
    if (e <= s) continue;
    let bx = 0, bz = 0;
    for (let j = s; j < e; j++) { bx += B.pts[2 * j]; bz += B.pts[2 * j + 1]; }
    bx /= (e - s); bz /= (e - s);
    for (const site of sites) {
      const dx = bx - site.x, dz = bz - site.z;
      if (dx * dx + dz * dz <= site.r2) { hide.add(b); break; }
    }
  }
  return hide;
}

const CACHE_LIMIT = 32;
const templateCache = new Map();
let mats = null;
let loaderPromise = null;

function cacheGet(slug) {
  if (!templateCache.has(slug)) return null;
  const tpl = templateCache.get(slug);
  templateCache.delete(slug);
  templateCache.set(slug, tpl);
  return tpl;
}

function cacheSet(slug, tpl) {
  if (templateCache.has(slug)) templateCache.delete(slug);
  templateCache.set(slug, tpl);
  while (templateCache.size > CACHE_LIMIT) {
    const oldestKey = templateCache.keys().next().value;
    const old = templateCache.get(oldestKey);
    templateCache.delete(oldestKey);
    old?.root?.traverse(o => { if (o.isMesh) o.geometry?.dispose(); });
  }
}

async function getDeps() {
  if (!loaderPromise) {
    loaderPromise = Promise.all([
      import('three'),
      import('three/addons/loaders/GLTFLoader.js'),
    ]).then(([THREE, { GLTFLoader }]) => {
      mats = {
        model: new THREE.MeshStandardMaterial({ color: 0xfbf9f4, roughness: 0.85, metalness: 0, vertexColors: false }),
        real:  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.04, vertexColors: true }),
      };
      return { THREE, loader: new GLTFLoader() };
    });
  }
  return loaderPromise;
}

async function fetchTemplate(slug, signal) {
  const hit = cacheGet(slug);
  if (hit) return hit;
  const { THREE, loader } = await getDeps();
  const res = await fetch(`${POLYFORK_CDN}${slug}.glb`, { signal });
  if (!res.ok) throw new Error(`Polyfork ${slug}: HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const gltf = await loader.parseAsync(buf, '');
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const minY = Number.isFinite(box.min.y) ? box.min.y : 0;
  root.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    const col = obj.geometry.attributes.color;
    if (col) {
      desaturateColorArray(col.array, col.itemSize, 0.22, col.normalized);
      col.needsUpdate = true;
    }
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  const tpl = { root, minY };
  cacheSet(slug, tpl);
  return tpl;
}

export function stylePolyforkGroup(grp, isReal) {
  if (!grp || !mats) return;
  const mat = isReal ? mats.real : mats.model;
  grp.traverse(obj => {
    if (obj.isMesh) obj.material = mat;
  });
}

export function placePolyforkGroup(grp, groundAt, ex) {
  if (!grp) return;
  for (const child of grp.children) {
    const { x, z } = child.userData;
    const y = groundAt(x, z);
    child.position.y = (Number.isFinite(y) ? y : 0) * ex;
  }
}

export async function loadPolyforkGroup(g, entries, groundAt, ex, isReal, { toUTM, signal } = {}) {
  if (!entries?.length) return null;
  const { THREE } = await getDeps();
  const grp = new THREE.Group();
  grp.name = 'polyforkLandmarks';
  const cx0 = g.x0 + g.nx * g.cell / 2, cz0 = g.y0 - g.ny * g.cell / 2;
  const loaded = await Promise.allSettled(entries.map(async entry => {
    const tpl = await fetchTemplate(entry.slug, signal);
    return { entry, tpl };
  }));
  if (signal?.aborted) return null;
  for (const item of loaded) {
    if (item.status !== 'fulfilled') continue;
    const { entry, tpl } = item.value;
    const [e, n] = toUTM(g.zone, entry.lon, entry.lat);
    const x = e - cx0, z = cz0 - n;
    const y = groundAt(x, z);
    if (!Number.isFinite(y)) continue;
    const scale = entry.scale || 1;
    const holder = new THREE.Group();
    const clone = tpl.root.clone(true);
    if (scale !== 1) clone.scale.setScalar(scale);
    clone.position.y -= tpl.minY * scale;
    holder.add(clone);
    holder.position.set(x, y * ex, z);
    holder.rotation.y = (entry.rot || 0) * Math.PI / 180;
    holder.userData = {
      name: entry.name,
      key: entry.key,
      x, z,
      h: entry.height,
      from: 'Polyfork',
      src: 'Polyfork 3D (CC BY 4.0)',
      polyfork: true,
    };
    grp.add(holder);
  }
  if (!grp.children.length) return null;
  stylePolyforkGroup(grp, isReal);
  return grp;
}
