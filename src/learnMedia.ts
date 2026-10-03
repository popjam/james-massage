export type LearnMedia = { title: string; author: string; url: string; note?: string; embed?: string };
const video = (title: string, author: string, url: string, note?: string): LearnMedia => ({title,author,url,note});
const phys = (title: string, path: string, note?: string) => video(title,'Physitrack',`https://us.physitrack.com/home-exercise-video/${path}`,note);
const yt = (title: string, author: string, id: string, note?: string) => ({...video(title,author,`https://www.youtube.com/watch?v=${id}`,note), embed: `https://www.youtube-nocookie.com/embed/${id}`});
export const media: Record<string, LearnMedia> = {
slr: video('Straight leg raise · hamstring flexibility','PreventPT','https://preventpt.com/straight-leg-raise-slr-hamstring-flexibility-test-preventpt-mp4/'),
lunge: yt('Weight-bearing lunge / wall test','Physiotutors','U7woPNLUT3Q'),
pronation: video('Navicular drop test','Physiotutors','https://www.physiotutors.com/wiki/navicular-drop-test/','Supplementary pronation assessment; the slide does not specify a test method.'),
tibialis: yt('Tibialis anterior manual muscle test','Stacy Peterson','LUub4XJEzC4','Strength-test example. Confirm the exact tibialis test used in your practical.'),
ely: video('Ely’s test · prone knee flexion','Physiotutors','https://www.physiotutors.com/wiki/elys-test/'),
knee: phys('Passive knee flexion / extension · supine','passive-knee-flexion%252fextension-supine'),
ober: yt('Ober’s test','Physiotutors','Amjv6FzDeLE','Interpret alongside other findings; this test alone does not establish IT-band tightness.'),
adductor: yt('Adductor muscle length test','Physio Plus Fitness','a-M29MDGaNs'),
latLength: yt('Latissimus dorsi length test','Brookbush Institute','c3WHWo1nVtM'),
gluteal: yt('Gluteus maximus & medius length tests','Xtreme Fitness By Dr. Aqsa','FizfiDTrP04','Muscle-length examples; the course slide simply calls this the “gluteal test”.'),
piriformis: yt('Piriformis test','Physiotutors','zha5jIv4_44'),
thoracic: yt('Thoracic rotation assessment','AJ Physical Therapy and Performance','w5WZBUB59WA'),
shoulder: yt('Shoulder active range of motion','Physiotutors','cP4LLJie9kw'),
shoulderRotation: yt('Shoulder rotation · movement reference','Physiotutors','cP4LLJie9kw','Shows active movement, not the specific passive rotator-tightness test taught in class.'),
pecLength: video('Pectoralis major length test','Physiotutors','https://www.physiotutors.com/wiki/pectoralis-major-length-test/'),
scapula: video('Scapular dyskinesis · winging observation','Physiotutors','https://www.physiotutors.com/wiki/scapular-dyskinesis-test/','Supplementary movement observation for scapular tipping and winging.'),
neck: yt('Cervical spine active range of motion','Clinical Physio','TsH9-UJeodY'),
hamstring: phys('Assisted hamstring PNF stretch','hamstring-pnf-stretch-with-assistant','Assisted variation; follow the course’s towel setup and repetition count.'),
gastroc: phys('Passive gastrocnemius stretch','passive-gastrocnemius-stretch'),
soleus: phys('Passive soleus stretch','passive-soleus-stretch'),
tibialisStretch: phys('Tibialis anterior stretch','standing-tibialis-anterior-stretch','Standing alternative; the course specifies supine with feet over the table edge.'),
peronealStretch: yt('Peroneal stretching & myofascial release','Dr. Brian Abelson','g38uNfDGVwI','Supplementary stretching variation; the release section is additional to the course stretch.'),
quads: phys('Quadriceps stretch · prone','quadriceps-stretch-in-prone','Prone self-stretch variation; the slide’s “foot on floor” setup is not demonstrated.'),
itbStretch: yt('IT-band stretch · supine','Cleveland Clinic','bJuV3ZQVfJ4'),
adductorStretch: yt('Adductor stretch · supine with strap','FitLife Fitness, Aquatics and Physical Therapy','T8zGPMgja6I','Strap-assisted variation.'),
latStretch: phys('Latissimus stretch','latissimus-stretch'),
trapStretch: video('Upper trapezius stretch','Physitrack','https://www.physitrack.com/en-ie/exercise-library/how-to-perform-the-upper-trap-stretch-exercise'),
rhomboidStretch: phys('Rhomboid & mid-back stretch','rhomboid-and-mid-back-stretch'),
rotatorStretch: video('Hip external rotator stretch','ColumbiaDoctors','https://www.columbiadoctors.org/health-library/multimedia/hip-external-rotator-stretch/','Illustrated alternative; the course specifies prone.'),
maximusStretch: video('Gluteus maximus · supine hip stretch','Physitrack','https://na.physitrack.com/home-exercise-video/supine-hip-stretch'),
mediusStretch: video('Gluteus medius stretch · supine','Physitrack','https://ca.physitrack.com/home-exercise-video/gluteus-medius-stretch-in-supine---version-2'),
backStretch: video('Thoracic rotation stretch · sitting','Physitrack','https://uk.physitrack.com/home-exercise-video/thoracic-rotation-stretch-sitting'),
qlStretch: yt('Quadratus lumborum stretch · side-lying','You Wellbeing','WsMtg3jcpSo'),
subscapStretch: yt('External rotation · supine at 90°','Physio REHAB / Tim Keeley','9ZAO2SmP9T8','Pole-assisted variation of the external-rotation position.'),
pecStretch: video('Pectoralis stretch · assisted supine','Physitrack','https://uk.physitrack.com/home-exercise-video/pectoralis-stretch'),
neckExtensor: video('Neck flexion stretch','Physitrack','https://uk.physitrack.com/home-exercise-video/neck-flexion-stretch---v2','Supplementary self-stretch; the course specifies an assisted supine stretch.'),
neckRotator: video('Assisted neck rotation','Physitrack','https://au.physitrack.com/home-exercise-video/assisted-neck--rotation','Supplementary rotation stretch; follow your taught supine setup.'),
};

// Official public players; no copied video files or attempts to bypass frame restrictions.
for (const [key,id] of Object.entries({pronation:'BejuNMmD7-Y',ely:'0FgacndWb4Q',pecLength:'6WSybz0modY',scapula:'btp9l6vD330'})) {
  media[key].embed = `https://www.youtube-nocookie.com/embed/${id}`;
}
media.slr.embed = 'https://videopress.com/embed/jzQzy5TS?autoPlay=0&controls=1';
