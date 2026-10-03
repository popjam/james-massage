export type LearnMedia = { title: string; author: string; url: string; embed: string; note?: string };

// Official public players. Videos remain hosted by their creators.
export const media: Record<string, LearnMedia> = {
  "slr": {
    "title": "Straight leg raise · hamstring flexibility",
    "author": "PreventPT",
    "url": "https://preventpt.com/straight-leg-raise-slr-hamstring-flexibility-test-preventpt-mp4/",
    "embed": "https://videopress.com/embed/jzQzy5TS?autoPlay=0&controls=1"
  },
  "lunge": {
    "title": "Weight-bearing lunge / wall test",
    "author": "Physiotutors",
    "url": "https://www.youtube.com/watch?v=U7woPNLUT3Q",
    "embed": "https://www.youtube-nocookie.com/embed/U7woPNLUT3Q"
  },
  "pronation": {
    "title": "Navicular drop test",
    "author": "Physiotutors",
    "url": "https://www.physiotutors.com/wiki/navicular-drop-test/",
    "note": "Supplementary pronation assessment; the slide does not specify a test method.",
    "embed": "https://www.youtube-nocookie.com/embed/BejuNMmD7-Y"
  },
  "tibialis": {
    "title": "Tibialis anterior manual muscle test",
    "author": "Stacy Peterson",
    "url": "https://www.youtube.com/watch?v=LUub4XJEzC4",
    "note": "Strength-test example. Confirm the exact tibialis test used in your practical.",
    "embed": "https://www.youtube-nocookie.com/embed/LUub4XJEzC4"
  },
  "ely": {
    "title": "Ely’s test · prone knee flexion",
    "author": "Physiotutors",
    "url": "https://www.physiotutors.com/wiki/elys-test/",
    "embed": "https://www.youtube-nocookie.com/embed/0FgacndWb4Q"
  },
  "knee": {
    "title": "Knee flexion · supine",
    "author": "Physio REHAB",
    "url": "https://www.youtube.com/watch?v=wzWifXTgk8I",
    "note": "Active / assisted movement demonstration; measure the course’s passive test separately.",
    "embed": "https://www.youtube-nocookie.com/embed/wzWifXTgk8I"
  },
  "ober": {
    "title": "Ober’s test",
    "author": "Physiotutors",
    "url": "https://www.youtube.com/watch?v=Amjv6FzDeLE",
    "note": "Interpret alongside other findings; this test alone does not establish IT-band tightness.",
    "embed": "https://www.youtube-nocookie.com/embed/Amjv6FzDeLE"
  },
  "adductor": {
    "title": "Adductor muscle length test",
    "author": "Physio Plus Fitness",
    "url": "https://www.youtube.com/watch?v=a-M29MDGaNs",
    "embed": "https://www.youtube-nocookie.com/embed/a-M29MDGaNs"
  },
  "latLength": {
    "title": "Latissimus dorsi length test",
    "author": "Brookbush Institute",
    "url": "https://www.youtube.com/watch?v=c3WHWo1nVtM",
    "embed": "https://www.youtube-nocookie.com/embed/c3WHWo1nVtM"
  },
  "gluteal": {
    "title": "Gluteus maximus & medius length tests",
    "author": "Xtreme Fitness By Dr. Aqsa",
    "url": "https://www.youtube.com/watch?v=FizfiDTrP04",
    "note": "Muscle-length examples; the course slide simply calls this the “gluteal test”.",
    "embed": "https://www.youtube-nocookie.com/embed/FizfiDTrP04"
  },
  "piriformis": {
    "title": "Piriformis test",
    "author": "Physiotutors",
    "url": "https://www.youtube.com/watch?v=zha5jIv4_44",
    "embed": "https://www.youtube-nocookie.com/embed/zha5jIv4_44"
  },
  "thoracic": {
    "title": "Thoracic rotation assessment",
    "author": "AJ Physical Therapy and Performance",
    "url": "https://www.youtube.com/watch?v=w5WZBUB59WA",
    "embed": "https://www.youtube-nocookie.com/embed/w5WZBUB59WA"
  },
  "shoulder": {
    "title": "Shoulder active range of motion",
    "author": "Physiotutors",
    "url": "https://www.youtube.com/watch?v=cP4LLJie9kw",
    "embed": "https://www.youtube-nocookie.com/embed/cP4LLJie9kw"
  },
  "shoulderRotation": {
    "title": "Shoulder rotation · movement reference",
    "author": "Physiotutors",
    "url": "https://www.youtube.com/watch?v=cP4LLJie9kw",
    "note": "Shows active movement, not the specific passive rotator-tightness test taught in class.",
    "embed": "https://www.youtube-nocookie.com/embed/cP4LLJie9kw"
  },
  "pecLength": {
    "title": "Pectoralis major length test",
    "author": "Physiotutors",
    "url": "https://www.physiotutors.com/wiki/pectoralis-major-length-test/",
    "embed": "https://www.youtube-nocookie.com/embed/6WSybz0modY"
  },
  "scapula": {
    "title": "Scapular dyskinesis · winging observation",
    "author": "Physiotutors",
    "url": "https://www.physiotutors.com/wiki/scapular-dyskinesis-test/",
    "note": "Supplementary movement observation for scapular tipping and winging.",
    "embed": "https://www.youtube-nocookie.com/embed/btp9l6vD330"
  },
  "neck": {
    "title": "Cervical spine active range of motion",
    "author": "Clinical Physio",
    "url": "https://www.youtube.com/watch?v=TsH9-UJeodY",
    "embed": "https://www.youtube-nocookie.com/embed/TsH9-UJeodY"
  },
  "hamstring": {
    "title": "Hamstrings · assisted PNF stretch",
    "author": "Dr. Brian Abelson",
    "url": "https://www.youtube.com/watch?v=BJl5uPhWM6U",
    "note": "Assisted variation; follow the course’s towel setup and repetition count.",
    "embed": "https://www.youtube-nocookie.com/embed/BJl5uPhWM6U"
  },
  "gastroc": {
    "title": "Gastrocnemius & soleus stretches",
    "author": "Dr. Brian Abelson",
    "url": "https://www.youtube.com/watch?v=JSzCfi0wbcA",
    "note": "Standing self-stretch alternatives; the course specifies assisted supine stretches. Straight knee targets gastrocnemius.",
    "embed": "https://www.youtube-nocookie.com/embed/JSzCfi0wbcA"
  },
  "soleus": {
    "title": "Soleus & gastrocnemius stretches",
    "author": "Dr. Brian Abelson",
    "url": "https://www.youtube.com/watch?v=JSzCfi0wbcA",
    "note": "Standing self-stretch alternatives; the course specifies assisted supine stretches. Bent knee emphasises soleus.",
    "embed": "https://www.youtube-nocookie.com/embed/JSzCfi0wbcA"
  },
  "tibialisStretch": {
    "title": "Tibialis anterior stretch",
    "author": "Rehab My Patient",
    "url": "https://www.youtube.com/watch?v=tAxJhZsN0uA",
    "note": "Kneeling self-stretch alternative; the course specifies supine with feet over the table edge.",
    "embed": "https://www.youtube-nocookie.com/embed/tAxJhZsN0uA"
  },
  "peronealStretch": {
    "title": "Peroneal stretching & myofascial release",
    "author": "Dr. Brian Abelson",
    "url": "https://www.youtube.com/watch?v=g38uNfDGVwI",
    "note": "Supplementary stretching variation; the release section is additional to the course stretch.",
    "embed": "https://www.youtube-nocookie.com/embed/g38uNfDGVwI"
  },
  "quads": {
    "title": "Prone quadriceps stretch",
    "author": "Merck Manuals",
    "url": "https://www.youtube.com/watch?v=J417bVJRbLA",
    "note": "Towel-assisted self-stretch variation; the course’s “foot on floor” setup is not demonstrated.",
    "embed": "https://www.youtube-nocookie.com/embed/J417bVJRbLA"
  },
  "itbStretch": {
    "title": "IT-band stretch · supine",
    "author": "Cleveland Clinic",
    "url": "https://www.youtube.com/watch?v=bJuV3ZQVfJ4",
    "embed": "https://www.youtube-nocookie.com/embed/bJuV3ZQVfJ4"
  },
  "adductorStretch": {
    "title": "Adductor stretch · supine with strap",
    "author": "FitLife Fitness, Aquatics and Physical Therapy",
    "url": "https://www.youtube.com/watch?v=T8zGPMgja6I",
    "note": "Strap-assisted variation.",
    "embed": "https://www.youtube-nocookie.com/embed/T8zGPMgja6I"
  },
  "latStretch": {
    "title": "Kneeling latissimus stretch",
    "author": "Pursuit Physical Therapy",
    "url": "https://www.youtube.com/watch?v=knwJ701KtPw",
    "embed": "https://www.youtube-nocookie.com/embed/knwJ701KtPw"
  },
  "trapStretch": {
    "title": "Upper trapezius stretch",
    "author": "National University Hospital Singapore",
    "url": "https://www.youtube.com/watch?v=uwLcpgIqpnU",
    "embed": "https://www.youtube-nocookie.com/embed/uwLcpgIqpnU"
  },
  "rhomboidStretch": {
    "title": "Rhomboid muscle stretch",
    "author": "PhysioPulse Studio",
    "url": "https://www.youtube.com/watch?v=0w-gAP7yPX8",
    "embed": "https://www.youtube-nocookie.com/embed/0w-gAP7yPX8"
  },
  "rotatorStretch": {
    "title": "Hip external rotators · supine piriformis stretch",
    "author": "Pain Therapy",
    "url": "https://www.youtube.com/watch?v=eKp2f5-jRbI",
    "note": "Supine alternative; the course specifies prone for the external-rotator stretch.",
    "embed": "https://www.youtube-nocookie.com/embed/eKp2f5-jRbI"
  },
  "maximusStretch": {
    "title": "Gluteus maximus stretch · supine",
    "author": "You Wellbeing",
    "url": "https://www.youtube.com/watch?v=VNr8ZLC8-zs",
    "embed": "https://www.youtube-nocookie.com/embed/VNr8ZLC8-zs"
  },
  "mediusStretch": {
    "title": "Gluteus medius stretch · supine",
    "author": "Advanced Physical Medicine & Therapy",
    "url": "https://www.youtube.com/watch?v=ZechiSAs-kA",
    "embed": "https://www.youtube-nocookie.com/embed/ZechiSAs-kA"
  },
  "backStretch": {
    "title": "Seated thoracic rotation",
    "author": "Complete Physiotherapy",
    "url": "https://www.youtube.com/watch?v=lQLr9R79NuA",
    "note": "Seated mobility / stretch variation.",
    "embed": "https://www.youtube-nocookie.com/embed/lQLr9R79NuA"
  },
  "qlStretch": {
    "title": "Quadratus lumborum stretch · side-lying",
    "author": "You Wellbeing",
    "url": "https://www.youtube.com/watch?v=WsMtg3jcpSo",
    "embed": "https://www.youtube-nocookie.com/embed/WsMtg3jcpSo"
  },
  "subscapStretch": {
    "title": "External rotation · supine at 90°",
    "author": "Physio REHAB / Tim Keeley",
    "url": "https://www.youtube.com/watch?v=9ZAO2SmP9T8",
    "note": "Pole-assisted variation of the external-rotation position.",
    "embed": "https://www.youtube-nocookie.com/embed/9ZAO2SmP9T8"
  },
  "pecStretch": {
    "title": "Chest muscle stretch · supine",
    "author": "Dr Donald A Ozello DC, NSCA-CPT",
    "url": "https://www.youtube.com/watch?v=iS_m0wnd5f4",
    "note": "Self-stretch alternative to practitioner-assisted stretching.",
    "embed": "https://www.youtube-nocookie.com/embed/iS_m0wnd5f4"
  },
  "neckExtensor": {
    "title": "Cervical flexion stretch",
    "author": "Calderdale and Huddersfield NHS Foundation Trust",
    "url": "https://www.youtube.com/watch?v=TTf4Z259RK8",
    "note": "Seated alternative; the course specifies assisted supine stretching.",
    "embed": "https://www.youtube-nocookie.com/embed/TTf4Z259RK8"
  },
  "neckRotator": {
    "title": "Cervical rotation stretch",
    "author": "Calderdale and Huddersfield NHS Foundation Trust",
    "url": "https://www.youtube.com/watch?v=OX1d3SBQ2ro",
    "note": "Seated alternative; the course specifies assisted supine stretching.",
    "embed": "https://www.youtube-nocookie.com/embed/OX1d3SBQ2ro"
  }
};
