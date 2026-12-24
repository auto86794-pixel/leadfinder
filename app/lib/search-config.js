export const CITIES={
"Debrecen":[47.5316,21.6273,10000],"Budapest":[47.4979,19.0402,18000],"Hajdúszoboszló":[47.4435,21.3939,5000],"Hajdúböszörmény":[47.6712,21.5085,6500],"Hajdúsámson":[47.601,21.76,4500],"Ebes":[47.469,21.496,4000],"Mikepércs":[47.446,21.634,3500],"Hajdú-Bihar (Debrecen térsége)":[47.5316,21.6273,35000],"Nyíregyháza":[47.9495,21.7244,10000],"Miskolc":[48.1035,20.7784,10000],"Szeged":[46.253,20.1414,10000],"Győr":[47.6875,17.6504,10000],"Pécs":[46.0727,18.2323,10000],"Kecskemét":[46.906,19.6897,10000],"Székesfehérvár":[47.186,18.423,10000],"Szombathely":[47.2307,16.6218,10000],"Szolnok":[47.162,20.182,8000]
};
export const CATS={
"Autókereskedés":['["shop"="car"]'],
"Autószerviz":['["shop"="car_repair"]'],
"Ingatlaniroda":['["office"="estate_agent"]'],
"Étterem, kávézó":['["amenity"~"^(restaurant|cafe|fast_food)$"]'],
"Szépségszalon, fodrászat":['["shop"~"^(hairdresser|beauty|cosmetics)$"]'],
"Építőipar, kivitelezés":['["craft"~"^(electrician|plumber|carpenter|roofer|painter|builder|tiler|handicraft)$"]','["office"="construction_company"]'],
"Egészségügyi rendelő":['["amenity"~"^(clinic|dentist|doctors)$"]'],
"Ügyvédi, könyvelőiroda":['["office"~"^(lawyer|accountant|tax_advisor)$"]'],
"Szálláshely":['["tourism"~"^(hotel|guest_house|motel|hostel|apartment)$"]'],
"Kiskereskedelem":['["shop"~"^(clothes|shoes|furniture|florist|hardware|electronics|gift|sports|bakery|butcher|convenience)$"]'],
"Minden vállalkozástípus":['["shop"]','["office"]','["craft"]','["amenity"~"^(restaurant|cafe|fast_food|clinic|dentist|doctors)$"]','["tourism"~"^(hotel|guest_house|motel|hostel)$"]']
};
