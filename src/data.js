/* ================= Pumpity: plan, PRs and form cards ================= */
'use strict';

const APP_VER = '1.8';
const FB_VER = '12.17.1';

/* To hard-wire cloud sync, replace null with your Firebase config object.
   Leaving it null is fine: you can paste the config in Settings instead. */
/* Feedback notes he wrote in the app are removed once Claude has handled them.
   When he pastes his notes, the first line carries "ref <number>". After doing them, put that number here. */
const FB_DONE = 0;
/* Public web config of the Firebase project. It is not a password: every Firebase web page carries one.
   The Firestore rules decide who can read or write. Keep this on one line (test/testsite.py looks for it). */
const FIREBASE_CONFIG = { apiKey: "AIzaSyDPoxP0sEuvmP3kthVF0nmwgEfG7EWXizw", authDomain: "shred-7ea96.firebaseapp.com", projectId: "shred-7ea96", storageBucket: "shred-7ea96.firebasestorage.app", messagingSenderId: "334243385811", appId: "1:334243385811:web:29c7529a93edd9d1379f26" };

const GROUPS = ['CHEST', 'LATS', 'SHOULDERS', 'BICEPS', 'TRICEPS', 'FOREARMS', 'QUADS', 'GLUTES',
  'HAMSTRINGS', 'CALVES', 'TRAPS', 'LOWER BACK', 'ABS', 'SKILLS'];

const DEFAULT_SETTINGS = {
  kcal: 1775, kcalSocial: 2500, protein: 170, fat: 50, carbs: 160, floor: 1700,
  steps: 16000, walkSpeed: 4.5, sound: true,
  checkpoints: [
    { d: '2026-12-13', w: 66.1 }, { d: '2026-12-20', w: 65.4 }, { d: '2026-12-27', w: 64.8 },
    { d: '2027-01-03', w: 64.2 }, { d: '2027-01-10', w: 63.6 }, { d: '2027-01-14', w: 63.3 }
  ]
};

/* The week, in the same format as the Notes list. Settings > Import plan reads this format too. */
const DEFAULT_PLAN_TEXT = `
Monday – Pull
* Weighted pull-up 4 x 4-6
* Chest-supported T-bar row 3 x 8-10
* Neutral grip cable row 2 x 10-12
* Lat pulldown (close-neutral) 2 x 10-12
* Straight-arm cable pulldown 4 x 12-15
* Reverse pec deck 3 x 12-15
* Lateral raise machine 3 x 10-12
* Camber curl machine 3 x 10-12
* Dumbbell incline curl 2 x 10-12
* Dumbbell shrug 2 x 15 (5 each: front, side, back)
* Dead hang 3 x 45 s
* Incline walk 1 x 30 min

Tuesday – Push
* Incline Smith bench 4 x 4-6
* Incline chest press machine 3 x 8-10
* Pec deck fly 3 x 10-12
* Shoulder press machine 4 x 6-8
* Cable lateral raise 3 x 10-12
* Dips 3 x 8-10 (bodyweight first)
* V-handle overhead tricep extension 2 x 10-12
* Cable crunch (heavy) 4 x 8-12
* Wrist curl machine 2 x 20-25
* Wrist curl machine (reverse) 2 x 15-20
* Dead hang 3 x 45 s
* Incline walk 1 x 30 min

Wednesday – Legs + Abs
* Hack squat machine 4 x 6-8
* Leg press (quad focus) 3 x 10-12
* Leg extension 3 x 12-15
* Lying leg curl 3 x 8-10
* Shoulder-supported squat machine 3 x 10-12
* Standing calf raise 2 x 15-25
* Reverse crunch (bench) 2 x 12-15
* Pallof press 2 x 10-12 each
* Back extension 3 x 12-15
* Dead hang 3 x 45 s
* Incline walk 1 x 30 min (10% after legs)

Thursday – Calisthenics (PT)
* Calisthenics session (PT)

Friday – Shoulders + Arms
* Shoulder press machine 4 x 6-8
* Barbell front raise 3 x 10-12
* Underhand barbell upright row 2 x 10-12
* Wide-grip barbell upright row 2 x 10-12
* Dumbbell lateral raise 3 x 10-12
* Bent-over DB rear delt fly 3 x 15-20
* Dumbbell incline hammer curl 3 x 10-12
* Smith machine shrug 2 x 10-12
* Straight bar pushdown 3 x 10-12
* Single-arm cable pushdown 2 x 10-12 each
* Hanging leg raise 3 x 10-15
* Wrist curl machine 2 x 20-25
* Wrist curl machine (reverse) 2 x 15-20
* Dead hang 3 x 45 s
* Incline walk 1 x 30 min

Saturday – Calisthenics (PT) + light legs
* Calisthenics session (PT)
* Leg extension 3 x 12-15
* Leg press (quad focus) 3 x 10-12
* Standing calf raise 3 x 15-20
* Back extension 3 x 15
* Pallof press 3 x 10-12 each
* Cable crunch (heavy) 4 x 8-12
* Wrist curl machine 2 x 20-25
* Wrist curl machine (reverse) 2 x 15-20

Sunday – Rest
`;

