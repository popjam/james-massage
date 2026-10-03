export type SequenceStep = { technique: string; contact: string; instruction: string; group?: string };
export type Sequence = { id: string; number: string; title: string; muscles: string[]; region: string; position: string; assessment: string; movement: string; assessments: string[]; stretches: string[]; steps: SequenceStep[]; caution?: string };
function steps(text: string): SequenceStep[] {
  let group = '';
  return text.trim().split('\n').map(line => {
    if (line.startsWith('@')) { group = line.slice(1); return null; }
    const [technique, contact, instruction] = line.split('|');
    return { technique, contact, instruction, group };
  }).filter(step => step !== null);
}
export const sequences: Sequence[] = [
{ id:'posterior-thigh', number:'30.1', title:'Posterior thigh', muscles:['Biceps femoris','Semitendinosus','Semimembranosus'], region:'hamstrings', position:'Supine for the stretch and re-assessment. Treatment position follows your taught practical.', assessment:'Straight leg raise (SLR); compare sides.', movement:'Passive hip movement: ease and freedom of internal/external rotation, flexion, extension, abduction and adduction.', assessments:['slr'], stretches:['hamstring'], steps:steps(`
Warm up||Rowing, pulling and kneading: generalised, then isolated.
Broad long|Hand over hand or hand over fingers|Medial and lateral hamstrings, using hand over fingers. Three strips on biceps femoris and three on semitendinosus / semimembranosus.
Broad cross fibres|Hand over fingers|Distal to proximal. Stroke inwards on the medial and lateral sides; three strips on each muscle, overlapping each stroke.
Deep long|Double thumb or hand over fingers|Three strips on each muscle. Manoeuvre around the ischial tuberosity.
Deep cross fibres|Hand over fingers|Stroke inwards on the medial and lateral sides. Three strips on each muscle; overlap each stroke.
Trigger point therapy||Short range through to end range, twice.
Press release × 3||Distal semitendinosus / semimembranosus above the medial epicondyle of the femur: press three points.
Press release × 3||Distal biceps femoris tendon: flex the knee and squeeze.
Press release × 3||Ischial tuberosity: three points off its inferior edge. Press down for five seconds, then tease away from the ischial tuberosity.
Jostle||Up and down the posterior thigh / hamstrings.
Warm down||Kneading, pulling and rowing.
Stretch|Supine|Hamstrings: PNF × 3. Use a towel as a clamp.
Re-assess|Supine|Repeat the hamstring SLR test.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'calf', number:'30.2', title:'Calf', muscles:['Gastrocnemius','Soleus'], region:'calf', position:'Support the lower leg for broad work; supine for the stretches.', assessment:'Calf lunge test; compare sides.', movement:'Passive ankle movement: ease and freedom of plantar flexion, dorsiflexion, supination and pronation.', assessments:['lunge'], stretches:['gastroc','soleus'], caution:'The slide says “aim for 7/10 pain” during trigger-point work. Retained here as a course reference, not a required pain target: use agreed, tolerable pressure and reassess symptoms.', steps:steps(`
Warm up||Generalised rowing / kneading. Isolate the medial and lateral gastrocnemius, then soleus and Achilles tendon, using fingertips and thumbs.
Broad long|Hand over fingers|Gastrocnemius and soleus: three strips medial and lateral. Raise the client’s lower leg and support it on your knee / thigh.
Broad cross fibres|Hand over fingers|Overlap each stroke on gastrocnemius and soleus; keep the lower leg supported.
Deep long|Double thumb|Gastrocnemius only: lateral then medial; three strips each side.
Deep cross fibres|Hand over fingers|Gastrocnemius only: lateral then medial; three strips each side.
Deep long|Double thumbs|Soleus only: lateral then medial, three times each side. Stroke below gastrocnemius, then up towards the knee on each side.
Deep cross fibres|Hand over fingers|Soleus only: lateral then medial, three times each side. Stroke below gastrocnemius, then up each side.
Trigger point therapy × 2||Gastrocnemius mid-bellies: treat lateral first. Lateral point is midway; medial is slightly higher than midway. See the pressure note above.
Frictions|Thumb and index finger|Near the heel, knee flexed 90°. Work longitudinally for the peritendon, with the foot dorsiflexed for superficial treatment. Work horizontally for Achilles, with the foot plantar-flexed for deep tendon work.
Forearm stroke|Forearm|Medial and lateral calf, with the knee flexed approximately 90°.
Warm down||Kneading / rowing.
Stretch|Supine|Gastrocnemius and soleus.
Re-assess||Repeat the calf lunge test against a wall.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'anterolateral-lower-leg', number:'30.3', title:'Anterolateral lower leg', muscles:['Tibialis anterior','Peroneus longus','Peroneus brevis'], region:'shin', position:'Tibialis anterior: supine, pillow / bolster under knees. Peroneals: side-lying, pillow / bolster under the top knee.', assessment:'Assess excessive pronation and perform the tibialis anterior test.', movement:'Passive ankle movement: ease and freedom of flexion, extension, supination and pronation.', assessments:['pronation','tibialis'], stretches:['tibialisStretch','peronealStretch'], steps:steps(`
@Tibialis anterior
Warm up||Row / knead the peroneals and tibialis anterior.
Broad long|Hand over fingers|Stroke distal to proximal: three strips.
Broad cross fibres|Hand over fingers|Work away from the tibia.
Deep long|Double thumb|Work in strips, medial to lateral, using three grades of pressure.
Deep cross fibres|Hand over fingers|Small 2 cm strokes away from the tibia. Double thumbs as a last resort.
Press release||Along the upper half of the lateral ridge of the tibia.
@Peroneus longus and brevis
Broad long|Supported thumb or hand over fingers|Treat longus and brevis; plenty of broad work to assist warm-up.
Broad cross fibres|Supported thumb or hand over fingers|Work away from the tibia.
Deep long|Hand over fingers|Peroneus longus: slow, starting above the dimple. Use three grades of pressure.
Deep long|Hand over fingers|Peroneus brevis: controlled and slow, below the dimple. Use three grades of pressure.
Trigger point therapy × 2|Same side|Peroneus longus: 2.5–4 cm inferior to the fibula head. Peroneus brevis: 2.5–4 cm inferior to the dimple.
Stretch|Supine|Both muscles, with the feet over the edge of the table.
Re-assess||Repeat pronation and tibialis anterior testing.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'anterior-thigh', number:'30.4', title:'Anterior thigh', muscles:['Rectus femoris','Vastus lateralis','Vastus medialis','Vastus intermedius','Sartorius'], region:'quads', position:'Prone and supine for assessment; prone for the quadriceps stretch.', assessment:'Knee flexion in prone and supine.', movement:'Passive hip movement: ease and freedom of internal/external rotation, flexion, extension, abduction and adduction.', assessments:['ely','knee'], stretches:['quads'], caution:'Sartorius: avoid deep treatment because of the canal containing neurovascular structures. The slide specifies no more than level 2 pressure.', steps:steps(`
Warm up||Rowing / kneading.
@Vastus lateralis / rectus femoris
Broad long|Hand over hand or hand over fingers|Five to eight strips.
Broad cross fibres|Hand over fingers|Three strips, stroking medially.
@Vastus medialis
Knead|Fingertips|Specific kneading.
Broad long|Hand over fingers|Work away from the patella at 45°: three strips.
Broad cross fibres|Hand over fingers|Work inwards: three strips.
@Sartorius
Broad long|Hand over fingers|Stroke medially upwards to the ASIS; no more than level 2 pressure.
@Vastus medialis
Deep long|Hand over fingers|Stroke at 45°: three strips.
Deep cross fibres|Hand over fingers|Work upwards: three strips.
@Rectus femoris
Deep long|Hand over fingers|Three strips, stroking towards the AIIS.
Deep cross fibres|Hand over fingers|Three strips, medial to lateral.
@Vastus lateralis
Deep long|Hand over fingers|Internally rotate the leg slightly.
Deep cross fibres|Hand over fingers|Three strips.
@Finish
Trigger point therapy||Rectus femoris.
Thigh jostle||Flex hip and knee; sit on the foot and use a vice grip around the thigh region, as taught in the course.
Warm down||Quadriceps and sartorius.
Stretch|Prone|Quadriceps; the slide specifies “with foot on floor”.
Re-assess||Repeat the initial assessments.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'iliotibial-band', number:'30.5', title:'Iliotibial band', muscles:['Tensor fascia latae','Gluteus maximus','Iliotibial band'], region:'itb', position:'Side-lying, two pillows / bolsters under the flexed top knee; bottom leg extended.', assessment:'Ober’s test.', movement:'Passive hip movement: ease and freedom of internal/external rotation, flexion, extension, abduction and adduction.', assessments:['ober'], stretches:['itbStretch'], steps:steps(`
Warm up|Front, then behind|From front: row ITB, TFL and gluteus maximus. From behind: knead TFL, then vastus lateralis and gluteus maximus.
Broad long → Broad cross fibres → Deep long → Deep cross fibres|From front|Vastus lateralis sequence; avoid the ITB during this step.
Broad long → Broad cross fibres|From front; hand over fingers|Stroke to the ITB only.
@Tensor fascia latae
Knead|From behind|Extra work to TFL.
Deep long|From behind|Stroke from posterior to the ASIS towards anterior to the greater trochanter.
Deep cross fibres|Hand over fingers|Same ASIS-to-greater-trochanter direction; stroke upwards from the pelvis.
Trigger point therapy × 1|From front|Press approximately mid-belly, between the ASIS and greater trochanter.
@Gluteus maximus
C stroke|From front; heel of hand|Circular stroke.
Knead|From front|To the gluteals.
@Iliotibial band
Broad long|Forearm|Glide up the leg twice.
Cross-fibre friction|Fingertips; same side|Four fingertips of each hand, hands side by side. Sink fingertips into the ITB; flex and extend fingertips until a softening occurs along the ITB, as described in the slide.
Warm down|From front|Kneading / rowing.
Stretch|Supine|Iliotibial band.
Re-assess|Side-lying|Ober’s test.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'inner-thigh', number:'30.6', title:'Inner thigh & groin', muscles:['Adductor longus','Adductor brevis','Adductor magnus','Pectineus','Gracilis','Iliopsoas'], region:'adductors', position:'Supine in tailor’s position, using a pillow, bolster or your knee for support.', assessment:'Supine adductor test.', movement:'Passive hip movement: ease and freedom of internal/external rotation, flexion, extension, abduction and adduction.', assessments:['adductor'], stretches:['adductorStretch'], caution:'Use the course’s light pressure limits, appropriate draping and specific consent for this sensitive region.', steps:steps(`
@All adductors
Warm up||Row from medial knee towards pubis; firm pulling and kneading. Moderate jostling, not vigorous.
Broad long|Hand over fingers|Pressure grades 1 and 2 only.
Broad cross fibres|Hand over fingers|Stroke upwards, medial to lateral, with grades 1 and 2 pressure.
@Adductor longus
Deep long|Hand over fingers|Usually grade 2 only. Three strips from mid-medial femur towards pubis.
Deep cross fibres|Hand over fingers|Usually grade 2 only. Three strips from mid-medial femur towards pubis.
Jostle||Frequently and gently, whenever needed.
Press release|Two hands|Pincer technique: start squeezing above vastus medialis, working towards pubis. Three to four points; use a towel for control.
Transverse friction|Index and middle fingers|Transverse friction near adductor longus origin on pubis. Treat gently when strained.
Warm down||Kneading / pulling / rowing.
Stretch|Supine|Adductors.
Re-assess|Supine|Repeat the supine adductor test.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'superficial-back', number:'30.7', title:'Superficial back', muscles:['Latissimus dorsi','Trapezius','Rhomboids'], region:'upper-back', position:'For rhomboid work, place the client’s hand on the lower back to wing the scapula as taught.', assessment:'Latissimus dorsi length test.', movement:'Passive shoulder girdle movement: elevation, depression, protraction and retraction.', assessments:['latLength'], stretches:['latStretch','trapStretch','rhomboidStretch'], steps:steps(`
Warm up||Rowing / pulling / kneading.
@Latissimus dorsi
Broad|Hand over fingers|Medially: up and across to axilla. Laterally: out, up and inwards from axilla. Sweep along the superior iliac crest.
Knead||Isolate upper latissimus dorsi.
Press release|Towel; two hands|Upper latissimus dorsi: three points.
Jostle||Upper latissimus dorsi.
Broad sweep|Hand over fingers|Extra sweeping along the superior iliac crest.
Press release||Treat halfway along the superior iliac crest, medial to lateral.
Press release||Off spinous processes L5 to T6: press down and away.
@Trapezius
Broad|Hand over fingers|Medial to lateral over the shoulder to the acromion process: three times.
Pull|Alternating hands|Top of shoulder to base of neck.
Knead||Upper trapezius.
Deep long / Deep cross fibres||Lower, middle and upper trapezius.
Knead||Extra kneading to upper trapezius.
Trigger point therapy × 2|From same side|Upper trapezius trigger point 1 and trigger point 2. Medial, middle of upper scapula; push and squeeze the trigger point.
Press release|At head|Off spinous processes C6 to T12: press down and tease away. At the occiput, medial third: press two to three points with fingers.
Warm down||Kneading / pulling / rowing.
@Rhomboids
Broad stroke|From same side; hand over fingers|Between the medial border of the scapula and thoracic spine.
Wing||Place the client’s hand on the lower back to wing the scapula for the following steps.
Mobilise||Circular shoulder motions, three times each direction.
Broad sweeping|Side of hand|Sweep the medial border of the scapula.
Deep long|Thumbs|Stroke obliquely from C7–T5 towards the medial border of the scapula.
Deep cross fibres|Hand over fingers|Deep cross-fibre work.
Press release||Along the medial scapular border, inferior to superior; press down and tease away.
Press release||Off spinous processes T5–C7; press down and tease away.
Trigger point therapy × 2||Where the spine of the scapula meets its medial border; halfway between the scapular spine and inferior angle.
Warm down||Kneading / pulling / rowing.
Stretch||Latissimus dorsi, trapezius and rhomboids.
Re-assess||Latissimus dorsi length test.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'gluteals', number:'30.8', title:'Gluteals', muscles:['Gluteus maximus','Gluteus medius','Gluteus minimus'], region:'glutes', position:'Prone for external-hip-rotator stretches; supine for maximus and medius / minimus stretches.', assessment:'Gluteal test and piriformis test.', movement:'Passive hip movement: ease and freedom of flexion, extension, internal/external rotation, abduction and adduction.', assessments:['gluteal','piriformis'], stretches:['rotatorStretch','maximusStretch','mediusStretch'], steps:steps(`
Warm up||Pulling / kneading and broad circular fanning using hand over fingers.
@Gluteus maximus
Broad long|Hand over fingers|Initiate with fingers, continuing with the heel of the hand.
Broad cross fibres|Hand over fingers|Direct the stroke inwards, in three sections.
Deep long|Hand over fingers|Strip towards the greater trochanter.
Deep cross fibres|Hand over fingers|Gluteus maximus.
@Gluteus medius / minimus
Broad long|Hand over fingers|Gluteus medius / minimus.
Broad cross fibres|Hand over fingers|Gluteus medius / minimus.
Deep long|Hand over fingers|Gluteus medius / minimus.
Deep cross fibres|Hand over fingers|Gluteus medius / minimus.
Press release||Along the sacrum edge and iliac crest, medial to lateral.
Trigger point therapy × 2|Same side|Gluteus medius: trigger point 1 in the middle, trigger point 2 lateral.
Warm down||Circular fanning, kneading and pulling.
Stretch|Prone / supine|External hip rotators in prone; gluteus maximus in supine; medius / minimus in supine.
Re-assess||Gluteal test / piriformis test.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'deep-back', number:'30.9', title:'Deep back', muscles:['Spinalis','Longissimus','Iliocostalis','Multifidus','Rotatores','Quadratus lumborum'], region:'lower-back', position:'Seated for the back-rotator stretch and re-assessment; side-lying for quadratus lumborum stretch.', assessment:'Thoracic rotation test.', movement:'Passive trunk movement: rotation and lateral flexion.', assessments:['thoracic'], stretches:['backStretch','qlStretch'], steps:steps(`
Warm up||Rowing / kneading.
@Erector spinae
Broad long|Hand over fingers|Iliac crest to upper trapezius.
Broad cross fibres|Hand over fingers|Stroke away from the spine.
Sweep|Hand over fingers|Over the superior iliac crest; progress from broad to deep, three to six times.
Deep long — lumbar|Hand over fingers or double thumbs|Iliac crest to 12th rib: four strips.
Deep cross fibres — lumbar|Hand over fingers|Iliac crest to 12th-rib region. Stroke away from the spine.
Deep long — thoracic|Double thumb or hand over fingers|Thoracic erector spinae: five to six strips.
Deep cross fibres — thoracic|Hand over fingers|Thoracic erector spinae.
Press release||Multifidus and rotatores, L5–T1. The slide specifies firm pressure.
@Quadratus lumborum
Broad sweep|Hand over fingers|Over the superior iliac crest.
Press release||Along the superior edge, medial half of the iliac crest; the slide specifies firm pressure.
Trigger point therapy × 2||Superficial points: at the 12th rib and the medial aspect of the iliac crest.
Warm down||Kneading / rowing.
Stretch|Seated / side-lying|Back rotators seated; quadratus lumborum side-lying.
Re-assess|Seated|Thoracic rotations.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'posterior-shoulder', number:'30.10', title:'Posterior shoulder girdle', muscles:['Teres major','Teres minor','Infraspinatus','Supraspinatus','Subscapularis'], region:'posterior-shoulder', position:'Supine for subscapularis work. Follow the arm positions below for each muscle.', assessment:'Bilateral flexion and abduction; external / internal rotator tightness tests.', movement:'Passive shoulder movement: flexion, extension, internal/external rotation, abduction and adduction.', assessments:['shoulder','shoulderRotation'], stretches:['subscapStretch'], steps:steps(`
Warm up|Hand over hand for broad sweep|Row / pull / knead latissimus dorsi, trapezius and posterior deltoids. Broad sweep over posterior shoulder girdle; deep pulling to latissimus dorsi and teres muscles.
@Teres major / minor
Knead||Specific work to upper latissimus dorsi and teres major / minor.
Broad long / Deep long|Both thumbs|Teres major / minor.
Press release|Arm over edge|Teres major: press into lower lateral scapular border.
Press release|Arm over edge|Teres minor: press into upper lateral scapular border.
Jostle||Plenty to teres major and minor.
@Infraspinatus
Broad long / Broad cross fibres||From the medial scapular border.
Deep long|Hand over fingers or double thumbs|Medial scapular border to posterior greater tubercle.
Deep cross fibres|Hand over fingers|Treat upper and lower fibres.
Trigger point therapy × 2||First: halfway along the spine of scapula, press 5 mm inferior to it. Second: one-third up from the inferior angle and approximately 2.5 cm lateral to the medial border.
@Supraspinatus
Press release|Arm above head; thumb|Press two to three points; the slide specifies firm pressure.
Warm down||Kneading / pulling.
@Subscapularis — supine
Broad long|Three to four fingers|Stroke lateral border of scapula. Shoulder passively flexed overhead; cradle the arm with one hand and deliver the stroke with the other.
Trigger point therapy|Thumb|Distract the shoulder, palpate the scapula, then press into the anterior scapula.
Stretch||Subscapularis: 90° abduction plus external rotation.
Re-assess||Freedom to abduct arms / external-rotator tightness test.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'anterior-shoulder', number:'30.11', title:'Anterior shoulder girdle', muscles:['Pectoralis major','Pectoralis minor','Serratus anterior'], region:'chest', position:'At the head for warm-up. Supine or side-lying with shoulder retracted for serratus trigger-point work.', assessment:'Horizontal abduction; scapular tipping and winging.', movement:'Passive shoulder movement: flexion, extension, internal/external rotation, abduction and adduction.', assessments:['pecLength','scapula'], stretches:['pecStretch'], caution:'Chest work needs specific consent and appropriate draping. Keep the slide’s treatment boundaries and use your taught professional protocol.', steps:steps(`
Warm up|At head|Rowing / pulling / kneading to pectoralis major.
@Pectoralis major
Broad long|Fingers to heel of hand|Slide: for males, sternum to humerus. For females, optional work from greater tubercle of humerus towards sternum.
Broad cross fibres|Hand over fingers|Stroke down from clavicle, working medial to lateral.
Deep long|Hand over fingers|Sternocostal fibres (slide: females, upper fibres only) and clavicular fibres. Stroke towards greater tubercle.
Deep cross fibres|Hand over fingers|Sternocostal and clavicular fibres.
Press release||Lateral edge of sternum; inferior medial half of clavicle; lateral pectoralis major near musculotendinous junction. Pick up and press one to two points.
@Pectoralis minor
Trigger point therapy||Support the arm, pick up the pectoralis major musculotendinous junction and press onto the ribs. Press superior to ribs 5, 4 and 3: three points.
@Serratus anterior
Warm up||Knead / pull.
Raking|Hand over fingers|Light strokes on ribs, individually or as a group.
Press release|Supported finger|Press three to four points.
Trigger point therapy × 1|Supine or side-lying; shoulder retracted|Press laterally between ribs 5 and 6. Point is anterior to the mid-axillary line, approximately level with mid-chest.
Warm down||Kneading / pulling / rowing.
Stretch|Supine|Pectoralis major.
Re-assess||Tipping / protracted scapula / internal-rotator tightness test.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) },
{ id:'neck', number:'30.12', title:'Neck · prone & supine', muscles:['Semispinalis','Splenius','Suboccipitals','Sternocleidomastoid'], region:'neck', position:'Prone for posterior neck work; supine for sternocleidomastoid and stretches. Support the head throughout.', assessment:'Bilateral flexion, extension, rotation and lateral flexion.', movement:'Passive neck movement: flexion, extension, rotation and lateral flexion.', assessments:['neck'], stretches:['neckExtensor','neckRotator'], caution:'Use your supervised course technique for neck work; avoid pressure over the anterior neck vessels and do not force end-range movement.', steps:steps(`
Warm up||General kneading to posterior neck, trapezius and upper back. Pull from top of shoulder to base of skull.
@Prone neck
Knead||Specific to posterior neck, C7 upwards.
Frictions|Fingers|Circular frictions to posterior neck, C7 to base of skull.
Press release|Towel and thumbs|Cervical paraspinals: pick up and squeeze four to five points.
Frictions|Two fingers|Circular frictions at base of skull, working out towards mastoid process.
Press release|Fingers|Along, but below, superior nuchal line. Press medial to lateral.
Repeat||Repeat steps 2–6 on the other side, or both sides together.
@Supine neck
Frictions|Fingers at occiput|Rotate head and use circular frictions, treating unilaterally.
Sweep|Index and middle fingers|Flex and rotate the head to the opposite side to treat sternocleidomastoid. Support head with hand, knee or two to three pillows. Start near mastoid process and stroke along sternocleidomastoid towards clavicle.
Press release|Thumb and flexed index finger|Just below mastoid process: grasp. At clavicle: pick up and squeeze. At mid-belly: pick up and squeeze two to three points.
Sweep|Index and middle fingers of one hand|Longitudinal to sternocleidomastoid.
Warm down||Kneading / pulling.
Stretch|Supine|Neck extensors and neck rotators.
Re-assess||Repeat range-of-motion tests.
Post interview||Confirm treatment success, ongoing strategy and rebooking.
`) }
];
