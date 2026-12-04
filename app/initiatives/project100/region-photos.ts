import { project100CommunityLandmark, type Project100CommunityBrand } from "@/lib/project100/impact/community-brand"
import { project100OutreachPhotos } from "@/lib/project100/outreach-photos"

export type RegionPhoto = {
  src: string
  caption: string
  credit?: { author: string; source: string; license: string; licenseUrl: string }
}

const photos: Record<string, RegionPhoto> = {
  "Benin": {
    src: "/project100/landmarks/benin.webp", caption: "Ganvié, Lake Nokoué",
    credit: {
      author: "jbdodane", source: "https://commons.wikimedia.org/wiki/File:Ganvi%C3%A9_fishing_village_on_stilts_in_Benin_(10282059623)_(2).jpg",
      license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0",
    },
  },
  "Democratic Republic of the Congo": {
    src: "/project100/landmarks/dr-congo.webp", caption: "Mount Nyiragongo",
    credit: {
      author: "MONUSCO/Neil Wetmore", source: "https://commons.wikimedia.org/wiki/File:An_aerial_view_of_the_towering_volcanic_peak_of_Mt._Nyiragongo.jpg",
      license: "CC BY-SA 2.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    },
  },
  "Ethiopia": {
    src: "/project100/landmarks/ethiopia.webp", caption: "Bwahit Pass, Simien Mountains",
    credit: {
      author: "Florian Fell", source: "https://commons.wikimedia.org/wiki/File:Bwahit,_view_onto_Kidis_Yared_4453m.JPG",
      license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    },
  },
  "Ghana": {
    src: "/project100/landmarks/ghana.webp", caption: "Elmina Castle",
    credit: {
      author: "Damien Halleux Radermecker", source: "https://commons.wikimedia.org/wiki/File:Elmina_Castle_-_Ghana.jpg",
      license: "CC BY-SA 2.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    },
  },
  "Kenya": {
    src: "/project100/landmarks/kenya.webp", caption: "Nairobi skyline",
    credit: {
      author: "Daniel Case", source: "https://commons.wikimedia.org/wiki/File:Nairobi_skyline_from_Gem_Hotel.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Abia": {
    src: "/project100/landmarks/abia.webp", caption: "Abia Tower, Umuahia",
    credit: {
      author: "Segunfodeke", source: "https://commons.wikimedia.org/wiki/File:Abia_state_tower.jpg",
      license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    },
  },
  "Adamawa": {
    src: "/project100/landmarks/adamawa.webp", caption: "Entrance to Yola",
    credit: {
      author: "Nwuanyi", source: "https://commons.wikimedia.org/wiki/File:Yola-main-entrance_(4177052185).jpg",
      license: "CC BY-SA 2.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    },
  },
  "Akwa Ibom": {
    src: "/project100/landmarks/akwa-ibom.webp", caption: "Godswill Akpabio Stadium, Uyo",
    credit: {
      author: "Hadassah Photostorie group", source: "https://commons.wikimedia.org/wiki/File:Godswill_Akpabio_International_Stadium_-_front_view.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Bauchi": {
    src: "/project100/landmarks/bauchi.webp", caption: "Yankari Game Reserve",
    credit: {
      author: "Musaddam Idriss", source: "https://commons.wikimedia.org/wiki/File:Yankari_Entry_Gate.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Benue": {
    src: "/project100/landmarks/benue.webp", caption: "River Benue, Makurdi",
    credit: {
      author: "Bandele Femi (Ashinze)", source: "https://commons.wikimedia.org/wiki/File:River_Benue_(in_Makurdi_With_both_Bridges).jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Borno": {
    src: "/project100/landmarks/borno.webp", caption: "Indimi Mosque, Maiduguri",
    credit: {
      author: "Ifeatu Nnaobi", source: "https://commons.wikimedia.org/wiki/File:Indimi_Mosque_Maiduguri_Borno_State_Nigeria.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Cross River": {
    src: "/project100/landmarks/cross-river.webp", caption: "Obudu mountains",
    credit: {
      author: "Dotun55", source: "https://commons.wikimedia.org/wiki/File:Fair_weather_clouds_on_Obudu_mountains.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Ebonyi": {
    src: "/project100/landmarks/ebonyi.webp", caption: "Abakaliki and Azugwu Hill",
    credit: {
      author: "Liberty22", source: "https://commons.wikimedia.org/wiki/File:Abakaliki_metropolis_with_Azugwu_Hill_in_background_03.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Edo": {
    src: "/project100/landmarks/edo.webp", caption: "National Museum, Benin City",
    credit: {
      author: "DipoTayo", source: "https://commons.wikimedia.org/wiki/File:Nat_Museum,_Benin.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Ekiti": {
    src: "/project100/landmarks/ekiti.webp", caption: "Ikogosi Warm Springs",
    credit: {
      author: "Hadassah Photostorie group", source: "https://commons.wikimedia.org/wiki/File:Ikogosi-Ekiti_warm_spring_06.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Enugu": {
    src: "/project100/landmarks/enugu.webp", caption: "Coal Camp, Enugu",
    credit: {
      author: "OgbuefiPascal", source: "https://commons.wikimedia.org/wiki/File:Climate_and_weather_in_Nigeria_11.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Federal Capital Territory": {
    src: "/project100/landmarks/fct.webp", caption: "National Mosque, Abuja",
    credit: {
      author: "Mark Fischer", source: "https://commons.wikimedia.org/wiki/File:Abuja_National_Mosque.jpg",
      license: "CC BY-SA 2.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0",
    },
  },
  "Gombe": {
    src: "/project100/landmarks/gombe.webp", caption: "Gombe city",
    credit: {
      author: "Gwanki", source: "https://commons.wikimedia.org/wiki/File:Gombe_2.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Imo": {
    src: "/project100/landmarks/imo.webp", caption: "Owerri city centre",
    credit: {
      author: "EMEKA OKECHUKWU", source: "https://commons.wikimedia.org/wiki/File:CITY_SCAPE,_OWERRI.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Jigawa": {
    src: "/project100/landmarks/jigawa.webp", caption: "View over Dutse",
    credit: {
      author: "Gwanki", source: "https://commons.wikimedia.org/wiki/File:Dutse_3.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Kaduna": {
    src: "/project100/landmarks/kaduna.webp", caption: "Kajuru Castle",
    credit: {
      author: "Bela Becker", source: "https://commons.wikimedia.org/wiki/File:Kajuru_Castle.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Kano": {
    src: "/project100/landmarks/kano.webp", caption: "Gidan Makama Museum",
    credit: {
      author: "Jonnoly", source: "https://commons.wikimedia.org/wiki/File:Gidan_makama_museum.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Katsina": {
    src: "/project100/landmarks/katsina.webp", caption: "Gobarau Minaret",
    credit: {
      author: "Derric Evans", source: "https://commons.wikimedia.org/wiki/File:Gobarau_Minaret_Katsina.JPG",
      license: "Public domain", licenseUrl: "https://commons.wikimedia.org/wiki/File:Gobarau_Minaret_Katsina.JPG#Licensing",
    },
  },
  "Kebbi": {
    src: "/project100/landmarks/kebbi.webp", caption: "Argungu Fishing Festival",
    credit: {
      author: "Yemi festus", source: "https://commons.wikimedia.org/wiki/File:Argungu_fishing_and_cultural_festival_23.jpg",
      license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0",
    },
  },
  "Kogi": {
    src: "/project100/landmarks/kogi.webp", caption: "River Niger from Mount Patti",
    credit: {
      author: "The_AyeniPaul", source: "https://commons.wikimedia.org/wiki/File:River_Niger,_Kogi_State,_Nigeria.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Kwara": {
    src: "/project100/landmarks/kwara.webp", caption: "Emir’s palace, Ilorin",
    credit: {
      author: "Eukoha", source: "https://commons.wikimedia.org/wiki/File:Ilorin_palace.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Nasarawa": {
    src: "/project100/landmarks/nasarawa.webp", caption: "Farin Ruwa Falls",
    credit: {
      author: "Talesbyprisca", source: "https://commons.wikimedia.org/wiki/File:Farin_Ruwa_Falls.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Niger": {
    src: "/project100/landmarks/niger.webp", caption: "Zuma Rock",
    credit: {
      author: "Jeff Attaway", source: "https://commons.wikimedia.org/wiki/File:Zuma_Rock.jpg",
      license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0",
    },
  },
  "Ogun": {
    src: "/project100/landmarks/ogun.webp", caption: "Lift machinery at Olumo Rock",
    credit: {
      author: "ABORISADEADETONA", source: "https://commons.wikimedia.org/wiki/File:Elevator_gears_at_Olumo.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Ondo": {
    src: "/project100/landmarks/ondo.webp", caption: "Federal University of Technology, Akure",
    credit: {
      author: "Ajia4ty", source: "https://commons.wikimedia.org/wiki/File:Federal_University_of_Technology_Akure_front_side.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Osun": {
    src: "/project100/landmarks/osun.webp", caption: "Osun-Osogbo Sacred Grove",
    credit: {
      author: "ABORISADEADETONA", source: "https://commons.wikimedia.org/wiki/File:Osun_groove_Osogbo.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Oyo": {
    src: "/project100/landmarks/oyo.webp", caption: "Cocoa House, Ibadan",
    credit: {
      author: "Ibadan234", source: "https://commons.wikimedia.org/wiki/File:Cocoa_House,_Ibadan.JPG",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Plateau": {
    src: "/project100/landmarks/plateau.webp", caption: "Riyom Rocks",
    credit: {
      author: "Teemages", source: "https://commons.wikimedia.org/wiki/File:Riyom_rocks.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Rivers": {
    src: "/project100/landmarks/rivers.webp", caption: "Port Harcourt",
    credit: {
      author: "Kalabarian", source: "https://commons.wikimedia.org/wiki/File:Pitakwa.jpg",
      license: "CC BY-SA 3.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    },
  },
  "Sokoto": {
    src: "/project100/landmarks/sokoto.webp", caption: "Sultan’s Palace, Sokoto",
    credit: {
      author: "Sanijamilu2023", source: "https://commons.wikimedia.org/wiki/File:Front_of_Sokoto_Sultan_Palce.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Taraba": {
    src: "/project100/landmarks/taraba.webp", caption: "Jalingo Bridge",
    credit: {
      author: "Rbutso", source: "https://commons.wikimedia.org/wiki/File:Modern_Jalingo_Bridge.jpg",
      license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    },
  },
  "Yobe": {
    src: "/project100/landmarks/yobe.webp", caption: "Roundabout in Damaturu",
    credit: {
      author: "Murja Khalid", source: "https://commons.wikimedia.org/wiki/File:Round_about_jpg_damaturu.jpg",
      license: "CC0", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    },
  },
  "Zamfara": {
    src: "/project100/landmarks/zamfara.webp", caption: "Roundabout in Gusau",
    credit: {
      author: "Gwanki", source: "https://commons.wikimedia.org/wiki/File:Gusau_town.jpg",
      license: "CC0", licenseUrl: "http://creativecommons.org/publicdomain/zero/1.0/deed.en",
    },
  },
}

const outreach: Record<string, string> = {
  Anambra: "02-anambra", Bayelsa: "09-bayelsa", Delta: "17-delta", Lagos: "27-lagos",
}

export function regionPhoto(group: Project100CommunityBrand): RegionPhoto | undefined {
  if (group.state && group.country !== "Nigeria") return
  const place = group.state ?? group.country
  const local = outreach[place]
  if (local) {
    const photo = project100OutreachPhotos.find(item => item.src.endsWith("/" + local + ".webp"))
    if (photo) return { src: photo.src, caption: photo.alt }
  }
  if (place === "Cameroon") {
    const photo = project100CommunityLandmark(group)
    if (photo) return { src: photo.src, caption: "Mount Cameroon from Buea", credit: photo }
  }
  return photos[place]
}