/* [group, id, name, best, note, date] */
const DEFAULT_PRS = [
  ['CHEST', 'incline-smith', 'Incline Smith bench (new machine)', '65', ''],
  ['CHEST', 'chest-press-vertical', 'Chest press (vertical) machine', '85', ''],
  ['CHEST', 'iso-incline', 'Iso-lateral incline press (Spirit)', '85', '1 handle, -1 seat, 10 height'],
  ['CHEST', 'pec-deck-squeeze', 'Pec dec fly (squeeze 2s)', '50-55', ''],
  ['CHEST', 'pec-deck-quick', 'Pec dec fly (quick)', '70', 'Last set only. Lots of shoulder, back and bicep.'],
  ['LATS', 'weighted-pullup', 'Weighted pull-up (added kg)', '', ''],
  ['LATS', 'pulldown-wide-heavy', 'Lat pulldown (wide, heavy)', '65', ''],
  ['LATS', 'pulldown-wide-squeeze', 'Lat pulldown (wide, squeeze)', '45', ''],
  ['LATS', 'pulldown-close', 'Lat pulldown (close-neutral)', '60', ''],
  ['LATS', 'tbar-row', 'Chest-supported T-bar row (neutral)', '45', ''],
  ['LATS', 'cable-row', 'Neutral grip cable row', '45', 'Finger grip handle'],
  ['LATS', 'row-machine', 'Chest-supported row machine', '45', ''],
  ['LATS', 'straight-arm', 'Straight arm pull down (rope)', '45', 'Easy handle rope'],
  ['SHOULDERS', 'shoulder-press', 'Shoulder press machine', '85', 'Adjusted form'],
  ['SHOULDERS', 'db-lateral', 'Dumbbell lateral raise', '7.5-10', ''],
  ['SHOULDERS', 'cable-lateral', 'Cable lateral raise', '10', ''],
  ['SHOULDERS', 'lateral-machine', 'Lateral raise machine', '36', ''],
  ['SHOULDERS', 'front-raise-ss', 'Front raise / upright row / wide front raise (SS)', '17.5', ''],
  ['SHOULDERS', 'reverse-pec-deck', 'Reverse pec deck', '60', ''],
  ['BICEPS', 'camber-curl', 'Camber curl machine', '30', ''],
  ['BICEPS', 'db-incline-curl', 'Dumbbell incline curl', '10', ''],
  ['BICEPS', 'hammer-curl', 'Dumbbell incline hammer curl', '10', ''],
  ['TRICEPS', 'dips-added', 'Dips (added kg)', '', 'Bodyweight until 3 x 10 is clean'],
  ['TRICEPS', 'cross-body-tri', 'Cross-body cable tricep extension', '20', ''],
  ['TRICEPS', 'pushdown-bar', 'Straight bar pushdown', '55', ''],
  ['TRICEPS', 'overhead-tri', 'V-handle overhead tricep extension', '50', ''],
  ['TRICEPS', 'pushdown-single', 'Single arm cable pull down', '15-20', ''],
  ['FOREARMS', 'wrist-curl', 'Wrist curl machine', '25', ''],
  ['FOREARMS', 'wrist-curl-rev', 'Wrist curl machine (reverse)', '20', ''],
  ['QUADS', 'hack-squat', 'Hack squat machine', '110', ''],
  ['QUADS', 'leg-press', 'Leg press', '120', ''],
  ['QUADS', 'leg-ext', 'Leg extension (squeeze)', '65', ''],
  ['GLUTES', 'shoulder-squat', 'Shoulder-supported squat machine', '160', ''],
  ['HAMSTRINGS', 'leg-press-high', 'Leg press (high)', '60', ''],
  ['HAMSTRINGS', 'leg-curl', 'Lying leg curl', '45 + 2.2', ''],
  ['CALVES', 'calf-raise', 'Standing calf raise', '103', ''],
  ['TRAPS', 'smith-shrug', 'Smith machine shrug', '25', ''],
  ['TRAPS', 'db-shrug', 'Dumbbell shrugs', '25 each', ''],
  ['LOWER BACK', 'back-ext', 'Back extension', '20', ''],
  ['ABS', 'captains-chair', "Captain's chair leg raise", 'bodyweight', ''],
  ['ABS', 'cable-crunch', 'Cable crunch', '35', 'New machine'],
  ['ABS', 'cross-cable-crunch', 'Cross cable crunch', '25', ''],
  ['ABS', 'pallof', 'Pallof press', 'bodyweight', ''],
  ['ABS', 'reverse-crunch', 'Reverse crunch (bench)', '', ''],
  ['ABS', 'hanging-leg-raise', 'Hanging leg raise', '', ''],
  ['SKILLS', 'dead-hang', 'Dead hang max (sec)', '92', '', '2026-12-07']
];

/* Exercise library.
   n = name, a = other names, pr = linked PR id, rest = seconds,
   f = form card: h hook, s setup, d do, x avoid, p pain rule, g progression */
const LIB = {
  'pullup-weighted': {
    n: 'Weighted pull-up', a: ['pull-up', 'pull up', 'pull-ups', 'weighted pull-ups', 'weighted pullup'],
    pr: 'weighted-pullup', rest: 180, f: {
      h: 'Dead hang, elbows to back pockets, chin over, slow down.',
      s: ['Belt on your hips, plate hanging between your legs.', 'Grip just wider than your shoulders, thumbs around the bar.', 'Start every rep from straight arms, shoulders pulled down.'],
      d: ['Drive your elbows down toward your back pockets.', 'Get your chin clearly over the bar.', 'Lower for 2 to 3 seconds to straight arms.'],
      x: ['Half reps that never reach straight arms.', 'Swinging or kicking to get up.', 'Shrugging and poking your chin forward at the top.'],
      g: 'Start at bodyweight or +2.5 kg. When all 4 sets reach 6 reps, add 2.5 kg.'
    }
  },
  'pulldown-heavy': {
    n: 'Lat pulldown (heavy)', a: ['lat pulldown (wide, heavy)', 'lat pulldown wide heavy', 'lat pulldown'],
    pr: 'pulldown-wide-heavy', rest: 150, f: {
      h: 'Shoulders down first, bar to the collarbone.',
      s: ['Grip a little wider than your shoulders.', 'Thighs locked under the pad.', 'Lean back slightly and keep your chest up.'],
      d: ['Pull your shoulders down, then drive your elbows down to your sides.', 'Bring the bar to your upper chest.', 'Let it rise slowly until your arms are fully stretched.'],
      x: ['Swinging your body to move the weight.', 'Pulling the bar behind your neck or down to your stomach.', 'Shoulders shrugged up near your ears.']
    }
  },
  'tbar-row': {
    n: 'Chest-supported T-bar row', a: ['chest-supported t-bar row (neutral)', 't-bar row'],
    pr: 'tbar-row', rest: 120, f: {
      h: 'Chest on the pad, elbows to your hips.',
      s: ['Set the pad so your arms reach a full stretch at the bottom.', 'Feet planted, chest glued to the pad.'],
      d: ['Pull your elbows back and down toward your hips, close to your sides.', 'Squeeze for 1 second at the top.', 'Lower slowly and let your shoulder blades spread.'],
      x: ['Chest lifting off the pad.', 'Shrugging toward your ears.', 'Cutting the stretch short at the bottom.']
    }
  },
  'cable-row': {
    n: 'Neutral grip cable row', a: ['cable row', 'seated cable row'],
    pr: 'cable-row', rest: 120, f: {
      h: 'Sit tall, handle to your navel.',
      s: ['Sit tall with your knees slightly bent.', 'Start with your arms long and shoulders reaching forward.'],
      d: ['Pull the handle to your lower stomach.', 'Elbows brush your sides.', 'Squeeze for 1 second, then return slowly to a full stretch.'],
      x: ['Rocking back to move the weight.', 'Pulling high to your chest with elbows flared.', 'Rounding your lower back.']
    }
  },
  'pulldown-close': {
    n: 'Lat pulldown (close-neutral)', a: ['close-neutral pulldown', 'close grip pulldown'],
    pr: 'pulldown-close', rest: 120, f: {
      h: 'Elbows to your ribs, chest to the handle.',
      s: ['Thigh pad tight.', 'Lean back slightly.', 'Start from a full stretch overhead.'],
      d: ['Pull your elbows down in front of you to your ribs.', 'Lift your chest to meet the handle.', 'Take 2 to 3 seconds back up to a full stretch.'],
      x: ['Leaning far back and turning it into a row.', 'Curling the weight with your biceps and wrists.', 'Stopping short at the top.']
    }
  },
  'straight-arm': {
    n: 'Straight-arm cable pulldown', a: ['straight arm pull down (rope)', 'straight-arm pulldown', 'straight arm pulldown', 'straight arm pull down'],
    pr: 'straight-arm', rest: 75, f: {
      h: 'Long arms, sweep to your pockets.',
      s: ['Rope on the high pulley.', 'Step back and lean forward about 30 degrees.', 'Arms long with a soft bend in the elbows.'],
      d: ['Sweep your hands in an arc down to your thighs.', 'Squeeze your lats for 1 second at the hips.', 'Go back up slowly until your lats stretch.'],
      x: ['Bending your elbows, which turns it into a triceps pushdown.', 'Rocking your body.', 'Shrugging at the top.'],
      p: 'Right shoulder: stop the set if it goes above 2/10.'
    }
  },
  'reverse-pec-deck': {
    n: 'Reverse pec deck', a: ['reverse pec dec'], pr: 'reverse-pec-deck', rest: 75, f: {
      h: 'Reach wide, not back.',
      s: ['Seat height so the handles are level with your shoulders.', 'Chest on the pad, soft elbows.'],
      d: ['Sweep your arms out wide in an arc.', 'Stop when your hands are in line with your shoulders.', 'Return slowly.'],
      x: ['Squeezing your shoulder blades hard together, which moves the work to your mid back.', 'Jerking a weight that is too heavy.', 'Shrugging.']
    }
  },
  'lateral-machine': {
    n: 'Lateral raise machine', a: [], pr: 'lateral-machine', rest: 75, f: {
      h: 'Lead with your elbows, shoulders stay down.',
      s: ['Seat height so your shoulder lines up with the machine pivot.', 'Pads on the outside of your arms.', 'Chest up, shoulders down.'],
      d: ['Push out with your elbows up to shoulder height.', 'Pause for 1 second at the top.', 'Take 2 to 3 seconds down and do not rest at the bottom.'],
      x: ['Shrugging, which lets your traps take over.', 'Leaning or bouncing.', 'Going above shoulder height.']
    }
  },
  'camber-curl': {
    n: 'Camber curl machine', a: ['camber curl'], pr: 'camber-curl', rest: 75, f: {
      h: 'Arms glued to the pad, slow on the way down.',
      s: ['Seat so your armpits sit at the top of the pad.', 'Upper arms flat on the pad, wrists straight.'],
      d: ['Curl to a full squeeze and hold 1 second.', 'Lower for 2 to 3 seconds to almost straight.'],
      x: ['Elbows lifting off the pad.', 'Dropping fast and bouncing out of the bottom.', 'Wrists curling in.']
    }
  },
  'db-incline-curl': {
    n: 'Dumbbell incline curl', a: ['db incline curl', 'incline dumbbell curl'], pr: 'db-incline-curl', rest: 75, f: {
      h: 'Elbows stay back, stretch at the bottom.',
      s: ['Bench at 45 to 60 degrees.', 'Sit back and let your arms hang straight down, palms forward.'],
      d: ['Curl without letting your elbows move forward.', 'Squeeze at the top.', 'Lower for 2 to 3 seconds to a full stretch.'],
      x: ['Elbows drifting forward.', 'Shoulders rolling forward.', 'Swinging the dumbbells.'],
      p: 'Left wrist: if turning the palm up hurts above 2/10, use a hammer grip.'
    }
  },
  'db-shrug': {
    n: 'Dumbbell shrug', a: ['dumbbell shrugs', 'db shrug'], pr: 'db-shrug', rest: 75, f: {
      h: 'Shoulders to ears, pause, slow down.',
      s: ['Stand tall, arms straight.', '5 reps with the dumbbells in front of your thighs, 5 at your sides, 5 slightly behind.'],
      d: ['Shrug straight up toward your ears.', 'Pause for 1 second at the top.', 'Lower slowly to a full stretch.'],
      x: ['Rolling your shoulders.', 'Bending your elbows.', 'Pushing your head forward.']
    }
  },
  'incline-smith': {
    n: 'Incline Smith bench', a: ['incline smith bench (new machine)', 'incline smith press'],
    pr: 'incline-smith', rest: 180, f: {
      h: 'Chest up, blades in back pockets, elbows at 45, bar to the collarbone.',
      s: ['Bench at 30 degrees, not 45.', 'Shoulder blades squeezed back and down.', 'Wrists straight, knuckles up.'],
      d: ['Elbows about 45 degrees from your body.', 'Lower for 2 to 3 seconds to just below your collarbone.', 'Press up and stop just short of locking out.'],
      x: ['A steep bench, which turns it into a shoulder press.', 'Shoulders rolling forward.', 'Bouncing the bar off your chest.'],
      p: 'Right shoulder: stop the bottom when your elbows are just behind your body.',
      g: 'Add reps before weight. When all 4 sets reach 6, add 2.5 kg.'
    }
  },
  'incline-press': {
    n: 'Incline chest press machine', a: ['iso-lateral incline press (spirit)', 'iso-lateral incline press', 'incline chest press'],
    pr: 'iso-incline', rest: 120, f: {
      h: 'Chest up, press up and in.',
      s: ['Seat height so the handles start level with your upper chest.', 'Shoulder blades back and down.', 'Wrists stacked over your forearms.'],
      d: ['Press up and slightly in.', 'Elbows about 45 degrees from your body.', 'Lower for 2 to 3 seconds to a comfortable stretch.'],
      x: ['Shoulders rolling forward at the top.', 'Wrists bending back. Each arm moves on its own here, so they wobble.', 'Going too deep at the bottom.'],
      p: 'Left wrist: keep it straight, handle in the heel of your hand.'
    }
  },
  'chest-press': {
    n: 'Chest press (vertical) machine', a: ['chest press machine'], pr: 'chest-press-vertical', rest: 120, f: {
      h: 'Blades back, press, do not lock out.',
      s: ['Seat height so the handles are level with your mid chest.', 'Shoulder blades back and down.'],
      d: ['Press until your arms are almost straight.', 'Lower for 2 to 3 seconds.'],
      x: ['Shoulders rolling forward.', 'Elbows flared straight out to the sides.']
    }
  },
  'pec-deck': {
    n: 'Pec deck fly', a: ['pec dec fly', 'pec deck', 'pec dec fly (squeeze 2s)'], pr: 'pec-deck-squeeze', rest: 75, f: {
      h: 'Hug the tree, squeeze for 2.',
      s: ['Seat height so your hands are level with your chest.', 'Shoulder blades back, chest up.', 'Set the start so the stretch is comfortable.'],
      d: ['Bring your arms together in an arc with a slight elbow bend.', 'Squeeze for 2 seconds with your hands together.', 'Open slowly and stop when your hands are in line with your chest.'],
      x: ['A deep stretch behind your body.', 'Shoulders rounding forward.', 'Pressing with your elbows instead of sweeping.'],
      p: 'Right shoulder: no deep stretch. This is the position that hurt.'
    }
  },
  'shoulder-press': {
    n: 'Shoulder press machine', a: [], pr: 'shoulder-press', rest: 150, f: {
      h: 'Elbows under wrists, ribs down, stop at your ears.',
      s: ['Seat height so the handles start level with your ears.', 'Back flat on the pad, ribs down.', 'Elbows slightly in front of your body, not flared straight out.'],
      d: ['Press up and stop just short of locking out.', 'Lower for 2 to 3 seconds to ear level.', 'Keep your shoulders down.'],
      x: ['Arching your lower back off the pad.', 'Elbows drifting behind your body.', 'Letting the handles drop below your chin.'],
      p: 'Right shoulder: fine at 2/10 or less. More than that, stop.'
    }
  },
  'cable-lateral': {
    n: 'Cable lateral raise', a: [], pr: 'cable-lateral', rest: 75, f: {
      h: 'Lean away, elbow leads, stop at shoulder height.',
      s: ['Pulley at the bottom.', 'Stand side-on and lean slightly away, holding the frame.'],
      d: ['Raise your arm out to the side and slightly forward.', 'Lead with your elbow up to shoulder height.', 'Take 2 to 3 seconds down and let the cable pull your arm across.'],
      x: ['Shrugging.', 'Swinging your body.', 'Hand higher than your elbow.'],
      p: 'Sore wrist: loop the cuff around your forearm so there is no grip.'
    }
  },
  'dips': {
    n: 'Dips', a: ['dip', 'weighted dips', 'bodyweight dips'], pr: 'dips-added', rest: 120, f: {
      h: 'Long neck, 90 degrees, lock out.',
      s: ['Use the narrower bars.', 'Arms locked, shoulders pushed down away from your ears, chest proud.'],
      d: ['Lower for 2 to 3 seconds until your upper arms are level with the floor.', 'Elbows point back.', 'Push down into the bars and lock out fully.', 'Upright body for triceps. Lean forward 20 to 30 degrees for chest.'],
      x: ['Shrugging or sinking into your shoulders.', 'Going deeper than 90 degrees.', 'Shoulders rolling forward at the bottom.'],
      p: 'Right shoulder and left wrist: fine at 2/10 or less. Wrist straight over the bar.',
      g: 'Bodyweight until 3 x 10 is clean. Then add the belt, 2.5 to 5 kg at a time.'
    }
  },
  'cross-body-tri': {
    n: 'Cross-body cable tricep extension', a: ['cross-body triceps extension', 'cross body cable triceps extension'],
    pr: 'cross-body-tri', rest: 75, f: {
      h: 'Elbow pinned, push down and out.',
      s: ['Pulley at head height.', 'Hold the opposite cable. Right hand takes the left cable.', 'Upper arm pinned at your side.'],
      d: ['Straighten your arm down and out to the side.', 'Squeeze for 1 second.', 'Return until your forearm crosses your body.'],
      x: ['Elbow drifting.', 'Shoulder rolling forward.', 'Using your body to push.']
    }
  },
  'overhead-tri': {
    n: 'V-handle overhead tricep extension', a: ['overhead tricep extension', 'v-handle overhead triceps extension'],
    pr: 'overhead-tri', rest: 75, f: {
      h: 'Elbows frozen, deep stretch, reach long.',
      s: ['Face away from the stack in a split stance.', 'Elbows up beside your head, pointing forward.'],
      d: ['Straighten your arms fully.', 'Lower slowly until you feel a deep stretch behind your head.', 'Elbows stay in the same place.'],
      x: ['Elbows flaring wide or dropping.', 'Arching your lower back.', 'Cutting the bottom short. The stretch is the point.']
    }
  },
  'cable-crunch': {
    n: 'Cable crunch (heavy)', a: ['cable crunch'], pr: 'cable-crunch', rest: 75, f: {
      h: 'Hips still, ribs to hips, round your back.',
      s: ['Kneel under the high pulley with the rope or harness behind your head.', 'Hips stay over your knees.'],
      d: ['Curl your ribs down toward your hips.', 'Breathe out hard at the bottom and squeeze for 1 second.', 'Come up slowly until your abs stretch.'],
      x: ['Sitting your hips back.', 'Pulling with your arms.', 'A tiny range of motion.']
    }
  },
  'wrist-curl': {
    n: 'Wrist curl machine', a: ['wrist curl', 'wrist curls'], pr: 'wrist-curl', rest: 60, f: {
      h: 'Light, full range, slow.',
      s: ['Forearms flat on the pad.'],
      d: ['Full range, 2 seconds each way.', 'High reps, strict.'],
      x: ['Forearms lifting off the pad.', 'Jerking the weight.', 'Going heavy for low reps.'],
      p: 'Left wrist: half weight until it stays at 0 to 1/10 during the set and the next morning.'
    }
  },
  'wrist-curl-rev': {
    n: 'Wrist curl machine (reverse)', a: ['reverse wrist curl'], pr: 'wrist-curl-rev', rest: 60, f: {
      h: 'Light, full range, slow.',
      s: ['Forearms flat on the pad, palms down.'],
      d: ['Lift the back of your hands as high as they go.', '2 seconds each way.'],
      x: ['Forearms lifting off the pad.', 'Jerking the weight.'],
      p: 'Left wrist: half weight until it stays at 0 to 1/10 during the set and the next morning.'
    }
  },
  'hack-squat': {
    n: 'Hack squat machine', a: ['hack squat'], pr: 'hack-squat', rest: 180, f: {
      h: 'Heels down, hips on the pad, deep and slow.',
      s: ['Feet shoulder-width, toes slightly out.', 'Back and hips flat against the pad.', 'Brace before each rep.'],
      d: ['Lower for 2 to 3 seconds as deep as you can with your heels down.', 'Knees travel forward over your toes.', 'Drive through the middle of your foot.', 'Stop just short of locking your knees.'],
      x: ['Heels lifting.', 'Hips peeling off the pad at the bottom.', 'Knees caving in.', 'Quarter reps.']
    }
  },
  'leg-press': {
    n: 'Leg press (quad focus)', a: ['leg press'], pr: 'leg-press', rest: 150, f: {
      h: 'Feet low, hips down, go deep.',
      s: ['Feet low on the platform, shoulder-width.', 'Hips and lower back pressed into the seat.'],
      d: ['Lower slowly until your knees are deep toward your chest.', 'Push through the middle of your foot.', 'Stop just short of locking your knees.'],
      x: ['Hips rolling off the seat at the bottom.', 'Short reps with too much weight.', 'Snapping your knees straight.']
    }
  },
  'leg-ext': {
    n: 'Leg extension', a: ['leg extension (squeeze)'], pr: 'leg-ext', rest: 90, f: {
      h: 'Kick, squeeze for 1, slow down.',
      s: ['Back pad set so your knee lines up with the machine pivot.', 'Pad on your lower shin.', 'Hold the handles and keep your hips down.'],
      d: ['Straighten fully and squeeze for 1 second.', 'Lower for 2 to 3 seconds all the way.'],
      x: ['Hips lifting off the seat.', 'Kicking and swinging.', 'Missing the top of the rep.']
    }
  },
  'leg-curl': {
    n: 'Lying leg curl', a: [], pr: 'leg-curl', rest: 90, f: {
      h: 'Hips down, heels to glutes, 3 seconds down.',
      s: ['Knees just off the edge of the pad, in line with the pivot.', 'Pad on your lower calf.', 'Hips pressed into the bench.'],
      d: ['Curl your heels to your glutes.', 'Squeeze for 1 second.', 'Lower for 3 seconds to a full stretch.'],
      x: ['Hips lifting up.', 'Dropping the weight.', 'Half reps at the bottom.']
    }
  },
  'shoulder-squat': {
    n: 'Shoulder-supported squat machine', a: [], pr: 'shoulder-squat', rest: 120, f: {
      h: 'Sit back, go deep, drive through your heels.',
      s: ['Shoulders under the pads.', 'Feet slightly forward and a bit wider than your shoulders, toes out.', 'Brace before each rep.'],
      d: ['Sit your hips back and down, deep.', 'Keep your whole foot down.', 'Squeeze your glutes at the top.'],
      x: ['Knees caving in.', 'Lower back rounding at the bottom.', 'Hips shooting up first.', 'Heels lifting.']
    }
  },
  'calf-raise': {
    n: 'Standing calf raise', a: [], pr: 'calf-raise', rest: 60, f: {
      h: 'Pause in the stretch, up on the big toe.',
      s: ['Balls of your feet on the edge, heels free.', 'Knees straight.'],
      d: ['Lower to a full stretch and pause 1 to 2 seconds.', 'Rise as high as you can onto your big toe.', 'Pause for 1 second at the top.'],
      x: ['Bouncing out of the bottom.', 'Bending your knees to help.', 'Short range.']
    }
  },
  'reverse-crunch': {
    n: 'Reverse crunch (bench)', a: ['reverse crunch'], pr: 'reverse-crunch', rest: 60, f: {
      h: 'Curl your hips up, do not swing your legs.',
      s: ['Lie on the bench and hold it behind your head.', 'Knees bent, thighs vertical.'],
      d: ['Curl your hips off the bench, knees toward your chest.', 'Hold for 1 second at the top.', 'Lower slowly until your lower back touches down.'],
      x: ['Swinging your legs for momentum.', 'Lifting your legs without curling your hips. That is hip flexors, not abs.', 'Dropping fast.']
    }
  },
  'pallof': {
    n: 'Pallof press', a: [], pr: 'pallof', rest: 45, f: {
      h: 'Press out, do not twist.',
      s: ['Cable at chest height, stand side-on.', 'Feet shoulder-width, knees soft, weight even.', 'Start light.'],
      d: ['Press the handle straight out from your chest.', 'Hold 2 to 3 seconds with your arms straight.', 'Hips and shoulders stay square. Glutes squeezed, ribs down.'],
      x: ['Leaning away from the cable.', 'Letting the cable twist you.', 'Too heavy, so your legs take over. Kneel on both knees if they do.']
    }
  },
  'back-ext': {
    n: 'Back extension', a: [], pr: 'back-ext', rest: 75, f: {
      h: 'Straight line at the top, no higher.',
      s: ['Pad just below your hip crease so you can bend at the hips.', 'Hold the plate at your chest.'],
      d: ['Bend down with a flat back.', 'Come up until your body is one straight line.', 'Squeeze your glutes at the top.'],
      x: ['Arching past straight.', 'Jerking up.', 'Pad set too high, which blocks the hinge.']
    }
  },
  'front-raise': {
    n: 'Barbell front raise', a: [], pr: 'front-raise-ss', rest: 75, f: {
      h: 'Ribs down, raise to eye level, slow down.',
      s: ['Stand tall, overhand grip at shoulder width.', 'Soft elbows, ribs down.'],
      d: ['Raise the bar to eye level.', 'Lower for 2 to 3 seconds.'],
      x: ['Leaning back and swinging.', 'Shrugging.', 'Going heavy.'],
      p: 'Right shoulder: fine at 2/10 or less.'
    }
  },
  'upright-under': {
    n: 'Underhand barbell upright row', a: [], pr: 'front-raise-ss', rest: 75, f: {
      h: 'Bar close, stop at your chest.',
      s: ['Stand tall, underhand grip at shoulder width.'],
      d: ['Pull the bar up close to your body to lower-chest height.', 'Keep your shoulders down.', 'Lower for 2 to 3 seconds.'],
      x: ['Pulling above chest height.', 'Shrugging.', 'Swinging.'],
      p: 'Right shoulder: above 2/10, swap to the lateral raise machine.'
    }
  },
  'upright-wide': {
    n: 'Wide-grip barbell upright row', a: [], pr: 'front-raise-ss', rest: 75, f: {
      h: 'Wide grip, elbows to shoulder height, no higher.',
      s: ['Overhand grip, about one and a half times shoulder width.'],
      d: ['Lead with your elbows out to the sides.', 'Stop when your elbows reach shoulder height.', 'Lower slowly.'],
      x: ['Elbows going above your shoulders.', 'A narrow grip.', 'Bar drifting away from your body.'],
      p: 'Right shoulder: above 2/10, swap to the lateral raise machine.'
    }
  },
  'db-lateral': {
    n: 'Dumbbell lateral raise', a: [], pr: 'db-lateral', rest: 75, f: {
      h: 'Out and slightly forward, elbows lead.',
      s: ['Stand tall with soft elbows.'],
      d: ['Raise out and slightly in front of your body to shoulder height.', 'Lead with your elbows.', 'Take 2 to 3 seconds down.'],
      x: ['Shrugging.', 'Swinging.', 'Hands higher than your elbows.']
    }
  },
  'rear-delt-fly': {
    n: 'Bent-over DB rear delt fly', a: ['bent-over rear delt fly', 'rear delt fly'], rest: 75, f: {
      h: 'Wide arc, reach for the walls.',
      s: ['Bend over until your body is nearly level with the floor.', 'Arms hang down, light dumbbells.'],
      d: ['Sweep your arms out wide, in line with your shoulders.', 'Pause, then lower slowly.'],
      x: ['Squeezing your shoulder blades together.', 'Rowing your elbows back.', 'Standing up as you get tired.']
    }
  },
  'hammer-curl': {
    n: 'Dumbbell incline hammer curl', a: ['incline hammer curl'], pr: 'hammer-curl', rest: 75, f: {
      h: 'Thumbs up, elbows back.',
      s: ['Bench at 45 to 60 degrees.', 'Arms hang straight down, palms facing each other.'],
      d: ['Curl with your thumbs up.', 'Squeeze at the top.', 'Lower for 2 to 3 seconds to a full stretch.'],
      x: ['Elbows drifting forward.', 'Swinging.']
    }
  },
  'smith-shrug': {
    n: 'Smith machine shrug', a: [], pr: 'smith-shrug', rest: 90, f: {
      h: 'Ears, pause, stretch.',
      s: ['Bar at mid thigh, grip just outside your legs.', 'Stand tall.'],
      d: ['Shrug straight up toward your ears.', 'Pause for 1 second.', 'Lower slowly to a full stretch.'],
      x: ['Bending your elbows.', 'Rolling your shoulders.', 'Pushing your neck forward.']
    }
  },
  'pushdown-bar': {
    n: 'Straight bar pushdown', a: [], pr: 'pushdown-bar', rest: 75, f: {
      h: 'Elbows pinned, lock out.',
      s: ['Stand close with a slight forward lean.', 'Elbows pinned at your sides.'],
      d: ['Push down to a full lockout and squeeze for 1 second.', 'Come up slowly until your hands reach chest height.'],
      x: ['Elbows flaring or moving forward and back.', 'Leaning your body weight on the bar.', 'Shoulders rolling forward.'],
      p: 'Sore wrist: use the rope and keep your wrists straight.'
    }
  },
  'pushdown-single': {
    n: 'Single-arm cable pushdown', a: ['single arm cable pull down', 'single-arm pushdown'], pr: 'pushdown-single', rest: 60, f: {
      h: 'Elbow frozen, lock out, squeeze.',
      s: ['High pulley, elbow pinned at your side.'],
      d: ['Push down to a full lockout and squeeze.', 'Return slowly to a full bend.'],
      x: ['Elbow drifting.', 'Shoulder dipping.', 'Twisting your body.']
    }
  },
  'hanging-leg-raise': {
    n: 'Hanging leg raise', a: [], pr: 'hanging-leg-raise', rest: 75, f: {
      h: 'Curl your hips up, kill the swing.',
      s: ['Hang with your shoulders pulled down.', 'Tuck your tailbone slightly.'],
      d: ['Curl your hips up toward your ribs as your legs rise.', 'Lower for 2 to 3 seconds with no swing.'],
      x: ['Swinging.', 'Lifting your legs without curling your hips.', 'Dropping fast.'],
      p: 'Sore wrist or tired grip: use ab straps or the captain\'s chair.'
    }
  },
  'dead-hang': {
    n: 'Dead hang', a: ['dead hangs'], pr: 'dead-hang', rest: 90, f: {
      h: 'Long arms, shoulders down, stop before you have to.',
      s: ['Overhand grip at shoulder width, thumbs around the bar.'],
      d: ['Pull your shoulders slightly down, away from your ears.', 'Ribs down, legs still, keep breathing.', 'Stop about 10 seconds before you would have to let go.'],
      x: ['Hanging loose like a coat on a hanger.', 'Max holds every day. Test your max once a week.'],
      g: '3 x 45 seconds now. When that feels easy, 3 x 60. Past 2 minutes, add weight.'
    }
  },
  'incline-walk': {
    n: 'Incline walk', a: [], rest: 0, f: {
      h: 'Hands off the rails, 30 minutes.',
      s: ['4.5 km/h at 12% incline. 10% after legs.', 'After lifting, never before.'],
      d: ['Stand tall and take full steps.', 'Enter the minutes and incline in Log to get tonight\'s Whoop target.'],
      x: ['Holding the rails. It lowers the burn and Whoop stops counting.', 'The bike on leg day.']
    }
  },
  'calisthenics': { n: 'Calisthenics session (PT)', a: ['calisthenics session', 'calisthenics'], rest: 0 }
};
